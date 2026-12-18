import argparse, asyncio, json, sys
from pathlib import Path
from .engine import evaluate, load, normalize
HERE = Path(__file__).parent


def show(q):
    print(f"Localization {q['loc']:.1%}  Layout {q['lay']:.1%}  Semantic {q['sem']:.1%}  Open problems: {len(q['issues'])}")
    for i in q["issues"]: print("  -", i["id"], i["msg"])


def save(sir, out, video=True):
    from .render import save_mp4, save_png
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    (out / "scene.json").write_text(json.dumps(sir, ensure_ascii=False, indent=1), encoding="utf-8"); save_png(sir, out / "scene.png")
    if video: save_mp4(sir, out / "scene.mp4")
    print("Saved to", out.resolve())


def main():
    ap = argparse.ArgumentParser(prog="python -m sceneagents", description=__import__("sceneagents").__doc__); sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="build a scene from an instruction"); b.add_argument("instruction"); b.add_argument("--image"); b.add_argument("--mode", default="loop", choices=["single", "multi", "loop"]); b.add_argument("--policy", default="adaptive", choices=["adaptive", "uniform"])
    e = sub.add_parser("examples", help="draw the four hand-made examples; needs no model")
    r = sub.add_parser("render", help="draw a saved scene file"); r.add_argument("scene")
    for p in (b, e, r): p.add_argument("--out", default="output"); p.add_argument("--no-video", action="store_true")
    v = sub.add_parser("evaluate", help="check a saved scene file"); v.add_argument("scene")
    x = sub.add_parser("experiment", help="run the benchmark"); x.add_argument("--repeats", type=int, default=3); x.add_argument("--tasks", help="comma-separated ids; default all"); x.add_argument("--conditions", default="single,multi,loop,loop_adaptive"); x.add_argument("--parallel", type=int, default=2)
    a = sub.add_parser("analyse", help="make the result tables"); a.add_argument("runs", nargs="?", default="results/runs.csv")
    f = sub.add_parser("faults", help="repeat the fault-injection study; needs no model")
    w = sub.add_parser("app", help="open the browser app"); w.add_argument("--port", type=int, default=8765); w.add_argument("--no-browser", action="store_true")
    for p in (b, x, w): p.add_argument("--config", default="config.json")
    for p in (x, f): p.add_argument("--results", default="results")
    g = ap.parse_args()
    if g.cmd == "app":
        from .server import serve
        serve(g.port, g.config, not g.no_browser)
    elif g.cmd == "examples":
        for k in json.loads((HERE / "examples.json").read_text(encoding="utf-8")): save(normalize(k["sir"]), Path(g.out) / k["name"].lower().replace(" ", "-"), not g.no_video)
    elif g.cmd == "render": save(load(g.scene), g.out, not g.no_video)
    elif g.cmd == "evaluate": show(evaluate(load(g.scene)))
    elif g.cmd == "faults":
        from .faults import FAULTS, study
        R = study(Path(g.results) / "faults.csv"); print(f"{'Fault':26}{'Cases':>7}{'Detected':>10}{'Repaired':>10}")
        for k in FAULTS: z = [r for r in R if r["fault"] == k]; print(f"{k:26}{len(z):7}{sum(r['detected'] for r in z) / len(z):10.1%}{sum(r['repaired'] for r in z) / len(z):10.1%}")
    elif g.cmd == "analyse":
        from .experiment import analyse
        print(analyse(g.runs))
    else:
        from .agents import AgentError, Pipeline, load_clients
        if not Path(g.config).exists(): sys.exit("No config.json yet. Copy config.example.json to config.json and fill in your model service.")
        try: clients = load_clients(g.config)
        except AgentError as err: sys.exit(str(err))
        if g.cmd == "build":
            image = None
            if g.image:
                from PIL import Image as I; from autogen_core import Image; image = Image(I.open(g.image).convert("RGB"))
            try: res = asyncio.run(Pipeline(clients, g.mode, g.policy, log=lambda k, m: print(f"  {k}: {m}")).run(g.instruction, image))
            except Exception as err: sys.exit(f"The run stopped: {type(err).__name__}: {err}")
            show(res["final"]); save(res["sir"], g.out, not g.no_video); (Path(g.out) / "record.json").write_text(json.dumps(res["record"], ensure_ascii=False, indent=1), encoding="utf-8")
        else:
            from .experiment import run_all
            T = json.loads((HERE.parent / "benchmark" / "tasks.json").read_text(encoding="utf-8"))
            if g.tasks: T = [t for t in T if t["id"] in g.tasks.split(",")]
            print("Saved:", asyncio.run(run_all(clients, T, g.results, g.conditions.split(","), g.repeats, g.parallel)))


if __name__ == "__main__": main()
