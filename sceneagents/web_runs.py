"""Prepare recorded experiment runs for the Agent network page: `python -m sceneagents.web_runs [results/trial]`.

Reads the saved scenes and runs.csv of an experiment and writes sceneagents/web/runs.js. No model is called.
For every agent turn it rebuilds the scene as it stood after that turn, from the agent's own recorded reply.
"""
from __future__ import annotations
import csv, json, math, re, sys
from pathlib import Path

from .engine import evaluate, normalize

ROOT = Path(__file__).parent.parent
LAYER = {"parser": "semantic", "geometry": "geometric", "style": "visual", "animation": "timeline"}


def reply_json(text: str) -> dict:
    a, b = text.find("{"), text.rfind("}")
    return json.loads(text[a:b + 1])


def load(instruction: str, n=None) -> int:
    """The coordinator's task load L = n + 2m + 2v, as in agents.allocate (no reference image in these runs)."""
    maths = bool(re.search(r"[=^]|sin|cos|integral|derivative|equation|函数|积分|导数", instruction, re.I))
    return (n if n is not None else math.ceil(len(instruction) / 60)) + 2 * maths


def issues(sir):
    return [f"{i['id']} {i['msg']}" for i in evaluate(sir)["issues"]]


def replay(run: dict) -> list[dict]:
    """Start time, layer and scene of every turn. The first geometry and visual turns run in parallel; the rest in sequence."""
    turns, sir, clock, seen = [], normalize({}), 0.0, set()
    par = 0.0
    for t in run["record"]["turns"]:
        role, v = t["role"], reply_json(t["reply"])
        first = role not in seen; seen.add(role)
        if first and role in ("geometry", "style"):
            start = par; clock = max(clock, start + t["seconds"])
        else:
            start = clock; clock = start + t["seconds"]
            if role == "parser": par = clock
        if role == "single": sir = normalize(v)
        elif role == "parser": sir = normalize(dict(title=v.get("title"), semantic=v))
        elif role == "geometry": sir = normalize({**sir, "geometric": {**sir["geometric"], **v.get("geometric", v)}})
        elif role == "style": sir = normalize({**sir, "visual": v.get("visual", v)})
        elif role == "animation": sir = normalize({**sir, "timeline": v.get("timeline")})
        turns.append(dict(role=role, tier=t["tier"], start=round(start, 2), end=round(start + t["seconds"], 2), prompt=t["prompt_tokens"], out=t["completion_tokens"],
                          repair=not first, layer=LAYER.get(role, "all"), reply=v, scene=sir))
    for i, t in enumerate(turns):  # only a finished draft can be checked
        if t["role"] in ("animation", "single") or t["repair"]: t["issues"] = issues(t["scene"])
    return turns


def build(src: Path) -> list[dict]:
    rows = {(r["task"], r["condition"], r["repeat"]): r for r in csv.DictReader((src / "runs.csv").open(encoding="utf-8-sig"))}
    out = []
    for (task, cond, rep), r in sorted(rows.items()):
        f = src / "scenes" / f"{task}_{cond}_{rep}.json"
        if not f.exists(): continue
        d = json.loads(f.read_text(encoding="utf-8")); text = d["task"]["instruction"]; n = len(d["sir"]["semantic"]["objects"])
        q = d["final"]
        out.append(dict(task=task, domain=d["task"]["domain"], instruction=text, condition=cond, score=float(r["task_score"]), failed=r["failed"], seconds=float(r["seconds"]), calls=int(r["calls"]), rounds=int(r["rounds"]),
                        prompt=int(r["prompt_tokens"]), out=int(r["completion_tokens"]), load=[load(text), load(text, n)], n=n, quality=dict(loc=q["loc"], lay=q["lay"], sem=q["sem"], tot=q["tot"], ok=q["ok"]), issues=[f"{i['id']} {i['msg']}" for i in q["issues"]], sir=d["sir"], turns=replay(d)))
    return out


def main(src=None):
    src = Path(src or ROOT / "results" / "trial"); runs = build(src)
    dst = Path(__file__).parent / "web" / "runs.js"
    dst.write_text("/* Recorded runs, written by `python -m sceneagents.web_runs`. Do not edit. */\nconst RUNS=" + json.dumps(runs, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    for r in runs:
        same = r["turns"][-1]["scene"] == r["sir"]
        print(f"{r['task']:4} {r['condition']:14} {len(r['turns'])} turns, replay ends at {r['turns'][-1]['end']:.0f} s of {r['seconds']:.0f} s, last draft {'equals' if same else 'differs from'} the final scene")
    print(f"{len(runs)} runs written to {dst} ({dst.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main(*sys.argv[1:2])
