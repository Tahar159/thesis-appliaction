# Pilot runs with a real model

Two runs of the same instruction, before and after three fixes, on 19 December 2026.

Instruction: *Plot f(x) = x^3/6 - x^2/2 + 2 on axes. Slide a tangent line along the curve from x = -1.2 to x = 3.4 and show its slope live.*

Models (Alibaba Cloud DashScope, OpenAI-compatible API, thinking on by default, temperature 0.2): light `qwen3.7-flash`, standard `qwen3.7-plus`, strong `qwen3.7-max`. Method: multi-agent with feedback loop, adaptive allocation.

| | Run 1 | Run 2 |
|---|---|---|
| Model calls | 6 | 5 |
| Feedback rounds | 2 | 1 |
| Seconds | 351 | 368 |
| Prompt + completion tokens | 5,692 + 30,042 | 4,188 + 28,009 |
| Final localization, layout, semantic | 100%, 100%, 95.2% | 100%, 100%, 100% |
| Slope shown at x = 3.4 | 2.38 (correct) | 2.38 (correct) |

## What run 1 showed, and the fixes

1. The parsing agent left out the title. Its prompt now asks for a text element with id `title`.
2. The visual agent made every element white. Its prompt now asks for a separate colour for each main element.
3. The check for `connected` ignored text anchored to an element, so a correct scene was sent back twice. Both engines now count an anchor as a connection. The fault-injection results do not change.

## Still open

- In run 2 the curve passes through the slope label. The layout check compares boxes of text and solid shapes only, not curves.
- Most tokens are the models' reasoning. The geometry agent took 155 to 189 seconds per call.
- Two runs of one instruction are a pilot, not evidence. The benchmark gives the comparison.
