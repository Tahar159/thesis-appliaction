"""Run the benchmark under every condition, then compare conditions with paired statistics."""
import asyncio, csv, json, random, statistics as S, traceback
from pathlib import Path
from .agents import Pipeline
from .benchmark import check

CONDITIONS = {"single": ("single", "uniform"), "multi": ("multi", "uniform"), "loop": ("loop", "uniform"), "loop_adaptive": ("loop", "adaptive")}
FIELDS = "task domain condition repeat status task_score failed loc lay sem draft_loc draft_lay draft_sem issues calls rounds retries seconds prompt_tokens completion_tokens elements error".split()


async def run_all(clients, tasks, out, conditions=tuple(CONDITIONS), repeats=3, parallel=2, seed=1, log=print):
    """Results are saved after every run, so an interrupted experiment continues where it stopped."""
    out = Path(out); out.mkdir(parents=True, exist_ok=True); path = out / "runs.csv"
    done = set()
    if path.exists():
        with open(path, encoding="utf-8") as h: done = {(r["task"], r["condition"], r["repeat"]) for r in csv.DictReader(h)}
    jobs = [(t, c, r) for r in range(1, repeats + 1) for t in tasks for c in conditions if (t["id"], c, str(r)) not in done]
    random.Random(seed).shuffle(jobs)                  # mixed order, so service speed affects all conditions alike
    gate, lock, n = asyncio.Semaphore(parallel), asyncio.Lock(), 0

    async def one(t, c, r):
        nonlocal n
        row = dict.fromkeys(FIELDS, ""); row.update(task=t["id"], domain=t["domain"], condition=c, repeat=r)
        async with gate:
            pipe = Pipeline(clients, *CONDITIONS[c])
            try:
                res = await pipe.run(t["instruction"]); k, q, f, rec = check(res["sir"], t["expect"]), res["final"], res["first"], res["record"]
                row.update(status="ok", task_score=round(k["score"], 4), failed="; ".join(k["failed"]), issues=len(q["issues"]), elements=len(res["sir"]["semantic"]["objects"]),
                           **{m: round(q[m], 4) for m in ("loc", "lay", "sem")}, **{f"draft_{m}": round(f[m], 4) for m in ("loc", "lay", "sem")},
                           **{m: rec[m] for m in ("calls", "rounds", "retries", "seconds", "prompt_tokens", "completion_tokens")})
                d = out / "scenes"; d.mkdir(exist_ok=True)
                (d / f"{t['id']}_{c}_{r}.json").write_text(json.dumps({**res, "task": t}, ensure_ascii=False, indent=1), encoding="utf-8")
            except Exception as e:                     # a failed run is a result: it is stored and scored 0
                row.update(status="failed", task_score=0, error=f"{type(e).__name__}: {e}"[:300])
                (out / "errors.log").open("a", encoding="utf-8").write(f"{t['id']} {c} {r}\n{traceback.format_exc()}\n")
        async with lock:
            new = not path.exists()
            with open(path, "a", newline="", encoding="utf-8") as h:
                w = csv.DictWriter(h, FIELDS)
                if new: w.writeheader()
                w.writerow(row)
            n += 1; log(f"[{n}/{len(jobs)}] {t['id']} {c} #{r}: {row['status']}, task score {row['task_score']}")
    await asyncio.gather(*(one(*j) for j in jobs))
    return path


def _boot(d, rng, n=10000):
    m = sorted(S.fmean(rng.choices(d, k=len(d))) for _ in range(n))
    return m[int(.025 * n)], m[int(.975 * n)]


def analyse(path, baseline="single"):
    """Per-condition means and paired comparisons. The unit of analysis is the task (repeats are averaged first)."""
    from scipy.stats import wilcoxon
    with open(path, encoding="utf-8") as h: rows = list(csv.DictReader(h))
    if not rows: raise SystemExit("No runs yet.")
    conds = [c for c in CONDITIONS if any(r["condition"] == c for r in rows)]; rng = random.Random(0)
    ok = lambda c: [r for r in rows if r["condition"] == c and r["status"] == "ok"]
    val = lambda R, k: [float(r[k]) for r in R if r[k] != ""]

    def cell(R, k, f="{:.3f}"):
        v = val(R, k); return f"{f.format(S.fmean(v))} ± {f.format(S.stdev(v) if len(v) > 1 else 0)}" if v else "-"
    L = ["# Experiment results", "", f"{len(rows)} runs, {len({r['task'] for r in rows})} tasks. Mean ± standard deviation over runs. Failed runs count as 0 in task correctness and are left out of the other columns.", "",
         "| Condition | Runs | Failed | Task correctness | Localization | Layout | Semantic | Calls | Seconds | Tokens |", "|---|---|---|---|---|---|---|---|---|---|"]
    for c in conds:
        A = [r for r in rows if r["condition"] == c]; R = ok(c); tk = [float(r["prompt_tokens"]) + float(r["completion_tokens"]) for r in R]
        L.append(f"| {c} | {len(A)} | {len(A) - len(R)} | {cell(A, 'task_score')} | {cell(R, 'loc')} | {cell(R, 'lay')} | {cell(R, 'sem')} | {cell(R, 'calls', '{:.1f}')} | {cell(R, 'seconds', '{:.1f}')} | {S.fmean(tk) if tk else 0:.0f} |")
    per = lambda c: {t: S.fmean([float(r["task_score"]) for r in rows if r["condition"] == c and r["task"] == t]) for t in {r["task"] for r in rows if r["condition"] == c}}
    pairs = [p for p in [(baseline, "multi"), (baseline, "loop"), ("multi", "loop"), ("loop", "loop_adaptive")] if set(p) <= set(conds)]
    L += ["", "## Paired comparisons of task correctness", "", "Wilcoxon signed-rank test on task means, Holm-corrected; 95% bootstrap interval of the mean difference.", "", "| Comparison | Tasks | Mean difference | 95% interval | p (Holm) |", "|---|---|---|---|---|"]
    res = []
    for a, b in pairs:
        A, B = per(a), per(b); T = sorted(set(A) & set(B)); d = [B[t] - A[t] for t in T]
        p = 1.0 if not any(d) else float(wilcoxon(d).pvalue); res.append([a, b, len(T), S.fmean(d), *_boot(d, rng), p])
    prev = 0
    for k, r in enumerate(sorted(res, key=lambda r: r[-1])): prev = max(prev, min(1, r[-1] * (len(res) - k))); r.append(prev)
    L += [f"| {b} − {a} | {n} | {m:+.3f} | {lo:+.3f} to {hi:+.3f} | {h:.4f} |" for a, b, n, m, lo, hi, p, h in res]
    L += ["", "## Task correctness by domain", "", "| Domain | " + " | ".join(conds) + " |", "|---" * (len(conds) + 1) + "|"]
    for d in dict.fromkeys(r["domain"] for r in rows): L.append(f"| {d} | " + " | ".join(cell([r for r in rows if r["condition"] == c and r["domain"] == d], "task_score") for c in conds) + " |")
    text = "\n".join(L) + "\n"; Path(path).with_name("results.md").write_text(text, encoding="utf-8")
    return text
