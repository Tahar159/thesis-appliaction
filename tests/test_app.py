"""The browser app: progress events, the edit agent, and the local server's safety checks."""
import asyncio, json, threading, urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
import pytest
from autogen_ext.models.replay import ReplayChatCompletionClient
from sceneagents.agents import Pipeline, edit, no_new_problems
from sceneagents.engine import normalize
from test_all import EX, GEO, PLAN, STYLE, TL, D

ROOT = Path(__file__).parent.parent


def scripted(monkeypatch, **replies):
    import sceneagents.agents as A
    from autogen_agentchat.agents import AssistantAgent as real
    box = {k: ReplayChatCompletionClient(v) for k, v in replies.items()}
    monkeypatch.setattr(A, "AssistantAgent", lambda role, model_client, system_message: real(role, model_client=box[role], system_message=system_message))


def test_progress_events(monkeypatch):
    bad = {**GEO, "f": dict(axes="nope", expr="x^2-4")}
    scripted(monkeypatch, parser=[PLAN], geometry=[D(dict(geometric=bad)), D(dict(geometric=dict(f=GEO["f"])))], style=[STYLE], animation=[TL])
    steps, scenes = [], []
    r = asyncio.run(Pipeline(dict.fromkeys(("light", "standard", "strong")), "loop", on_step=lambda k, v: steps.append((k, v["state"])), on_scene=scenes.append).run("Draw y = x^2 - 4"))
    assert ("vision", "skipped") in steps and ("single", "skipped") in steps and steps.count(("geometry", "done")) == 2
    assert steps[-1] == ("qa", "done") and ("qa", "working") in steps and scenes and not r["final"]["issues"]


def test_edit_changes_only_what_is_named(monkeypatch):
    scripted(monkeypatch, editor=[D(dict(styles=dict(bob=dict(color="#00aa00")), remove=["eq2"]))])
    s = normalize(EX[3]["sir"]); out = asyncio.run(edit(dict.fromkeys(("light", "standard", "strong")), s, "make the bob green, drop the note"))
    assert out["visual"]["styles"]["bob"]["color"] == "#00aa00" and "eq2" not in out["geometric"]
    assert [o["id"] for o in out["semantic"]["objects"]] == [o["id"] for o in s["semantic"]["objects"] if o["id"] != "eq2"]
    assert out["geometric"]["bob"] == s["geometric"]["bob"]


@pytest.fixture
def app(tmp_path, monkeypatch):
    from sceneagents import server
    monkeypatch.delenv("SCENE_API_KEY", raising=False)
    server.Handler.config = str(tmp_path / "config.json")
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler); threading.Thread(target=httpd.serve_forever, daemon=True).start()
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    def call(path, body=None, ctype="application/json", host=None):
        req = urllib.request.Request(f"http://127.0.0.1:{httpd.server_address[1]}{path}", data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": ctype})
        if host: req.add_header("Host", host)
        try:
            with opener.open(req, timeout=10) as r: return r.status, r.read()
        except urllib.error.HTTPError as e: return e.code, e.read()
    yield call, tmp_path, monkeypatch
    httpd.shutdown(); httpd.server_close()


def test_server_pages_and_status(app):
    call, tmp, mp = app
    assert call("/")[0] == 200; code, page = call("/builder.html"); assert code == 200 and b"engine.js" in page and b"agents.js" not in page
    assert call("/engine.js")[0] == 200 and call("/../config.json")[0] == 404 and call("/server.py")[0] == 404
    assert not json.loads(call("/api/status")[1])["model"]
    (tmp / "config.json").write_text((ROOT / "config.example.json").read_text(encoding="utf-8"), encoding="utf-8")
    assert "SCENE_API_KEY" in json.loads(call("/api/status")[1])["note"]
    mp.setenv("SCENE_API_KEY", "secret-value"); st = call("/api/status")[1]
    assert json.loads(st)["model"] and b"secret-value" not in st


def test_every_page_and_the_files_it_loads_are_served(app):
    import re
    call, *_ = app
    for page in ("/index.html", "/lesson.html", "/practice.html", "/solve.html", "/lab.html", "/neural.html", "/network.html", "/builder.html"):
        code, html = call(page); assert code == 200
        for ref in re.findall(r'(?:src|href)="([\w.]+\.(?:js|css|html))"', html.decode()): assert call("/" + ref)[0] == 200, ref


def test_recorded_runs_replay_to_the_saved_scenes():
    from sceneagents.web_runs import build
    runs = build(ROOT / "results" / "trial"); assert len(runs) == 12
    for r in runs:
        assert r["turns"][-1]["scene"] == r["sir"] and abs(r["turns"][-1]["end"] - r["seconds"]) < 1
        assert sum(t["prompt"] + t["out"] for t in r["turns"]) == r["prompt"] + r["out"]
    js = (ROOT / "sceneagents" / "web" / "runs.js").read_text(encoding="utf-8")
    assert json.loads(js[js.index("["):js.rindex(";")]) == json.loads(json.dumps(runs))          # the page shows the current records


def test_server_refuses_other_sites(app):
    call, tmp, mp = app
    assert call("/", host="evil.example")[0] == 403
    assert call("/api/build", {"instruction": "x"}, ctype="text/plain")[0] == 400        # plain cross-site form posts cannot start a run
    assert call("/api/build", {"instruction": "x"})[0] == 409                           # no model configured


def test_chat_route_answers_without_showing_the_key(app):
    """The page "Solve a problem" may use the model of this computer; bad input and errors come back as messages."""
    import sceneagents.agents as A
    call, tmp, mp = app
    msg = {"messages": [{"role": "system", "content": "teacher"}, {"role": "user", "content": "1+1?"}, {"role": "assistant", "content": "3"}, {"role": "user", "content": "sure?"}]}
    assert call("/api/chat", msg)[0] == 409
    (tmp / "config.json").write_text((ROOT / "config.example.json").read_text(encoding="utf-8"), encoding="utf-8"); mp.setenv("SCENE_API_KEY", "secret-value")
    client = ReplayChatCompletionClient(["It is 2."]); mp.setattr(A, "load_clients", lambda config: {"standard": client})
    code, out = call("/api/chat", msg)
    assert code == 200 and json.loads(out)["text"] == "It is 2." and b"secret-value" not in out
    for bad in ({}, {"messages": []}, {"messages": "hi"}, {"messages": [{"role": "user", "content": 5}]}, {"messages": [{"role": "user", "content": "x"}] * 41}):
        code, out = call("/api/chat", bad); assert code == 500 and "messages" in json.loads(out)["error"]
    assert call("/api/chat", msg, ctype="text/plain")[0] == 400


def test_a_repair_may_not_swap_one_problem_for_another():
    q = lambda *ids: dict(issues=[dict(metric="sem", id=i, msg="x") for i in ids])
    assert no_new_problems(q(), q("a")) and no_new_problems(q("a"), q("a", "b")) and no_new_problems(q("a"), q("a"))
    assert not no_new_problems(q("b"), q("a")) and not no_new_problems(q("a", "c"), q("a", "b"))
