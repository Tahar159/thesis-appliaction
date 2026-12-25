# Scene agents

Research prototype for the master's thesis *Digital scene construction by multi-agent collaboration* (Electronic Information, Jianghan University).

It turns a written instruction, and optionally a reference image, into an animated 2D scientific scene. Several Microsoft AutoGen agents cooperate through one shared data structure, the **Scene Integrated Representation (SIR)**: a semantic layer, a geometric layer, a visual layer and a timeline. Automatic quality checks send errors back to the agent that made them.

![Pipeline: instruction, parsing agent, geometry and visual agents in parallel, animation agent, tuning and checks, with feedback to the geometry and animation agents](docs/pipeline.svg)

## What it does

| Part of the proposal | In this application |
|---|---|
| Scene Integrated Representation | `sceneagents/engine.py`: 13 element types, 9 relation types, 7 timeline events, on a 48 × 27 stage |
| Agents and coordinator | `sceneagents/agents.py`: parsing, geometry, visual, animation and visual-encoder agents, one AutoGen `AssistantAgent` each |
| Feedback loop | Rule-based tuning first, then up to 2 rounds of problems sent back to the responsible agent |
| Adaptive resource allocation | Model tier (light, standard, strong) chosen by task load `L = n + 2m + 2v` |
| Text and image input | Instruction plus an optional reference image |
| Dynamic modification | In the browser: drag elements, edit their numbers or layers, or type a change |
| Evaluation | Localization, layout and semantic scores; 30 benchmark tasks with hidden answer keys; experiment runner with statistics; fault-injection study |

## Quick start

1. Install Python 3.10 or newer from https://www.python.org/downloads/. On Windows, tick "Add python.exe to PATH" during setup.
2. Download this repository: green **Code** button, then **Download ZIP**, then unzip it.
3. Double-click **`start-windows.bat`** (Windows) or run **`./start-mac-linux.sh`** (macOS, Linux). The first start installs everything, which takes a few minutes. Then the app opens in your browser.

If `config.json` exists, the start file asks for your API key. It uses the key only for that session and never saves it.

The online version (GitHub Pages, published from `main`) has the whole course, and plays, edits and saves scenes, in any browser with nothing to install. To build new scenes with the AI agents, run the app on your computer.

## Install by hand

Python 3.10 or newer.

```
python -m venv .venv
.venv\Scripts\activate            (Windows)
source .venv/bin/activate         (macOS, Linux)
pip install -r requirements.txt
python -m pytest -q               (should say: 39 passed)
```

On macOS or Linux, Cairo itself must be installed for pictures and video (`brew install cairo` or `sudo apt install libcairo2`). Labels use the font Noto Sans CJK SC if it is installed.

## Open the app

```
python -m sceneagents app
```

The app opens in your browser at http://127.0.0.1:8765. It runs only on your own computer. Without a model you can use the whole course. In the scene builder you can open the four examples, play them, drag elements, edit layers, and save pictures, video and scene data. To build new scenes, connect a model first.

## The pages

| Page | What it does | Needs a model |
|---|---|---|
| Learn | A course of 14 lessons, from the derivative to attention, drawn as a map that shows what builds on what. Every lesson has a live picture, tasks that check themselves, questions with a reason for every answer, and a proof you open line by line. A lesson can also be played like a video, with an optional voice from the browser | No |
| Practice | 43 kinds of exercises with new numbers every time and worked solutions, a mixed test of 10 questions, and a list of mistakes to try again | No |
| Solve a problem | A problem as text or photo becomes a picture you can move and a solution step by step. Also: a teacher video that draws in the picture and writes on a blackboard while it speaks, saving the video as a file (without voice), folding of flat shapes, a writing board for algebra, zoom, knowledge cards, self-test, marking of handwriting (up to 3 photos), questions, presentation, similar problems, problem book with chapters, list of mistakes, test paper, knowledge map, data editor | Not for the 14 examples; yes for your own problems |
| Maths lab | Ten interactive topics: calculus, gradients, solid geometry, linear maps, Fourier series, dynamical systems, probability, optimisation, neural networks, cross-attention. Live formulas and 30 self-checking challenges. The neural network has its own page (`neural.html`), with a layout inspired by [TensorFlow Playground](https://playground.tensorflow.org), written from scratch. A calculus picture can be opened in the scene builder as a SIR | No |
| Agent network | Replays the 12 recorded trial runs: which agent worked when, its reply, tokens, the shared SIR and the feedback loop, next to the four-method comparison | No |
| Scene builder | Build, play and edit scenes | Only for Build and Change |

All pages are in English and Chinese. The button at the top right of the menu changes the language, and so does `?lang=zh` or `?lang=en` in the address.
Progress is kept in the browser of the person who learns. Nothing is sent anywhere, except what you send to an AI service yourself on the page Solve a problem.

### Solve a problem: AI and checks

- On the public page every visitor uses their own API key. The key is stored only in that browser and is sent only to the service the visitor chooses: ModelScope, Alibaba Cloud (Qwen), DeepSeek or another OpenAI-compatible address that allows calls from web pages. On your own computer the page can use the model of `config.json` instead.
- The model describes the drawing as data. The page computes the drawing, measures it, and compares it with the given facts and the answer. Differences go back to the model, at most twice. This is the feedback loop of the thesis applied to a problem.
- A simple calculation such as 6 + 5 is done again by the page itself.
- An equation is checked by putting the answer into it, and the page looks for forgotten solutions. Calculations with plain numbers in the steps are done again.
- The second check can be switched off. Another request reads every step, a judge removes false alarms, and the author corrects what is left, once. It costs 1 to 3 more requests for each problem. It is AI too and can miss a mistake.
- The teacher video is made from the solution without AI. For your own problems the AI can write a richer script with one more request. Lengths and angles that do not agree with the picture are not written.
- Photos can be read by another service than the one that solves, for example when that model cannot see pictures.
- **Answer checked** means that the calculated answer agrees with the measured drawing. It does not prove every sentence of the explanation. If the model misreads the problem, drawing and answer can agree and still be wrong.
- The feature list follows a colleague's site, [MathMate](https://yomoodxycmlmath-ai.com/). Code, design and examples here are separate.

The idea of a small network that can be watched while it learns comes from [TensorFlow Playground](https://playground.tensorflow.org). The code here is separate and adds the equations of each neuron and a numerical check of backpropagation.
After a new experiment, run `python -m sceneagents.web_runs [folder]` to put its runs on the Agent network page.
The cross-attention topic is a teaching model with hand-set features. It is not the trained fusion module of the proposal.

## Connect a model

Any service with an OpenAI-compatible API works, for example DeepSeek or Qwen (DashScope).

1. Copy `config.example.json` to `config.json`. Fill in the service address and three model names: light, standard and strong.
2. Put your key in the environment variable `SCENE_API_KEY`. Never write the key in a file, commit it, or send it to anyone. `config.json` is in `.gitignore`.
   - Windows PowerShell: `$env:SCENE_API_KEY="..."`
   - macOS, Linux: `export SCENE_API_KEY=...`
3. For reference images, use a model that reads images and set `"vision": true`.
4. Restart `python -m sceneagents app`. The page shows which models it uses.

## Command line

```
python -m sceneagents build "Show a pendulum swinging about a fixed pivot"
python -m sceneagents build "Rebuild this diagram" --image diagram.png
python -m sceneagents examples        (draws the four examples; no model needed)
python -m sceneagents render scene.json
python -m sceneagents evaluate scene.json
```

`output/` then holds `scene.json` (the SIR), `scene.png`, `scene.mp4` and `record.json` (every agent reply, time and token count).

## Run the thesis experiment

```
python -m sceneagents experiment --tasks f1,s1,c1 --repeats 1     (small trial first: 12 runs)
python -m sceneagents experiment                                  (30 tasks x 4 conditions x 3 repeats = 360 runs)
python -m sceneagents analyse                                     (writes results/results.md)
python -m sceneagents faults                                      (fault-injection study; no model needed)
```

The full experiment costs money, so check the cost of the trial first. It can be stopped and continued: finished runs are kept in `results/runs.csv`. Failed runs are stored and count as 0. To repeat them, delete their rows.

| Condition | What it is |
|---|---|
| single | One agent writes the whole scene (baseline) |
| multi | Parsing, geometry, style and animation agents, no feedback |
| loop | As multi, plus parameter tuning and up to 2 feedback rounds |
| loop_adaptive | As loop, with the model tier chosen by task load |

The first three use the same standard model, so differences come from the method and not from the model.

## Files

| File | Content |
|---|---|
| `sceneagents/engine.py` | SIR, formula parser, geometry, quality checks, parameter tuning |
| `sceneagents/agents.py` | AutoGen agents, adaptive allocation, feedback loop, edit agent |
| `sceneagents/prompts.py` | All prompts |
| `sceneagents/server.py` | Local server for the browser app |
| `sceneagents/web/` | Browser app. `builder.html`: scenes. `lessons.js`, `practice.js`: course texts and exercises. `lab.js`, `labs2.js`, `labs3.js`: interactive topics. `film.js`: lessons as a video. `solve.js`, `solve-ai.js`, `solve-geo.js`, `solve-text.js`, `solve-examples.js`, `solve-film.js` (teacher video), `solve-topics.js` (knowledge cards): the page Solve a problem. `i18n.js`, `zh.js`, `zh-lessons.js`: Chinese. `tex.js`: formulas. `network.js`: agent runs |
| `sceneagents/benchmark.py`, `benchmark/tasks.json` | 30 tasks and their answer keys |
| `sceneagents/experiment.py` | Experiment runner and statistics |
| `sceneagents/faults.py`, `results/faults.csv` | Fault-injection study and its measured results |
| `sceneagents/render.py` | PNG and MP4 output |

## Status and limits

- All automated tests pass with scripted model replies. The app was also tested in a browser against a stand-in model server. It has also run with real Qwen models: 2 pilot runs and a 12-run trial, stored in `results/`. **The full 360-run experiment has not been done yet.**
- Images are read by a multimodal model and passed on as text. There is no trained ViT cross-attention fusion module (proposal, slide 19).
- AutoGen has been in maintenance mode since October 2025. Only `agents.py` depends on it.
- The course has not been tested with students, so nothing is claimed about how well people learn from it.
- The Chinese text was written with AI help and has not been checked by a mathematics teacher.
- The quality scores measure whether a scene agrees with itself. Task correctness against the answer keys is the stronger measure.
- Text width is estimated, so scores are the same on every computer.

## Use of AI

The prototype code, lessons, exercises, tests and benchmark tasks were written with the help of Claude (Anthropic). Declare this in the thesis, following the national guideline of May 2026 and the university's rules.
