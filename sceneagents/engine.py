"""Scene engine: Scene Integrated Representation (SIR), parameter tuning and quality checks.

No language model is used here; everything is deterministic.
Stage: 48 x 27 cells, origin top-left, y grows downward, snap step 0.25 cell.
"""
from __future__ import annotations
import copy, json, math, re
from functools import lru_cache

W, H, STEP = 48, 27, 0.25
TYPES = ["axes", "curve", "point", "tangent", "area", "riemann", "bars", "circle", "rect", "polygon", "line", "link", "text"]
RELATIONS = ["left_of", "right_of", "above", "below", "inside", "connected", "on", "aligned_h", "aligned_v"]
ACTIONS = ["appear", "draw", "fade", "tween", "drive", "highlight", "sort"]
THEMES = ["board", "paper", "blueprint"]
NUM = "x y w h cx cy r x1 y1 x2 y2 xmin xmax ymin ymax from_x to_x at len a b n size dx dy order".split()
STR = "expr curve axes from to style text anchor element align".split()
DEFAULTS = {
    "axes": dict(x=8, y=4, w=30, h=18, xmin=-1, xmax=5, ymin=-1, ymax=5), "curve": {}, "point": dict(r=.4),
    "tangent": dict(len=10), "area": {}, "riemann": dict(n=6), "bars": dict(x=6, y=5, w=36, h=18, values=[]),
    "circle": dict(r=1), "rect": dict(w=6, h=3), "polygon": dict(points=[]), "line": {},
    "link": dict(style="line", order=1), "text": dict(size=1.1, align="center")}
POS = {"axes": ["x", "y", "w", "h"], "rect": ["x", "y", "w", "h"], "bars": ["x", "y", "w", "h"], "circle": ["cx", "cy"],
       "line": ["x1", "y1", "x2", "y2"], "text": ["x", "y", "dx", "dy"]}
SOLID = {"axes", "bars", "circle", "rect"}


# ---------------------------------------------------------------- expressions (own parser, never eval)
_FN = dict(sin=math.sin, cos=math.cos, tan=math.tan, asin=math.asin, acos=math.acos, atan=math.atan, exp=math.exp,
           ln=math.log, log=math.log, sqrt=math.sqrt, abs=abs, floor=math.floor, min=min, max=max, pow=pow,
           sign=lambda v: (v > 0) - (v < 0))


@lru_cache(maxsize=4096)
def compile_expr(src: str):
    """Parse a formula in one variable (x or t) and return a function. Raises ValueError if it is not valid."""
    tk = re.findall(r"\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[a-z]+|\S", src.replace("**", "^"), re.I)
    i = 0
    peek = lambda: tk[i] if i < len(tk) else None

    def take():
        nonlocal i
        if i >= len(tk):
            raise ValueError(f'"{src}" ends too early')
        i += 1
        return tk[i - 1]

    def need(c):
        if take() != c:
            raise ValueError(f'expected "{c}" in "{src}"')

    def add():
        a = mul()
        while peek() in ("+", "-"):
            o, l, r = take(), a, mul()
            a = (lambda v, l=l, r=r: l(v) + r(v)) if o == "+" else (lambda v, l=l, r=r: l(v) - r(v))
        return a

    def mul():
        a = unary()
        while True:
            o = peek()
            if o in ("*", "/"):
                take(); l, r = a, unary()
                a = (lambda v, l=l, r=r: l(v) * r(v)) if o == "*" else (lambda v, l=l, r=r: l(v) / r(v))
            elif o and re.match(r"[a-z(]", o, re.I):      # implicit product, as in 2x
                l, r = a, power()
                a = lambda v, l=l, r=r: l(v) * r(v)
            else:
                return a

    def unary():
        if peek() == "-":
            take(); a = unary()
            return lambda v: -a(v)
        if peek() == "+":
            take(); return unary()
        return power()

    def power():
        a = atom()
        if peek() == "^":
            take(); b = unary()
            return lambda v: a(v) ** b(v)
        return a

    def atom():
        k = take()
        if k == "(":
            a = add(); need(")")
            return a
        if re.match(r"[\d.]", k):
            try:
                n = float(k)
            except ValueError:
                raise ValueError(f'bad number "{k}"')
            return lambda v: n
        if k in ("x", "t"):
            return lambda v: v
        if k == "pi":
            return lambda v: math.pi
        if k == "e":
            return lambda v: math.e
        if k in _FN:
            need("("); args = [add()]
            while peek() == ",":
                take(); args.append(add())
            need(")")
            return lambda v: _FN[k](*[a(v) for a in args])
        raise ValueError(f'unknown symbol "{k}" in "{src}"')

    raw = add()
    if i < len(tk):
        raise ValueError(f'unexpected "{tk[i]}" in "{src}"')

    def f(v):
        try:
            y = raw(v)
            return float(y) if not isinstance(y, complex) else math.nan
        except (ValueError, ZeroDivisionError, OverflowError, TypeError):
            return math.nan
    return f


# ---------------------------------------------------------------- normalisation
def _num(v):
    try:
        v = float(v)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def _tidy(v):
    return int(v) if v == int(v) else v


def ok_id(s):
    return isinstance(s, str) and re.fullmatch(r"[A-Za-z]\w{0,40}", s, re.A) is not None


def norm_geo(p):
    o = {}
    if not isinstance(p, dict):
        return o
    for k in NUM:
        v = _num(p.get(k))
        if v is not None:
            o[k] = _tidy(v)
    for k in STR:
        if p.get(k) is not None:
            o[k] = str(p[k])[:160]
    if isinstance(p.get("values"), list):
        o["values"] = [_tidy(v) for v in map(_num, p["values"]) if v is not None and v >= 0][:24]
    if isinstance(p.get("points"), list):
        pts = [[_num(c) for c in q] for q in p["points"] if isinstance(q, (list, tuple)) and len(q) == 2]
        o["points"] = [q for q in pts if None not in q][:40]
    return o


def _norm_event(e):
    if not isinstance(e, dict) or e.get("action") not in ACTIONS or not ok_id(e.get("target")):
        return None
    a = e["action"]
    o = dict(action=a, target=e["target"], start=max(0, min(120, _num(e.get("start")) or 0)), dur=max(.05, min(60, _num(e.get("dur")) or 1)))
    if a == "tween":
        to = _num(e.get("to"))
        if e.get("param") not in NUM or to is None:
            return None
        o.update(param=e["param"], to=to)
        if _num(e.get("from")) is not None:
            o["from"] = _num(e["from"])
    if a == "drive":
        s = e.get("set") if isinstance(e.get("set"), dict) else {}
        o["set"] = {k: str(v)[:200] for k, v in s.items() if k in NUM}
        if not o["set"]:
            return None
    if a == "sort":
        o["algorithm"] = e.get("algorithm") if e.get("algorithm") in ("bubble", "selection", "insertion") else "bubble"
    return o


def normalize(s) -> dict:
    """Turn whatever an agent or a person wrote into a valid SIR; unknown parts are dropped."""
    d = lambda v: v if isinstance(v, dict) else {}
    l = lambda v: v if isinstance(v, list) else []
    s = d(s); sem = d(s.get("semantic")); vis = d(s.get("visual")); geo = d(s.get("geometric")); sty = d(vis.get("styles"))
    objects, seen = [], set()
    for o in l(sem.get("objects")):
        if isinstance(o, dict) and ok_id(o.get("id")) and o.get("type") in TYPES and o["id"] not in seen and len(objects) < 60:
            seen.add(o["id"]); objects.append(dict(id=o["id"], type=o["type"], label=str(o.get("label") or o["id"])[:120]))
    rel = [dict(type=r["type"], **{"from": r["from"], "to": r["to"]}) for r in l(sem.get("relations"))
           if isinstance(r, dict) and r.get("type") in RELATIONS and ok_id(r.get("from")) and ok_id(r.get("to"))][:80]
    geometric, styles = {}, {}
    for o in objects:
        if o["id"] in geo:
            geometric[o["id"]] = norm_geo(geo[o["id"]])
        v, t = d(sty.get(o["id"])), {}
        if isinstance(v.get("color"), str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v["color"]): t["color"] = v["color"]
        if (_num(v.get("width")) or 0) > 0: t["width"] = min(12, _num(v["width"]))
        if _num(v.get("fill")) is not None: t["fill"] = max(0, min(1, _num(v["fill"])))
        if v.get("dash") is True: t["dash"] = True
        if t: styles[o["id"]] = t
    ev = sorted([e for e in map(_norm_event, l(s.get("timeline"))) if e][:120], key=lambda e: e["start"])
    return dict(title=str(s.get("title") or "Untitled scene")[:120],
                semantic=dict(objects=objects, relations=rel, motion=str(sem.get("motion") or "")[:600]), geometric=geometric,
                visual=dict(theme=vis.get("theme") if vis.get("theme") in THEMES else "board", styles=styles), timeline=ev)


def duration(s):
    return max([2] + [e["start"] + e["dur"] for e in s["timeline"]]) + 1


# ---------------------------------------------------------------- algorithm traces (computed, not generated)
@lru_cache(maxsize=256)
def trace(values: tuple, algo: str):
    """Every comparison and swap of a sorting algorithm, as (type, i, j, array before, finished positions)."""
    a, f, done, n = list(values), [], set(), len(values)
    push = lambda t, i, j: f.append((t, i, j, tuple(a), frozenset(done)))

    def swap(i, j):
        push("swap", i, j); a[i], a[j] = a[j], a[i]
    if algo == "selection":
        for i in range(n):
            m = i
            for j in range(i + 1, n):
                push("cmp", m, j)
                if a[j] < a[m]: m = j
            if m != i: swap(i, m)
            done.add(i)
    elif algo == "insertion":
        for i in range(1, n):
            for j in range(i, 0, -1):
                push("cmp", j - 1, j)
                if a[j - 1] <= a[j]: break
                swap(j - 1, j)
    else:
        for i in range(n):
            s = False
            for j in range(n - 1 - i):
                push("cmp", j, j + 1)
                if a[j] > a[j + 1]: swap(j, j + 1); s = True
            done.add(n - 1 - i)
            if not s: break
    done.update(range(n)); push("end", -1, -1)
    return f


# ---------------------------------------------------------------- scene state at time t
ease = lambda k: k * k * (3 - 2 * k)


def state_at(s, t, timeline=True):
    st = {}
    for o in s["semantic"]["objects"]:
        g = s["geometric"].get(o["id"])
        st[o["id"]] = dict(id=o["id"], type=o["type"], label=o["label"], p={**DEFAULTS[o["type"]], **(g or {})}, o=1.0, prog=1.0, glow=0.0, missing=not g)
    if not timeline:
        return st
    for e in s["timeline"]:
        if e["action"] in ("appear", "draw") and e["target"] in st:
            st[e["target"]]["o"] = 0.0
    for e in s["timeline"]:
        q = st.get(e["target"])
        if q is None or t < e["start"]:
            continue
        k, a = min(1, (t - e["start"]) / e["dur"]), e["action"]
        if a == "appear": q["o"], q["prog"] = ease(k), 1.0
        elif a == "draw": q["o"], q["prog"] = 1.0, ease(k)
        elif a == "fade": q["o"] = 1 - ease(k)
        elif a == "tween":
            f = e.get("from", q["p"].get(e["param"], 0)); q["p"][e["param"]] = f + (e["to"] - f) * ease(k)
        elif a == "drive":
            for key, src in e["set"].items():
                try: v = compile_expr(src)(min(t - e["start"], e["dur"]))
                except ValueError: continue
                if math.isfinite(v): q["p"][key] = v
        elif a == "highlight": q["glow"] = math.sin(math.pi * k) if k < 1 else 0
        elif a == "sort" and q["p"].get("values"):
            f = trace(tuple(q["p"]["values"]), e["algorithm"]); z = k * (len(f) - 1); i = min(len(f) - 1, int(z))
            q["frame"], q["fk"] = f[i], ease(z - i)
    return st


# ---------------------------------------------------------------- geometry
def expr_of(st, q):
    return q["p"].get("expr") if q["p"].get("expr") is not None else st.get(q["p"].get("curve"), {}).get("p", {}).get("expr")


def axes_of(st, q):
    a = st.get(q["p"].get("axes") or st.get(q["p"].get("curve"), {}).get("p", {}).get("axes"))
    return a if a and a["type"] == "axes" else None


def to_stage(a, x, y):
    return (a["x"] + (x - a["xmin"]) / ((a["xmax"] - a["xmin"]) or math.nan) * a["w"], a["y"] + a["h"] - (y - a["ymin"]) / ((a["ymax"] - a["ymin"]) or math.nan) * a["h"])


def fn_of(st, q):
    e = expr_of(st, q)
    try: return compile_expr(e) if e is not None else None
    except ValueError: return None


def slope(f, x):
    return (f(x + 1e-4) - f(x - 1e-4)) / 2e-4


def center(st, i, depth=0):
    q = st.get(i)
    if q is None or depth > 4: return None
    p, t = q["p"], q["type"]
    try:
        if t == "circle": return p["cx"], p["cy"]
        if t in ("axes", "rect", "bars"): return p["x"] + p["w"] / 2, p["y"] + p["h"] / 2
        if t in ("point", "tangent"):
            a = axes_of(st, q)
            if not a: return p.get("cx", p.get("x")), p.get("cy", p.get("y"))
            X = p["x"] if t == "point" else p["at"]; f = fn_of(st, q)
            return to_stage(a["p"], X, f(X) if f else p["y"])
        if t == "text":
            if p.get("anchor") in st:
                c = center(st, p["anchor"], depth + 1)
                return c and (c[0] + p.get("dx", 0), c[1] + p.get("dy", -2))
            return p["x"], p["y"]
        if t == "line": return (p["x1"] + p["x2"]) / 2, (p["y1"] + p["y2"]) / 2
        if t == "link":
            a, b = center(st, p["from"], depth + 1), center(st, p["to"], depth + 1)
            return a and b and ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if t == "polygon":
            n = len(p["points"])
            return (sum(v[0] for v in p["points"]) / n + p.get("dx", 0), sum(v[1] for v in p["points"]) / n + p.get("dy", 0)) if n else None
        a = axes_of(st, q)
        return a and center(st, a["id"])
    except (KeyError, TypeError):
        return None


def text_width(s, size):
    """Font-independent estimate, so that scores are identical on every machine."""
    return sum(1.0 if ord(c) > 0x2E80 else .55 for c in s) * size


def live_text(st, s):
    """Fill {id.param} with current values; slope, y, value (integral or sum) are computed."""
    def sub(m):
        q, k = st.get(m[1]), m[2]
        if not q: return m[0]
        p, v = q["p"], q["p"].get(k)
        f = q["type"] in ("tangent", "point", "riemann", "area") and fn_of(st, q)
        try:
            if f and k == "slope": v = slope(f, p["at"])
            if f and k == "y": v = f(p.get("x", p.get("at")))
            if f and k == "value": v = quad(f, p, q["type"])
            if k == "n": v = int(v + .5)
            return f"{round(v, 2):g}" if math.isfinite(v) else m[0]
        except (KeyError, TypeError): return m[0]
    return re.sub(r"\{(\w+)\.(\w+)\}", sub, str(s if s is not None else ""))


def quad(f, p, kind):
    n = 400 if kind == "area" else max(1, int(p["n"] + .5)); d = (p["b"] - p["a"]) / n
    return sum(f(p["a"] + (i + (.5 if kind == "area" else 0)) * d) * d for i in range(n))


def bbox(st, i):
    """Bounding box (x0, y0, x1, y1) in cells, or None if the element cannot be placed."""
    q = st.get(i)
    if not q or q["missing"]: return None
    p, t = q["p"], q["type"]
    try:
        if t in ("axes", "rect", "bars"): b = p["x"], p["y"], p["x"] + p["w"], p["y"] + p["h"]
        elif t in ("circle", "point"):
            c = center(st, i); b = c[0] - p["r"], c[1] - p["r"], c[0] + p["r"], c[1] + p["r"]
        elif t in ("line", "link"):
            A, B = ((p["x1"], p["y1"]), (p["x2"], p["y2"])) if t == "line" else (center(st, p["from"]), center(st, p["to"]))
            b = min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1])
        elif t == "polygon":
            if len(p["points"]) < 3: return None
            X = [v[0] + p.get("dx", 0) for v in p["points"]]; Y = [v[1] + p.get("dy", 0) for v in p["points"]]
            b = min(X), min(Y), max(X), max(Y)
        elif t == "text":
            c = center(st, i); w = text_width(live_text(st, p.get("text", q["label"])), p["size"])
            x = c[0] - {"left": 0, "right": w}.get(p.get("align"), w / 2)
            b = x, c[1] - p["size"] * .6, x + w, c[1] + p["size"] * .6
        else:
            a = axes_of(st, q)["p"]; b = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
        return b if all(math.isfinite(v) for v in b) else None
    except (KeyError, TypeError):
        return None


overlap = lambda a, b, m=.1: a[0] < b[2] - m and b[0] < a[2] - m and a[1] < b[3] - m and b[1] < a[3] - m
in_stage = lambda b, m=.05: b[0] >= -m and b[1] >= -m and b[2] <= W + m and b[3] <= H + m


def tied(s, a, b):
    return a["p"].get("anchor") == b["id"] or b["p"].get("anchor") == a["id"] or any(
        {r["from"], r["to"]} == {a["id"], b["id"]} and r["type"] in ("inside", "on") for r in s["semantic"]["relations"])


def related(st, r):
    f, g, k = r["from"], r["to"], r["type"]
    A, B, a, b, p, q = st[f], st[g], center(st, f), center(st, g), bbox(st, f), bbox(st, g)
    if not (a and b and p and q): return False
    if k == "left_of": return a[0] < b[0]
    if k == "right_of": return a[0] > b[0]
    if k == "above": return a[1] < b[1]
    if k == "below": return a[1] > b[1]
    if k == "aligned_h": return abs(a[1] - b[1]) <= .5
    if k == "aligned_v": return abs(a[0] - b[0]) <= .5
    if k == "inside": return p[0] >= q[0] - .5 and p[1] >= q[1] - .5 and p[2] <= q[2] + .5 and p[3] <= q[3] + .5
    if k == "connected":
        ends = lambda o: (o["p"].get("from"), o["p"].get("to")) if o["type"] == "link" else ()
        return any(set(ends(o)) == {f, g} for o in st.values()) or g in ends(A) or f in ends(B) or A["p"].get("anchor") == g or B["p"].get("anchor") == f or (
            "line" in (A["type"], B["type"]) and overlap((p[0] - .5, p[1] - .5, p[2] + .5, p[3] + .5), q, 0))
    ea = expr_of(st, A)
    return g in (A["p"].get("axes"), A["p"].get("curve"), A["p"].get("anchor")) or (ea is not None and ea == expr_of(st, B)) or (
        axes_of(st, A) is B) or (q[0] - .5 <= a[0] <= q[2] + .5 and p[3] >= q[1] - .5 and p[1] <= q[3] + .5)


# ---------------------------------------------------------------- quality checks
def evaluate(s) -> dict:
    """Pass/fail checks. Score of a metric = passed / total. loc, lay, sem: localization, layout, semantic."""
    base, end, D, objs = state_at(s, 0, False), state_at(s, 1e6), duration(s), s["semantic"]["objects"]
    samples = [state_at(s, D * i / 24) for i in range(25)]
    tot, ok, issues = dict(loc=0, lay=0, sem=0), dict(loc=0, lay=0, sem=0), []

    def chk(m, good, layer, i, msg):
        tot[m] += 1
        if good: ok[m] += 1
        else: issues.append(dict(metric=m, layer=layer, id=i, msg=msg))
    moving = {e["target"] for e in s["timeline"] if e["action"] in ("tween", "drive")}
    if not objs: chk("sem", False, "semantic", "scene", "the scene has no objects")
    for o in objs:
        i, t, q = o["id"], o["type"], base[o["id"]]; p = q["p"]
        chk("sem", not q["missing"], "geometric", i, "has no geometry")
        if q["missing"]: continue
        b = bbox(base, i)
        chk("loc", b is not None, "geometric", i, "cannot be placed: a coordinate or a reference (axes, curve, anchor, from, to) is missing or wrong")
        if not b: continue
        chk("loc", in_stage(b), "geometric", i, f"leaves the stage: box {', '.join(f'{v:.1f}' for v in b)} must stay inside 0, 0, {W}, {H}")
        if t in POS: chk("loc", all(k not in p or abs(p[k] / STEP - round(p[k] / STEP)) < .01 for k in POS[t]), "geometric", i, f"is not aligned to the {STEP}-cell grid")
        if t in ("curve", "tangent", "area", "riemann") or t == "point" and expr_of(base, q) is not None:
            a, f = axes_of(base, q), fn_of(base, q); good, vis = bool(a and f), False
            if good:
                L, R = (p.get("from_x", a["p"]["xmin"]), p.get("to_x", a["p"]["xmax"])) if t == "curve" else (a["p"]["xmin"], a["p"]["xmax"])
                ys = [y for y in (f(L + (R - L) * n / 40) for n in range(41)) if math.isfinite(y)]
                vis, good = any(a["p"]["ymin"] <= y <= a["p"]["ymax"] for y in ys), len(ys) > 20
            chk("loc", good, "geometric", i, "its function cannot be evaluated on the axes")
            if good: chk("loc", vis, "geometric", i, "its function never enters the visible range of the axes")
        if i in moving: chk("loc", all((lambda k: k and in_stage(k, .3))(bbox(z, i)) for z in samples), "timeline", i, "leaves the stage during the animation")
        chk("sem", any(z[i]["o"] > .5 for z in samples), "timeline", i, "is never visible")
    for e in s["timeline"]:
        chk("sem", e["target"] in base, "timeline", e["target"], f'is animated ("{e["action"]}") but does not exist')
        for k, src in e.get("set", {}).items():
            try: g = math.isfinite(compile_expr(src)(.5))
            except ValueError: g = False
            chk("loc", g, "timeline", e["target"], f"has an invalid motion formula for {k}")
    for r in s["semantic"]["relations"]:
        both = r["from"] in base and r["to"] in base
        chk("sem", both and not base[r["from"]]["missing"] and not base[r["to"]]["missing"] and related(base, r),
            "geometric" if both else "semantic", r["from"], f'relation "{r["from"]} {r["type"]} {r["to"]}" does not hold')
    for n, x in enumerate(objs):
        for y in objs[n + 1:]:
            a, b = end[x["id"]], end[y["id"]]; k = {a["type"], b["type"]}
            if not k <= SOLID | {"text"} or k == {"text", "axes"} or tied(s, a, b): continue
            if not (bbox(base, a["id"]) and bbox(base, b["id"])): continue
            hit = False
            for z in samples:
                if z[a["id"]]["o"] > .3 and z[b["id"]]["o"] > .3:
                    u, v = bbox(z, a["id"]), bbox(z, b["id"])
                    if u and v and overlap(u, v): hit = True; break
            chk("lay", not hit, "geometric", a["id"], f'overlaps "{b["id"]}"')
    sc = lambda m: ok[m] / tot[m] if tot[m] else 1.0
    return dict(loc=sc("loc"), lay=sc("lay"), sem=sc("sem"), ok=ok, tot=tot, issues=issues)


# ---------------------------------------------------------------- parameter tuning
snap = lambda v: math.floor(v / STEP + .5) * STEP


def shift(s, o, dx, dy):
    g, t = s["geometric"].get(o["id"]), o["type"]
    if not g or (not dx and not dy): return False
    mv = lambda k, v: g.__setitem__(k, g.get(k, DEFAULTS[t].get(k, 0)) + v)
    if t == "text" and g.get("anchor"): g["dx"], g["dy"] = g.get("dx", 0) + dx, g.get("dy", -2) + dy
    elif t in ("axes", "rect", "bars", "text"): mv("x", dx); mv("y", dy)
    elif t == "circle": mv("cx", dx); mv("cy", dy)
    elif t == "line": mv("x1", dx); mv("x2", dx); mv("y1", dy); mv("y2", dy)
    elif t == "polygon": g["points"] = [[p[0] + dx, p[1] + dy] for p in g["points"]]
    else: return False
    return True


def tune(s0):
    """Deterministic repair: snap to grid, pull into the stage, move labels off other elements."""
    s, fixes = copy.deepcopy(s0), []
    base = lambda: state_at(s, 0, False)
    objs = s["semantic"]["objects"]
    for o in objs:
        g = s["geometric"].get(o["id"]); ch = False
        for k in POS.get(o["type"], []) if g else []:
            if k in g and abs(snap(g[k]) - g[k]) > 1e-9: g[k] = snap(g[k]); ch = True
        if ch: fixes.append(f"{o['id']}: snapped to grid")
    for o in objs:
        b = bbox(base(), o["id"])
        if not b or in_stage(b): continue
        g, t = s["geometric"][o["id"]], o["type"]
        if b[2] - b[0] > W - 2 or b[3] - b[1] > H - 2:
            k = min((W - 2) / max(b[2] - b[0], 1e-9), (H - 2) / max(b[3] - b[1], 1e-9))
            if t in ("axes", "rect", "bars"):
                for d in "wh": g[d] = math.floor(g.get(d, DEFAULTS[t][d]) * k / STEP) * STEP
            elif t == "text": g["size"] = g.get("size", 1.1) * k
            elif t == "circle": g["r"] = g.get("r", 1) * k
            b = bbox(base(), o["id"])
        ax = lambda lo, hi, mx: math.ceil((.5 - lo) / STEP) * STEP if lo < 0 else math.floor((mx - .5 - hi) / STEP) * STEP if hi > mx else 0
        if shift(s, o, ax(b[0], b[2], W), ax(b[1], b[3], H)): fixes.append(f"{o['id']}: moved inside the stage")
    for o in objs:
        if o["type"] != "text" or o["id"] not in s["geometric"]: continue
        st = base(); me = bbox(st, o["id"])
        if not me: continue
        others = [b for j, q in st.items() if j != o["id"] and (q["type"] == "text" or q["type"] in SOLID - {"axes"}) and not tied(s, st[o["id"]], q) and (b := bbox(st, j))]
        if not any(overlap(me, v) for v in others): continue
        moved = lambda x, y: (me[0] + x, me[1] + y, me[2] + x, me[3] + y)
        spots = ((snap(r / 2 * math.cos(k * math.pi / 8 - math.pi / 2)), snap(r / 2 * math.sin(k * math.pi / 8 - math.pi / 2))) for r in range(1, 21) for k in range(16))
        for x, y in spots:
            if in_stage(moved(x, y)) and not any(overlap(moved(x, y), v, 0) for v in others):
                shift(s, o, x, y); fixes.append(f"{o['id']}: moved off another element"); break
    return s, fixes


def load(path):
    with open(path, encoding="utf-8") as f: return normalize(json.load(f))
