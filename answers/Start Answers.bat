@echo off
title Answers
rem Double-click me to start Answers and get a link to send your friends.
cd /d "%~dp0"
if not exist "%~dp0start-answers.ps1" (
  echo.
  echo   ANSWERS IS STILL INSIDE THE ZIP FILE.
  echo.
  echo   1. Close this window.
  echo   2. Right-click Answers-game.zip and choose "Extract All...", then click Extract.
  echo   3. Open the new folder, then "Answers game", and double-click "Start Answers" in there.
  echo.
  pause
  exit /b
)
echo.
echo   Starting Answers, one moment...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-answers.ps1"
echo.
echo   If something went wrong, take a photo of this window and send it to Claude.
pause
