@echo off
rem Double-click to start Scene agents on Windows. The first start installs everything (a few minutes).
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% --version >nul 2>nul || (
  echo Python is not installed. Install Python 3.10 or newer from https://www.python.org/downloads/
  echo During setup, tick "Add python.exe to PATH". Then double-click this file again.
  pause & exit /b 1
)
rem Packages go in a short folder under your user profile: Windows refuses very long paths inside deep project folders.
set "VENV=%USERPROFILE%\.venvs\sceneagents"
if not exist "%VENV%\Scripts\python.exe" (
  echo First start: installing. This takes a few minutes...
  %PY% -m venv "%VENV%" || (pause & exit /b 1)
  "%VENV%\Scripts\python" -m pip install --upgrade pip >nul
  "%VENV%\Scripts\python" -m pip install -r requirements.txt || (echo Installation failed. Send the message above to your helper. & pause & exit /b 1)
)
if exist config.json if "%SCENE_API_KEY%"=="" (
  echo Paste your model API key and press Enter. It is used only for this session and never saved.
  echo Leave it empty to open the app without the agents.
  set /p SCENE_API_KEY=API key: 
  cls
)
echo Starting Scene agents. Your browser will open. Close this window to stop the app.
"%VENV%\Scripts\python" -m sceneagents app
pause
