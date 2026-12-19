#!/usr/bin/env bash
# Start Scene agents on macOS or Linux. The first start installs everything (a few minutes).
cd "$(dirname "$0")" || exit 1
PY=$(command -v python3 || command -v python)
if [ -z "$PY" ] || ! "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  echo "Python 3.10 or newer is needed: https://www.python.org/downloads/"; exit 1
fi
if [ ! -x .venv/bin/python ]; then
  echo "First start: installing. This takes a few minutes..."
  "$PY" -m venv .venv && .venv/bin/python -m pip install --upgrade pip >/dev/null && .venv/bin/python -m pip install -r requirements.txt || { echo "Installation failed. Send the message above to your helper."; exit 1; }
fi
if [ -f config.json ] && [ -z "$SCENE_API_KEY" ]; then
  echo "Paste your model API key and press Enter (hidden, used only for this session, never saved)."
  echo "Leave it empty to open the app without the agents."
  read -rs -p "API key: " SCENE_API_KEY; echo; export SCENE_API_KEY
fi
echo "Starting Scene agents. Your browser will open. Press Ctrl+C to stop."
exec .venv/bin/python -m sceneagents app
