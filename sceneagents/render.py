"""Draw a scene to PNG or MP4 with Cairo."""
import math, subprocess
try:
    import cairo
except ImportError:
    import cairocffi as cairo
from .engine import H, SOLID, W, axes_of, bbox, center, compile_expr, duration, fn_of, live_text, slope, state_at, to_stage

THEME = {"board": ("#15191c", "#f2f0e9", ["#7cc7dd", "#e8615a", "#f0b04f", "#a883c9", "#8fcf7a"]),
         "paper": ("#ffffff", "#1b2226", ["#006a94", "#d1422f", "#d98200", "#7a4fa3", "#2f8a4c"]),
         "blueprint": ("#063f5c", "#f4fbff", ["#9fe0ff", "#ffd166", "#ff8a73", "#c9b6ff", "#a6f0c0"])}
CPK = dict(H="#e9edef", C="#6d757a", N="#3f63e0", O="#e03b2f", S="#e3c229", P="#ee8a1d", F="#58c46a", Cl="#3fb64f", Br="#9b3a22", Na="#8f5fd6")
Z = dict(axes=0, area=1, riemann=1, rect=2, polygon=2, bars=2, curve=3, link=3, line=3, tangent=4, circle=5, point=6, text=7)
rgb = lambda c: [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
FONT = "Noto Sans CJK SC"


def draw(s, t, width=1280):
    """Return a Cairo surface of the scene at time t."""
    k = width / W; surf = cairo.ImageSurface(cairo.FORMAT_RGB24, width, round(H * k)); c = cairo.Context(surf); c.scale(k, k)
    bg, fg, pal = THEME[s["visual"]["theme"]]; c.set_source_rgb(*rgb(bg)); c.paint()
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    st = state_at(s, t); items = [(Z[o["type"]], i, st[o["id"]]) for i, o in enumerate(s["semantic"]["objects"])]
    for _, i, q in sorted(items, key=lambda v: v[:2]):
        if q["o"] > .001 and bbox(st, q["id"]):
            c.save(); _element(c, s, st, q, i, bg, fg, pal); c.restore()
    return surf


def _write(c, s, x, y, size, color, align="center", alpha=1):
    c.select_font_face(FONT); c.set_font_size(size); e = c.text_extents(s); adv = e[4]
    c.set_source_rgba(*rgb(color), alpha); c.move_to(x - {"left": 0, "right": adv}.get(align, adv / 2), y + size * .36); c.show_text(s); c.new_path()


def _width(c, s):
    c.select_font_face(FONT); c.set_font_size(1); return max(.6, c.text_extents(s)[4])


def _seg(c, A, B, style, order):
    d = math.dist(A, B)
    if d < .01: return
    ux, uy = (B[0] - A[0]) / d, (B[1] - A[1]) / d
    if style == "spring":
        c.move_to(*A)
        for j in range(1, 24):
            m, w = d * (.08 + .84 * j / 24), 0 if j in (1, 23) else (.6 if j % 2 else -.6); c.line_to(A[0] + ux * m - uy * w, A[1] + uy * m + ux * w)
        c.line_to(*B); c.stroke(); return
    n = max(1, min(3, round(order or 1)))
    for j in range(n):
        w = (j - (n - 1) / 2) * .4; c.move_to(A[0] - uy * w, A[1] + ux * w); c.line_to(B[0] - uy * w, B[1] + ux * w)
    c.stroke()
    if style == "arrow":
        c.set_dash([]); c.move_to(*B)
        for side in (-1, 1): c.line_to(B[0] - ux * .9 + side * uy * .4, B[1] - uy * .9 - side * ux * .4)
        c.close_path(); c.fill()


def _element(c, s, st, q, i, bg, fg, pal):
    p, t, v, o = q["p"], q["type"], s["visual"]["styles"].get(q["id"], {}), q["o"]
    col = v.get("color") or CPK.get(p.get("element")) or (fg if t in ("text", "axes", "link", "line") else pal[i % 5])
    lw = v.get("width", 2 if t == "axes" else 3) / 20; prog = q["prog"]
    ink = lambda a=1.0, h=col: c.set_source_rgba(*rgb(h), o * a)
    ink(); c.set_line_width(lw * (1 + q["glow"]))
    if v.get("dash"): c.set_dash([.5, .5])
    light = lambda h: sum(a * b for a, b in zip(rgb(h), (.299, .587, .114))) > .59
    a = axes_of(st, q); f = fn_of(st, q) if a else None; A = a["p"] if a else None

    def clip(): c.rectangle(A["x"], A["y"], A["w"], A["h"]); c.clip()

    def plot(L, R):
        on, span = False, A["ymax"] - A["ymin"]
        for n in range(241):
            x = L + (R - L) * n / 240; y = f(x)
            if not math.isfinite(y): on = False; continue
            (c.line_to if on else c.move_to)(*to_stage(A, x, max(A["ymin"] - 9 * span, min(A["ymax"] + 9 * span, y)))); on = True
    disc = lambda x, y, r: (c.new_path(), c.arc(x, y, max(.001, r), 0, 7))
    if t == "axes": _axes(c, p, prog, col, lw, o)
    elif t == "curve" and f: clip(); L, R = p.get("from_x", A["xmin"]), p.get("to_x", A["xmax"]); plot(L, L + (R - L) * prog); c.stroke()
    elif t == "area" and f:
        clip(); B = p["a"] + (p["b"] - p["a"]) * prog; plot(p["a"], B); c.line_to(*to_stage(A, B, 0)); c.line_to(*to_stage(A, p["a"], 0)); c.close_path(); ink(v.get("fill", .35)); c.fill()
    elif t == "riemann" and f:
        clip(); n = max(1, min(200, int(p["n"] + .5))); d = (p["b"] - p["a"]) / n
        for j in range(math.ceil(n * prog)):
            x = p["a"] + j * d
            if not math.isfinite(f(x)): continue
            (X, Y), (X2, Y0) = to_stage(A, x, f(x)), to_stage(A, x + d, 0)
            c.rectangle(X, min(Y, Y0), X2 - X, abs(Y0 - Y)); ink(v.get("fill", .55)); c.fill_preserve(); ink(); c.set_line_width(min(lw * .6, (X2 - X) / 6)); c.stroke()
    elif t == "tangent" and f:
        clip(); x = p["at"]; cx, cy = to_stage(A, x, f(x)); dx, dy = A["w"] / (A["xmax"] - A["xmin"]), -slope(f, x) * A["h"] / (A["ymax"] - A["ymin"])
        z = p["len"] / 2 * prog / (math.hypot(dx, dy) or 1); c.move_to(cx - dx * z, cy - dy * z); c.line_to(cx + dx * z, cy + dy * z); c.stroke()
    elif t == "point": disc(*center(st, q["id"]), p["r"] * prog); c.fill()
    elif t == "bars":
        fr = q.get("frame"); arr = fr[3] if fr else p["values"]; mx = max([*arr, 1e-9]); cw = p["w"] / max(1, len(arr)); lab = 1.4 if cw > 1.1 else 0
        for n, val in enumerate(arr):
            x, h = n, col
            if fr:
                kind, I, J, _, done = fr
                if n in done: h = pal[4]
                if n in (I, J): h = pal[1] if kind == "swap" else pal[2]
                if kind == "swap" and n == I: x = n + (J - I) * q["fk"]
                if kind == "swap" and n == J: x = n + (I - J) * q["fk"]
            ht = (p["h"] - lab) * val / mx * prog; c.rectangle(p["x"] + x * cw + cw * .1, p["y"] + p["h"] - lab - ht, cw * .8, ht); ink(1, h); c.fill_preserve(); c.set_line_width(.12); ink(1, bg); c.stroke()
            if lab: _write(c, f"{val:g}", p["x"] + (x + .5) * cw, p["y"] + p["h"] - .5, min(.95, cw * .5), fg, alpha=o)
    elif t == "circle":
        disc(p["cx"], p["cy"], p["r"] * prog); fill = v.get("fill", 1); ink(fill); c.fill_preserve(); ink(); c.stroke() if fill < 1 or q["glow"] else c.new_path()
        if L := p.get("element") or p.get("text"): _write(c, L, p["cx"], p["cy"], min(p["r"] * 1.05, 1.8 * p["r"] / _width(c, L)), ("#14191c" if light(col) else "#ffffff") if fill > .5 else fg, alpha=o)
    elif t == "rect":
        c.rectangle(p["x"], p["y"], p["w"] * prog, p["h"]); fill = v.get("fill", .2); ink(fill); c.fill_preserve(); ink(); c.stroke()
        if L := p.get("text"): _write(c, L, p["x"] + p["w"] / 2, p["y"] + p["h"] / 2, min(p["h"] * .5, 1.2, (p["w"] - .6) / _width(c, L)), ("#14191c" if light(col) else "#ffffff") if fill > .5 else fg, alpha=o)
    elif t == "polygon":
        for z in p["points"]: c.line_to(z[0] + p.get("dx", 0), z[1] + p.get("dy", 0))
        c.close_path(); ink(v.get("fill", .2) * prog); c.fill_preserve(); ink(prog); c.stroke()
    elif t in ("line", "link"):
        if t == "line": P0, P1 = (p["x1"], p["y1"]), (p["x2"], p["y2"])
        else:
            P0, P1 = center(st, p["from"]), center(st, p["to"])
            if p.get("style") == "arrow":
                d = math.dist(P0, P1) or 1; u = ((P1[0] - P0[0]) / d, (P1[1] - P0[1]) / d); g = [st[p[e]]["p"].get("r", 0) + .2 for e in ("from", "to")]
                P0, P1 = (P0[0] + u[0] * g[0], P0[1] + u[1] * g[0]), (P1[0] - u[0] * g[1], P1[1] - u[1] * g[1])
        _seg(c, P0, (P0[0] + (P1[0] - P0[0]) * prog, P0[1] + (P1[1] - P0[1]) * prog), p.get("style"), p.get("order"))
    elif t == "text":
        L = live_text(st, p.get("text", q["label"])); _write(c, L[:math.ceil(len(L) * prog)], *center(st, q["id"]), p["size"], col, p.get("align"), o)


def _axes(c, p, prog, col, lw, o):
    ox, oy = to_stage(p, max(p["xmin"], min(0, p["xmax"])), max(p["ymin"], min(0, p["ymax"])))
    c.move_to(p["x"], oy); c.line_to(p["x"] + p["w"] * prog, oy); c.move_to(ox, p["y"] + p["h"]); c.line_to(ox, p["y"] + p["h"] - p["h"] * prog); c.stroke()
    if prog < 1: return
    for x, y, u, w in ((p["x"] + p["w"], oy, 1, 0), (ox, p["y"], 0, -1)):
        c.move_to(x, y); c.line_to(x - .7 * u - .3 * w, y - .7 * w - .3 * u); c.line_to(x - .7 * u + .3 * w, y - .7 * w + .3 * u); c.close_path(); c.fill()

    def ticks(lo, hi):
        r = (hi - lo) / 6; e = 10 ** math.floor(math.log10(r)); m = r / e; d = (1 if m < 1.5 else 2 if m < 3.5 else 5 if m < 7.5 else 10) * e
        return [n * d for n in range(math.ceil(lo / d), math.floor((hi - d * .3) / d) + 1) if n]
    for v in ticks(p["xmin"], p["xmax"]): x = to_stage(p, v, 0)[0]; c.set_source_rgba(*rgb(col), o); c.move_to(x, oy - .2); c.line_to(x, oy + .2); c.stroke(); _write(c, f"{v:g}", x, oy + .95, .8, col, alpha=o)
    for v in ticks(p["ymin"], p["ymax"]): y = to_stage(p, 0, v)[1]; c.set_source_rgba(*rgb(col), o); c.move_to(ox - .2, y); c.line_to(ox + .2, y); c.stroke(); _write(c, f"{v:g}", ox - .5, y, .8, col, "right", o)


def save_png(s, path, t=None, width=1920):
    draw(s, duration(s) - 1 if t is None else t, width).write_to_png(str(path))


def save_mp4(s, path, fps=30, width=1280):
    try:
        import imageio_ffmpeg; exe = imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError: exe = "ffmpeg"
    h = round(width * H / W); p = subprocess.Popen([exe, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{width}x{h}", "-r", str(fps), "-i", "-", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-movflags", "+faststart", str(path)], stdin=subprocess.PIPE)
    for n in range(int(duration(s) * fps)):
        f = draw(s, n / fps, width); f.flush(); p.stdin.write(bytes(f.get_data()))
    p.stdin.close()
    if p.wait(): raise RuntimeError("video encoding failed")
