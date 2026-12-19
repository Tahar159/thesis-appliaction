"""Multi-agent pipeline on Microsoft AutoGen (autogen-agentchat).

Each role is an AssistantAgent with its own system message. The coordinator below decides which model each
agent gets, runs independent agents in parallel, and drives the quality feedback loop.
"""
from __future__ import annotations
import asyncio, json, math, os, re, time
from pathlib import Path

from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.messages import MultiModalMessage, TextMessage
from autogen_core.models import ModelInfo

from . import prompts as P
from .engine import evaluate, normalize, tune

TIERS = ("light", "standard", "strong")
MODES = ("single", "multi", "loop")


class AgentError(RuntimeError):
    pass


def load_clients(path="config.json"):
    """One OpenAI-compatible client per tier. Keys are read from environment variables, never from the file."""
    from autogen_ext.models.openai import OpenAIChatCompletionClient
    cfg = json.loads(Path(path).read_text(encoding="utf-8")); out = {}
    for t in TIERS:
        c = {**cfg.get("common", {}), **cfg[t]}
        key = os.environ.get(c["api_key_env"])
        if not key:
            raise AgentError(f"Set the environment variable {c['api_key_env']} to your API key first.")
        out[t] = OpenAIChatCompletionClient(
            model=c["model"], base_url=c.get("base_url"), api_key=key, temperature=c.get("temperature", 0.2), timeout=c.get("timeout", 180),
            model_info=ModelInfo(vision=c.get("vision", False), function_calling=False, json_output=False, structured_output=False, family="unknown"))
    return out


def parse_json(text: str) -> dict:
    """Read the JSON object in a reply, ignoring code fences and any words around it."""
    a, b = text.find("{"), text.rfind("}")
    if a < 0 or b < a:
        raise ValueError("no JSON object in the reply")
    v = json.loads(text[a:b + 1])
    if not isinstance(v, dict):
        raise ValueError("the reply is not a JSON object")
    return v


def allocate(policy, instruction, n=None, image=False):
    """Adaptive allocation: model tier follows measurable task load. Uniform gives every agent 'standard'."""
    if policy == "uniform":
        return dict(vision="standard", parser="standard", geometry="standard", style="standard", animation="standard")
    maths = bool(re.search(r"[=^]|sin|cos|integral|derivative|equation|函数|积分|导数", instruction, re.I))
    load = (n if n is not None else math.ceil(len(instruction) / 60)) + 2 * maths + 2 * image
    heavy = "strong" if load > 16 else "standard"
    return dict(vision="standard", parser="standard" if load > 4 else "light", geometry=heavy, style="light", animation=heavy)


def no_new_problems(new, old):
    """A change is kept only if every problem it leaves was already there. Comparing counts alone would let a repair
    swap one problem for a different one."""
    key = lambda q: {(i["metric"], i["id"], i["msg"]) for i in q["issues"]}
    return key(new) <= key(old)


class Pipeline:
    def __init__(self, clients, mode="loop", policy="adaptive", max_rounds=2, log=lambda role, msg: None, on_step=None, on_scene=None):
        """on_step(role, info) and on_scene(sir) report progress, for example to the browser app. Both are optional."""
        assert mode in MODES and policy in ("adaptive", "uniform")
        self.clients, self.mode, self.policy, self.max_rounds, self.log = clients, mode, policy, max_rounds, log
        self.on_step, self.on_scene = on_step or (lambda role, info: None), on_scene or (lambda sir: None)

    async def _ask(self, role, prompt, tier, image=None):
        """One agent turn. A reply that is not JSON is sent back once. A fresh agent per turn keeps runs independent."""
        self.on_step(role, dict(state="working", tier=tier)); t_role = time.perf_counter()
        agent = AssistantAgent(role, model_client=self.clients[tier], system_message=P.SYSTEM[role])
        task = MultiModalMessage(content=[prompt, image], source="coordinator") if image else TextMessage(content=prompt, source="coordinator")
        for attempt in (0, 1):
            t = time.perf_counter()
            try: res = await agent.run(task=task)
            except Exception as e:
                self.on_step(role, dict(state="failed", msg=f"{type(e).__name__}: {e}"[:300])); raise
            msg = res.messages[-1]
            u = [m.models_usage for m in res.messages if m.models_usage]
            self.rec["turns"].append(dict(role=role, tier=tier, seconds=round(time.perf_counter() - t, 3), reply=msg.to_text(),
                                          prompt_tokens=sum(x.prompt_tokens for x in u), completion_tokens=sum(x.completion_tokens for x in u)))
            self.log(role, f"{tier}, {time.perf_counter() - t:.1f} s")
            try:
                v = parse_json(msg.to_text())
                self.on_step(role, dict(state="done", tier=tier, secs=round(time.perf_counter() - t_role, 2), out=v)); return v
            except ValueError as e:
                if attempt:
                    self.on_step(role, dict(state="failed", msg=f"No valid JSON: {e}"))
                    raise AgentError(f"The {role} agent did not return valid JSON: {e}") from e
                self.rec["retries"] += 1
                task = TextMessage(content=f"That reply was not valid JSON ({e}). {P.JSON_ONLY}", source="coordinator")

    async def run(self, instruction: str, image=None) -> dict:
        """image: autogen_core.Image or None. Returns the scene, first-draft and final scores, and the full record."""
        t0 = time.perf_counter()
        self.rec = dict(turns=[], retries=0, rounds=0, tuning=[], mode=self.mode, policy=self.policy)
        skip = lambda *roles: [self.on_step(r, dict(state="skipped")) for r in roles]
        if self.mode == "single":
            skip("coordinator", "vision", "parser", "geometry", "style", "animation")
            sir = normalize(await self._ask("single", P.single(instruction, bool(image)), "standard", image))
            q = evaluate(sir); self.on_scene(sir)
            self.on_step("qa", dict(state="done", msg="Measured only, no feedback", out=q))
            return self._result(sir, q, q, t0)

        tiers, ref = allocate(self.policy, instruction, None, bool(image)), ""
        self.on_step("coordinator", dict(state="done", msg="Same model for every agent" if self.policy == "uniform" else "Model tier chosen by task load", out=tiers))
        skip("single")
        if not image: skip("vision")
        if image:
            seen = await self._ask("vision", P.vision(), tiers["vision"], image)
            ref = f"\nReference image, as read by the visual encoder: {P.j(seen)[:6000]}"
        plan = await self._ask("parser", P.parser(instruction, ref), tiers["parser"])
        sir = normalize(dict(title=plan.get("title"), semantic=plan))
        n = len(sir["semantic"]["objects"])
        if not n: raise AgentError("The parsing agent found nothing to draw.")
        tiers = allocate(self.policy, instruction, n, bool(image)); ctx = P.context(instruction, sir)
        self.on_step("coordinator", dict(state="done", msg=f"{n} elements found; tiers updated", out=tiers))
        # Style needs no coordinates, so both agents run at the same time.
        geo, vis = await asyncio.gather(self._ask("geometry", P.geometry(ctx, ref), tiers["geometry"]), self._ask("style", P.style(ctx, ref), tiers["style"]))
        sir = normalize({**sir, "geometric": geo.get("geometric", geo), "visual": vis.get("visual", vis)}); self.on_scene(sir)
        tl = await self._ask("animation", P.animation(ctx, sir), tiers["animation"])
        sir = normalize({**sir, "timeline": tl.get("timeline")}); self.on_scene(sir)
        first = evaluate(sir)
        if self.mode == "multi":
            self.on_step("qa", dict(state="done", msg="Measured only, no feedback", out=first))
            return self._result(sir, first, first, t0)

        best, q, cand = sir, first, sir
        for r in range(self.max_rounds + 1):
            tuned, fixes = tune(cand); tq = evaluate(tuned)          # parameter fine-tuning, no model call
            if no_new_problems(tq, q):
                best, q = tuned, tq; self.rec["tuning"] += fixes
            self.on_scene(best)
            if not q["issues"] or r == self.max_rounds: break
            self.rec["rounds"] += 1
            self.log("qa", f"round {r + 1}: {len(q['issues'])} problems sent back")
            self.on_step("qa", dict(state="working", msg=f"Round {r + 1}: {len(q['issues'])} problems sent back"))
            bullet = lambda *layers: "\n".join(f"- {i['id']} {i['msg']}" for i in q["issues"] if i["layer"] in layers)
            g, a, cand = bullet("geometric", "semantic"), bullet("timeline"), best
            if g:
                fix = await self._ask("geometry", P.geometry(ctx, ref) + "\n" + P.feedback("geometric", cand["geometric"], g), tiers["geometry"])
                fix = fix.get("geometric", fix)
                cand = normalize({**cand, "geometric": {**cand["geometric"], **(fix if isinstance(fix, dict) else {})}})
            if a:
                fix = await self._ask("animation", P.animation(ctx, cand) + "\n" + P.feedback("timeline", cand["timeline"], a), tiers["animation"])
                if isinstance(fix.get("timeline"), list): cand = normalize({**cand, "timeline": fix["timeline"]})
        n_left, n_r = len(q["issues"]), self.rec["rounds"]
        self.on_step("qa", dict(state="done", msg=f"{n_left} problems left after {n_r} rounds" if n_left else f"Passed after {n_r} feedback rounds",
                                out=dict(first_draft=first, final=q, parameter_tuning=self.rec["tuning"])))
        return self._result(best, first, q, t0)

    def _result(self, sir, first, final, t0):
        T = self.rec["turns"]
        self.rec.update(seconds=round(time.perf_counter() - t0, 2), calls=len(T), prompt_tokens=sum(x["prompt_tokens"] for x in T), completion_tokens=sum(x["completion_tokens"] for x in T))
        return dict(sir=sir, first=first, final=final, record=self.rec)


async def edit(clients, sir: dict, instruction: str, tier="standard") -> dict:
    """Change an existing scene by instruction. Only the parts the model names are rewritten; tuning is kept only if it helps."""
    agent = AssistantAgent("editor", model_client=clients[tier], system_message=P.SYSTEM["editor"])
    d = parse_json((await agent.run(task=P.edit(sir, instruction))).messages[-1].to_text())
    s = json.loads(json.dumps(sir)); gone = set(d.get("remove") or [])
    s["semantic"]["objects"] = [o for o in s["semantic"]["objects"] if o.get("id") not in gone] + [o for o in (d.get("add") or []) if isinstance(o, dict)]
    rels = d["relations"] if isinstance(d.get("relations"), list) else s["semantic"]["relations"]
    s["semantic"]["relations"] = [r for r in rels if isinstance(r, dict) and r.get("from") not in gone and r.get("to") not in gone]
    for k in gone: s["geometric"].pop(k, None)
    if isinstance(d.get("geometric"), dict): s["geometric"].update(d["geometric"])
    if isinstance(d.get("styles"), dict): s["visual"].setdefault("styles", {}).update(d["styles"])
    if d.get("theme"): s["visual"]["theme"] = d["theme"]
    if d.get("title"): s["title"] = d["title"]
    tl = d["timeline"] if isinstance(d.get("timeline"), list) else s["timeline"]
    s["timeline"] = [e for e in tl if isinstance(e, dict) and e.get("target") not in gone]
    n = normalize(s); t, _ = tune(n)
    return t if len(evaluate(t)["issues"]) <= len(evaluate(n)["issues"]) else n
