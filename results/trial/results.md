# Experiment results

12 runs, 3 tasks. Mean ± standard deviation over runs. Failed runs count as 0 in task correctness and are left out of the other columns.

| Condition | Runs | Failed | Task correctness | Localization | Layout | Semantic | Calls | Seconds | Tokens |
|---|---|---|---|---|---|---|---|---|---|
| single | 3 | 0 | 0.667 ± 0.577 | 1.000 ± 0.000 | 1.000 ± 0.000 | 0.611 ± 0.536 | 1.0 ± 0.0 | 61.5 ± 4.5 | 5106 |
| multi | 3 | 0 | 0.778 ± 0.385 | 1.000 ± 0.000 | 1.000 ± 0.000 | 0.988 ± 0.021 | 4.0 ± 0.0 | 164.4 ± 42.0 | 16304 |
| loop | 3 | 0 | 0.778 ± 0.385 | 1.000 ± 0.000 | 0.667 ± 0.577 | 1.000 ± 0.000 | 4.7 ± 1.2 | 196.2 ± 128.2 | 17414 |
| loop_adaptive | 3 | 0 | 0.778 ± 0.385 | 1.000 ± 0.000 | 1.000 ± 0.000 | 0.985 ± 0.026 | 4.7 ± 1.2 | 371.2 ± 332.1 | 24909 |

## Paired comparisons of task correctness

Wilcoxon signed-rank test on task means, Holm-corrected; 95% bootstrap interval of the mean difference.

| Comparison | Tasks | Mean difference | 95% interval | p (Holm) |
|---|---|---|---|---|
| multi − single | 3 | +0.111 | -0.667 to +1.000 | 1.0000 |
| loop − single | 3 | +0.111 | -0.667 to +1.000 | 1.0000 |
| loop − multi | 3 | +0.000 | +0.000 to +0.000 | 1.0000 |
| loop_adaptive − loop | 3 | +0.000 | +0.000 to +0.000 | 1.0000 |

## Task correctness by domain

| Domain | single | multi | loop | loop_adaptive |
|---|---|---|---|---|
| chemistry | 0.000 ± 0.000 | 1.000 ± 0.000 | 1.000 ± 0.000 | 1.000 ± 0.000 |
| algorithms | 1.000 ± 0.000 | 0.333 ± 0.000 | 0.333 ± 0.000 | 0.333 ± 0.000 |
| functions | 1.000 ± 0.000 | 1.000 ± 0.000 | 1.000 ± 0.000 | 1.000 ± 0.000 |
