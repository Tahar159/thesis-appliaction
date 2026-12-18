"""Fault-injection study: what can deterministic checks and tuning find and repair without a language model?"""
import copy, csv, math, random
from pathlib import Path
from .engine import STEP, evaluate, normalize, tune

O = lambda i, t: dict(id=i, type=t, label=i)


def scene(rng, kind):
    """A random valid scene of one family."""
    sn = lambda a, b: round(rng.uniform(a, b) / STEP) * STEP
    if kind == "function":
        a, b = rng.choice([-2, -1, 1, 2]), rng.choice([-1, 0, 1])
        o = [O("title", "text"), O("ax", "axes"), O("f", "curve"), O("tan", "tangent"), O("p", "point"), O("read", "text")]
        g = dict(title=dict(x=17, y=2, text="Tangent line", size=1.5), ax=dict(x=sn(2, 4), y=sn(4, 5), w=28, h=20, xmin=-3, xmax=3, ymin=-4, ymax=4), f=dict(axes="ax", expr=f"{a}*sin(x)+{b}"),
                 tan=dict(curve="f", at=-2, len=8), p=dict(curve="f", x=-2, r=.4), read=dict(x=sn(39, 41), y=sn(8, 20), text="slope = {tan.slope}"))
        r = [("above", "title", "ax"), ("right_of", "read", "ax"), ("on", "p", "f")]
        tl = [dict(action="draw", target="f", start=0, dur=1), dict(action="tween", target="tan", param="at", to=2, start=1, dur=4), dict(action="tween", target="p", param="x", to=2, start=1, dur=4)]
    elif kind == "bars":
        o = [O("bars", "bars"), O("title", "text"), O("note", "text")]
        g = dict(bars=dict(x=sn(4, 8), y=sn(7, 9), w=34, h=16, values=[rng.randint(1, 20) for _ in range(rng.randint(5, 12))]), title=dict(x=24, y=2.5, text="Sorting", size=1.8), note=dict(x=24, y=5, text="Compare and swap", size=1))
        r = [("above", "title", "bars"), ("below", "note", "title")]; tl = [dict(action="sort", target="bars", algorithm=rng.choice(["bubble", "insertion", "selection"]), start=1, dur=8)]
    elif kind == "molecule":
        n, R0, cx, cy = rng.randint(4, 8), 6, sn(13, 17), 14; pos = lambda i, R: dict(cx=round((cx + R * math.cos(2 * math.pi * i / n)) / STEP) * STEP, cy=round((cy + R * math.sin(2 * math.pi * i / n)) / STEP) * STEP)
        o = [O(f"c{i}", "circle") for i in range(n)] + [O(f"b{i}", "link") for i in range(n)] + [O("title", "text"), O("note", "text")]
        g = {**{f"c{i}": dict(**pos(i, R0), r=1.2, element="C") for i in range(n)}, **{f"b{i}": {"from": f"c{i}", "to": f"c{(i + 1) % n}"} for i in range(n)}, "title": dict(x=37, y=10, text="Carbon ring", size=1.8), "note": dict(x=37, y=14, text=f"{n} atoms")}
        r = [("connected", f"c{i}", f"c{(i + 1) % n}") for i in range(n)] + [("above", "title", "note")]; tl = [dict(action="draw", target=f"c{i}", start=i * .3, dur=.5) for i in range(n)]
    elif kind == "pendulum":
        L, th, w = sn(11, 15), rng.uniform(.2, .5), rng.uniform(1.5, 3); cx = sn(15, 18)
        o = [O("piv", "circle"), O("bob", "circle"), O("rod", "link"), O("title", "text"), O("eq", "text")]
        g = dict(piv=dict(cx=cx, cy=4, r=.4), bob=dict(cx=cx, cy=4 + L, r=1.5), rod={"from": "piv", "to": "bob"}, title=dict(x=38, y=9, text="Pendulum", size=1.8), eq=dict(x=38, y=13, text="T = 2π√(L/g)"))
        r = [("connected", "piv", "bob"), ("below", "bob", "piv"), ("above", "title", "eq")]
        tl = [dict(action="drive", target="bob", start=0, dur=10, set=dict(cx=f"{cx}+{L}*sin({th:.3f}*cos({w:.3f}*t))", cy=f"4+{L}*cos({th:.3f}*cos({w:.3f}*t))"))]
    else:
        n = rng.randint(3, 5); bw = 6; gap = (44 - n * bw) / (n - 1) if n > 1 else 0; y = sn(10, 15)
        o = [O(f"n{i}", "rect") for i in range(n)] + [O(f"a{i}", "link") for i in range(n - 1)] + [O("title", "text")]
        g = {**{f"n{i}": dict(x=round((2 + i * (bw + gap)) / STEP) * STEP, y=y, w=bw, h=3, text=f"Step {i + 1}") for i in range(n)}, **{f"a{i}": {"from": f"n{i}", "to": f"n{i + 1}", "style": "line"} for i in range(n - 1)}, "title": dict(x=24, y=3, text="Process", size=1.8)}
        r = [("left_of", f"n{i}", f"n{i + 1}") for i in range(n - 1)] + [("above", "title", "n0")]; tl = [dict(action="appear", target=f"n{i}", start=i * .8, dur=.6) for i in range(n)]
    s = normalize(dict(title=kind, semantic=dict(objects=o, relations=[{"type": a, "from": b, "to": c} for a, b, c in r]), geometric=g, visual={}, timeline=tl))
    q = evaluate(s)
    assert not q["issues"], (kind, q["issues"])
    return s


KINDS = ["function", "bars", "molecule", "pendulum", "process"]
PLACED = {"text": ("x", "y"), "circle": ("cx", "cy"), "rect": ("x", "y"), "bars": ("x", "y"), "axes": ("x", "y")}


def inject(s0, fault, rng):
    """Damage one valid scene. Returns the damaged scene."""
    s = copy.deepcopy(s0); g, tl, objs = s["geometric"], s["timeline"], s["semantic"]["objects"]; ty = {o["id"]: o["type"] for o in objs}
    moving = {e["target"] for e in tl if e["action"] in ("drive", "tween")}
    texts = [i for i in g if ty[i] == "text"]; placed = [i for i in g if ty[i] in PLACED and i not in moving]
    if fault == "off-grid position": i = rng.choice(placed); k = rng.choice(PLACED[ty[i]]); g[i][k] += rng.choice([-1, 1]) * rng.uniform(.04, .12)
    elif fault == "outside the stage": i = rng.choice(texts); g[i][rng.choice("xy")] += rng.choice([-1, 1]) * 40
    elif fault == "overlapping label":
        i = rng.choice(texts); j = rng.choice([x for x in placed if x != i and ty[x] != "axes"]); a, b = PLACED[ty[j]]; half = lambda k: g[j].get(k, 0) / 2 if ty[j] in ("rect", "bars") else 0
        g[i]["x"], g[i]["y"] = g[j][a] + half("w"), g[j][b] + half("h")
    elif fault == "missing geometry": del g[rng.choice(list(g))]
    elif fault == "broken reference":
        i = rng.choice([x for x in g if any(k in g[x] for k in ("axes", "curve", "from"))] or texts); g[i][next((k for k in ("axes", "curve", "from") if k in g[i]), "anchor")] = "ghost"
        if ty[i] == "text": g[i].pop("x")
    elif fault == "violated relation":
        r = rng.choice([x for x in s["semantic"]["relations"] if x["type"] in ("above", "below", "left_of", "right_of")]); r["from"], r["to"] = r["to"], r["from"]
    elif fault == "motion off stage":
        i = rng.choice([x for x in placed if ty[x] in ("text", "circle", "rect", "bars")]); k = PLACED[ty[i]][0]; tl.append(dict(action="tween", target=i, param=k, to=rng.choice([-30, 80]), start=1, dur=2))
    elif fault == "unknown timeline target": tl.append(dict(action="appear", target="ghost", start=1, dur=1))
    return s


FAULTS = ["off-grid position", "outside the stage", "overlapping label", "missing geometry", "broken reference", "violated relation", "motion off stage", "unknown timeline target"]


def study(out, per_kind=40, seed=2026):
    rng, rows = random.Random(seed), []
    for kind in KINDS:
        for n in range(per_kind):
            s = scene(rng, kind)
            for f in FAULTS:
                d = inject(s, f, rng); q = evaluate(d); t = evaluate(tune(d)[0])
                rows.append(dict(family=kind, scene=n, fault=f, issues_before=len(q["issues"]), issues_after=len(t["issues"]), detected=int(bool(q["issues"])), repaired=int(bool(q["issues"]) and not t["issues"])))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", newline="", encoding="utf-8") as h: w = csv.DictWriter(h, rows[0]); w.writeheader(); w.writerows(rows)
    return rows
