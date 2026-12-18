import asyncio, json, math
from pathlib import Path
import pytest
from autogen_ext.models.replay import ReplayChatCompletionClient
from sceneagents.agents import AgentError, Pipeline, allocate, parse_json
from sceneagents.benchmark import check
from sceneagents.engine import compile_expr, evaluate, normalize, trace, tune
from sceneagents.experiment import analyse, run_all
ROOT = Path(__file__).parent.parent
EX = json.loads((ROOT / "sceneagents/examples.json").read_text(encoding="utf-8"))
TASKS = {t["id"]: t for t in json.loads((ROOT / "benchmark/tasks.json").read_text(encoding="utf-8"))}


@pytest.mark.parametrize("src,x,y", [("-x^2", 3, -9), ("2x+1", 3, 7), ("2^-1", 0, .5), ("2^3^2", 0, 512), ("2(x+1)", 1, 4), ("exp(-x/4)*cos(3*x)", 0, 1)])
def test_expression(src, x, y): assert compile_expr(src)(x) == pytest.approx(y)


@pytest.mark.parametrize("src", ["x+", "foo(x)", "__import__('os')", "(x", "", "1.2.3"])
def test_bad_expression(src):
    with pytest.raises(ValueError): compile_expr(src)


def test_undefined_is_nan(): assert math.isnan(compile_expr("sqrt(x)")(-1)) and math.isnan(compile_expr("1/x")(0))


@pytest.mark.parametrize("algo", ["bubble", "selection", "insertion"])
def test_sort(algo): assert trace((5, 3, 9, 1, 1), algo)[-1][3] == (1, 1, 3, 5, 9)


@pytest.mark.parametrize("e", EX, ids=lambda e: e["name"])
def test_examples_are_clean(e): assert evaluate(normalize(e["sir"]))["issues"] == []


def test_tune_never_changes_input():
    s = normalize(EX[0]["sir"]); s["geometric"]["title"]["y"] = -5; before = json.dumps(s); t, f = tune(s)
    assert json.dumps(s) == before and f and not evaluate(t)["issues"]


def test_normalize_survives_rubbish():
    for v in (None, [], "x", {"semantic": 3}, {"semantic": {"objects": [1, {"id": "a b", "type": "text"}, {"id": "a", "type": "nope"}]}, "visual": {"styles": []}, "timeline": "no"}):
        assert normalize(v)["semantic"]["objects"] == []; evaluate(normalize(v))


def test_answer_key():
    s = {e["name"]: normalize(e["sir"]) for e in EX}
    assert check(s["Benzene"], TASKS["c7"]["expect"])["score"] == 1
    assert check(s["Pendulum"], TASKS["p1"]["expect"])["score"] == 1
    assert check(s["Tangent line"], TASKS["f1"]["expect"])["failed"] == ["function x^2-2*x"]      # right kind of scene, wrong function
    assert "atom counts" in check(s["Benzene"], TASKS["c5"]["expect"])["failed"]


def ball(path): return normalize(dict(semantic=dict(objects=[dict(id="s", type="circle"), dict(id="b", type="circle")]), geometric=dict(s=dict(cx=24, cy=13, r=1), b=dict(cx=32, cy=13, r=1)), timeline=[dict(action="drive", target="b", start=0, dur=8, set=path)]))


def test_motion_checks():
    orbit, proj, straight = ball(dict(cx="24+8*cos(t)", cy="13+8*sin(t)")), ball(dict(cx="5+4*t", cy="20-8*t+t^2")), ball(dict(cx="5+4*t", cy="10"))
    uneven = ball(dict(cx="24+8*cos(t+0.5*sin(t))", cy="13+8*sin(t+0.5*sin(t))"))
    assert check(orbit, dict(circular=True))["score"] == 1 and check(proj, dict(parabolic=True))["score"] == 1
    assert check(straight, dict(parabolic=True))["score"] == 0 and check(uneven, dict(circular=True))["score"] == 0 and check(orbit, dict(parabolic=True))["score"] == 0


def test_every_task_key_is_supported():
    for t in TASKS.values(): check(normalize(EX[0]["sir"]), t["expect"])


def test_allocation():
    assert allocate("adaptive", "draw a box", 3)["geometry"] == "standard" and allocate("adaptive", "draw", 20)["geometry"] == "strong" and allocate("adaptive", "draw", 3)["parser"] == "light"
    assert set(allocate("uniform", "x", 50).values()) == {"standard"}


def test_parse_json(): assert parse_json('Here:\n```json\n{"a": {"b": 1}}\n```') == {"a": {"b": 1}}


# ---- real AutoGen agents, scripted model replies
D = json.dumps
PLAN = D(dict(title="Parabola", objects=[dict(id=i, type=t, label=i) for i, t in (("ax", "axes"), ("f", "curve"), ("ti", "text"))], relations=[{"type": "on", "from": "f", "to": "ax"}]))
GEO = dict(ax=dict(x=6, y=5, w=34, h=20, xmin=-3, xmax=3, ymin=-5, ymax=5), f=dict(axes="ax", expr="x^2-4"), ti=dict(x=24, y=2.5, text="Parabola", size=1.8))
STYLE, TL = D(dict(theme="paper", styles={})), D(dict(timeline=[dict(action="draw", target="f", start=0, dur=2)]))


# One AutoGen replay client per role, so parallel agents cannot take each other's reply.
def run(mode, monkeypatch, **replies):
    import sceneagents.agents as A
    from autogen_agentchat.agents import AssistantAgent as real
    box = {k: ReplayChatCompletionClient(v) for k, v in replies.items()}
    monkeypatch.setattr(A, "AssistantAgent", lambda role, model_client, system_message: real(role, model_client=box[role], system_message=system_message))
    return asyncio.run(Pipeline(dict.fromkeys(("light", "standard", "strong")), mode).run("Draw y = x^2 - 4"))


def test_loop_repairs(monkeypatch):
    bad = {**GEO, "f": dict(axes="nope", expr="x^2-4")}
    r = run("loop", monkeypatch, parser=[PLAN], geometry=[D(dict(geometric=bad)), D(dict(geometric=dict(f=GEO["f"])))], style=[STYLE], animation=[TL])
    assert r["first"]["issues"] and not r["final"]["issues"] and r["record"]["rounds"] == 1 and r["record"]["calls"] == 5 and r["record"]["prompt_tokens"] > 0


def test_no_feedback_mode_keeps_errors(monkeypatch):
    r = run("multi", monkeypatch, parser=[PLAN], geometry=[D(dict(geometric={**GEO, "f": dict(axes="nope", expr="x")}))], style=[STYLE], animation=[TL])
    assert r["final"]["issues"] and r["record"]["calls"] == 4


def test_bad_json_is_retried_once(monkeypatch):
    r = run("multi", monkeypatch, parser=["sorry", PLAN], geometry=[D(dict(geometric=GEO))], style=[STYLE], animation=[TL]); assert r["record"]["retries"] == 1
    with pytest.raises(AgentError): run("multi", monkeypatch, parser=["no", "still no"])


def test_experiment_resumes_and_analyses(monkeypatch, tmp_path):
    import sceneagents.experiment as X

    class Fake:
        def __init__(self, clients, mode, policy): self.mode = mode
        async def run(self, text):
            if self.mode == "multi" and "water" in text: raise RuntimeError("service down")
            s = normalize(EX[0]["sir"]); q = evaluate(s); return dict(sir=s, first=q, final=q, record=dict(calls=1, rounds=0, retries=0, seconds=1, prompt_tokens=10, completion_tokens=5))
    monkeypatch.setattr(X, "Pipeline", Fake); T = [TASKS[i] for i in ("f1", "c1", "f7")]
    path = asyncio.run(run_all({}, T, tmp_path, repeats=2, log=lambda m: None)); n = len(path.read_text(encoding="utf-8").splitlines()); assert n == 25
    asyncio.run(run_all({}, T, tmp_path, repeats=2, log=lambda m: None)); assert len(path.read_text(encoding="utf-8").splitlines()) == n
    text = analyse(path); assert "| multi | 6 | 2 |" in text and "loop − single" in text
