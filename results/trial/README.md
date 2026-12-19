# Trial experiment: 12 runs with a real model

Run on 19 December 2026 with `python -m sceneagents experiment --tasks f1,s1,c1 --repeats 1`.
Models: Alibaba Cloud DashScope, light `qwen3.7-flash`, standard `qwen3.7-plus`, strong `qwen3.7-max`, thinking on by default, temperature 0.2.
Tables: `results.md`. Raw rows: `runs.csv`. Every scene with every agent reply: `scenes/`.

Totals: 12 runs, none failed, 43 model calls, 191,197 tokens, 2,380 seconds of model time (two runs in parallel).
Check the cost of these tokens in the Alibaba Cloud billing centre before planning the full 360 runs.

## Task correctness (answer keys)

| Task | single | multi | loop | loop_adaptive |
|---|---|---|---|---|
| f1 tangent line | 1 | 1 | 1 | 1 |
| s1 bubble sort | 1 | 0.33 | 0.33 | 0.33 |
| c1 water molecule | 0 | 1 | 1 | 1 |

Three tasks and one repeat are far too few for conclusions: every paired test gives p = 1. This trial checks that the experiment runs and shows what to look at.

## What it showed

1. **Sorting.** In all three multi-agent runs the parsing agent drew the numbers as six separate rectangles instead of one `bars` element, so the engine's sorting could not run. The single agent used `bars` and passed. The parsing prompt lists `bars` but does not say that numbers to sort must be one `bars` element. Changing this prompt now would be tuning on the test tasks: if you change it, say so in the thesis and keep the trial results as the "before".
2. **Chemistry.** The single agent left out the title and got the atom and bond counts wrong; all multi-agent runs were correct.
3. **A flaw in the feedback loop, now fixed.** In `f1 loop` the repair removed one problem and created a different one. The loop compared only the number of problems, so it accepted the swap and the layout score fell from 1 to 0. A change is now kept only if it creates no new problem (`no_new_problems` in `agents.py`, with a test). This trial ran before the fix.
4. **Coarse scores.** A scene with only one layout check scores either 0 or 1. Report the number of checks next to the scores, or weight by checks.
5. **Cost and time.** The multi-agent methods used 3 to 5 times the tokens and time of the single agent; most tokens are the models' reasoning.
