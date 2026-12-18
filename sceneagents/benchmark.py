"""Task correctness: compares a scene with an answer key that the agents never see.

The scores in engine.evaluate only ask whether a scene agrees with itself. These checks ask whether it is
what the instruction asked for: the right function, values, atoms, bonds, algorithm and kind of motion.
"""
import itertools, math, re
from collections import Counter
from .engine import axes_of, center, compile_expr, duration, expr_of, state_at


def _same(a, b):
    try: f, g = compile_expr(str(a)), compile_expr(str(b))
    except ValueError: return False
    pts = [(f(x), g(x)) for x in (-2.3, -1.1, .2, .7, 1.3, 2.1, 3.7)]
    ok = [math.isclose(u, v, rel_tol=1e-3, abs_tol=1e-3) for u, v in pts if math.isfinite(v)]
    return len(ok) >= 3 and all(ok)


def _tracks(s):
    """Positions over time of elements moved by the timeline, sampled only while they move."""
    out = {}
    for e in s["timeline"]:
        if e["action"] in ("drive", "tween"):
            a, b = out.get(e["target"], (1e9, 0)); out[e["target"]] = (min(a, e["start"]), max(b, e["start"] + e["dur"]))
    tr = {}
    for i, (a, b) in out.items():
        ts = [a + (b - a) * (n + .5) / 400 for n in range(400)]; P = []
        for t in ts:
            st = state_at(s, t); P.append(center(st, i) if i in st else None)
        if None not in P and all(math.isfinite(c) for p in P for c in p) and (max(math.dist(P[0], p) for p in P) > .5): tr[i] = (ts, P)
    return tr


def _periodic(P):
    for k in (0, 1):
        v = [p[k] for p in P]; m = (max(v) + min(v)) / 2
        if max(v) - min(v) > .5 and sum((a - m) * (b - m) < 0 for a, b in zip(v, v[1:])) >= 3: return True
    return False


def _parabolic(ts, P):
    h = ts[1] - ts[0]; n = len(P); k = n // 8
    ax = [(P[i + k][0] - 2 * P[i][0] + P[i - k][0]) / (k * h) ** 2 for i in range(k, n - k)]
    ay = [(P[i + k][1] - 2 * P[i][1] + P[i - k][1]) / (k * h) ** 2 for i in range(k, n - k)]
    g = sum(ay) / len(ay)
    return g > 0 and max(abs(a - g) for a in ay) < .1 * g and max(map(abs, ax)) < .1 * g      # y grows downward


def check(s, expect) -> dict:
    """Return {"score": passed/total, "failed": [names]}."""
    st, objs, geo, tl = state_at(s, 0, False), s["semantic"]["objects"], s["geometric"], s["timeline"]
    by = lambda t: [st[o["id"]] for o in objs if o["type"] == t and not st[o["id"]]["missing"]]
    words = " ".join(str(q["p"].get("text", q["label"] if q["type"] == "text" else "")) for q in st.values())
    links, atoms = by("link"), {q["id"]: q["p"]["element"] for q in by("circle") if q["p"].get("element")}
    tracks = _tracks(s) if any(k in expect for k in ("motion", "rigid", "periodic", "parabolic", "circular")) else {}
    R = {}
    for k, v in expect.items():
        if k == "types":
            for t, n in v.items(): R[f"at least {n} {t}"] = len(by(t)) >= n
        elif k == "function":
            for e in v if isinstance(v, list) else [v]: R[f"function {e}"] = any(_same(expr_of(st, q), e) for q in by("curve"))
        elif k == "params":
            for t, name, x in v: R[f"{t} {name} = {x}"] = any(abs(q["p"].get(name, 1e9) - x) < .02 for q in by(t))
        elif k == "points_x": 
            for x in v: R[f"point at x = {x}"] = any(axes_of(st, q) and abs(q["p"].get("x", 1e9) - x) < .02 for q in by("point"))
        elif k == "live": R[f"live {v}"] = re.search(r"\{\w+\." + v + r"\}", words) is not None
        elif k == "values": R["values"] = any(q["p"]["values"] == v for q in by("bars"))
        elif k == "sort": R[f"{v} sort"] = any(e["action"] == "sort" and e["algorithm"] == v for e in tl)
        elif k == "draws": R[f"{v} is drawn in"] = any(e["action"] == "draw" and st.get(e["target"], {}).get("type") == v for e in tl)
        elif k == "atoms": R["atom counts"] = Counter(atoms.values()) == Counter(v)
        elif k == "bonds":
            pairs = {frozenset((q["p"].get("from"), q["p"].get("to"))): str(round(q["p"].get("order", 1))) for q in links if q["p"].get("from") in atoms and q["p"].get("to") in atoms}
            R["bond counts"] = Counter(pairs.values()) == Counter(v)
        elif k == "intro_order": R["atoms appear in turn"] = len({e["start"] for e in tl if e["action"] in ("appear", "draw") and e["target"] in atoms}) >= 3
        elif k == "collinear":
            C = [center(st, i) for i in atoms]
            R["atoms in a line"] = len(C) > 2 and all(abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < .5 * max(math.dist(a, b), math.dist(a, c), .01) for a, b, c in itertools.combinations(C, 3))
        elif k == "motion": R["something moves"] = bool(tracks) or any(e["action"] == "tween" for e in tl)
        elif k == "periodic": R["motion repeats"] = any(_periodic(P) for _, P in tracks.values())
        elif k == "parabolic": R["path is a parabola with constant acceleration"] = any(_parabolic(*v2) for v2 in tracks.values())
        elif k in ("rigid", "circular"):
            good = False
            for i, (ts, P) in tracks.items():
                fixed = [center(st, j) for j, q in st.items() if j != i and j not in tracks and q["type"] in ("circle", "point") and center(st, j)]
                for c in fixed:
                    d = [math.dist(c, p) for p in P]; m = sum(d) / len(d)
                    if m > 1 and max(abs(x - m) for x in d) < .03 * m:
                        a = [math.atan2(p[1] - c[1], p[0] - c[0]) for p in P]; w = [abs((v - u + math.pi) % (2 * math.pi) - math.pi) for u, v in zip(a, a[1:])]
                        good |= k == "rigid" or (max(w) - min(w) < .05 * max(w) and sum(w) > 6)
            R["rod keeps its length" if k == "rigid" else "uniform circular orbit"] = good
        elif k == "spring": R["spring"] = any(q["p"].get("style") == "spring" for q in links + by("line"))
        elif k == "arrows": R[f"{v} arrows"] = sum(q["p"].get("style") == "arrow" for q in links + by("line")) >= v
        elif k == "words":
            for w in v: R[f'label "{w}"'] = w.lower() in words.lower()
        elif k == "chinese": R["labels in Chinese"] = re.search(r"[\u4e00-\u9fff]", words) is not None
        elif k == "right_angle":
            R["right angle"] = any(len(p) == 3 and any(abs((p[i][0] - p[j][0]) * (p[k2][0] - p[j][0]) + (p[i][1] - p[j][1]) * (p[k2][1] - p[j][1])) < .03 * math.dist(p[i], p[j]) * math.dist(p[k2], p[j]) for i, j, k2 in ((1, 0, 2), (0, 1, 2), (0, 2, 1))) for p in (q["p"]["points"] for q in by("polygon")))
        elif k == "radius_line":
            ends = [((q["p"].get("x1"), q["p"].get("y1")), (q["p"].get("x2"), q["p"].get("y2"))) for q in by("line")] + [(center(st, q["p"].get("from")), center(st, q["p"].get("to"))) for q in links]
            R["radius from centre to edge"] = any(math.dist(a, (c["p"]["cx"], c["p"]["cy"])) < .3 and abs(math.dist(a, b) - c["p"]["r"]) < .3 for x, y in ends if x and y and None not in (*x, *y) for a, b in ((x, y), (y, x)) for c in by("circle") if "cx" in c["p"] and "cy" in c["p"])
        else: raise KeyError(f"unknown expectation {k}")
    return dict(score=sum(R.values()) / len(R), failed=[k for k, v in R.items() if not v], total=len(R))
