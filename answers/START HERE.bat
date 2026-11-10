@echo off
title Answers
rem ==================================================================
rem  Double-click this file to start Answers and get a link for friends.
rem  (Everything below is the launcher. You don't need to read it.)
rem ==================================================================
set "ANSWERS_BAT=%~f0"
set "ANSWERS_DIR=%~dp0"
if exist "%~dp0game\server.js" set "ANSWERS_DIR=%~dp0game\"
if not exist "%ANSWERS_DIR%server.js" (
  echo.
  echo   ANSWERS IS STILL INSIDE THE ZIP FILE.
  echo.
  echo   1. Close this window.
  echo   2. Right-click Answers-game.zip and choose "Extract All...", then click Extract.
  echo   3. Open the new folder, then "Answers game", and double-click "START HERE" in there.
  echo.
  pause
  exit /b
)
if "%ANSWERS_DIR:~-1%"=="\" set "ANSWERS_DIR=%ANSWERS_DIR:~0,-1%"
echo.
echo   Starting Answers, one moment...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -Raw -LiteralPath $env:ANSWERS_BAT; $i = $s.IndexOf('#' + 'POWERSHELL'); Invoke-Expression $s.Substring($i)"
echo.
echo   If something went wrong, take a photo of this window and send it to Claude.
pause
exit /b

#POWERSHELL
# Start Answers on this PC and get a link to send your friends.

$ErrorActionPreference = 'Stop'
$root = $env:ANSWERS_DIR
Set-Location -Path $root
$Host.UI.RawUI.WindowTitle = 'Answers'

function Say($text, $color = 'White') { Write-Host $text -ForegroundColor $color }
function Quit($text) { Say $text 'Red'; Read-Host 'Press Enter to close'; exit 1 }
# Any unexpected error: say what happened and keep the window open
trap { Say ''; Say "Something went wrong: $_" 'Red'; Say 'Take a photo of this window and send it to Claude.' 'Yellow'; Read-Host 'Press Enter to close'; exit 1 }

Say ''
Say '  ANSWERS' 'Yellow'
Say '  Getting everything ready. The first time takes a minute or two.' 'Gray'
Say ''

# 1. Node.js runs the game. Install it once if it isn't here.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Say 'Step 1 of 3: installing Node.js (one time only)...' 'Cyan'
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --silent --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Start-Process 'https://nodejs.org/en/download'
    Quit "Couldn't install Node.js by itself. A web page just opened: download the Windows installer, run it (click Next until it finishes), then double-click 'Start Answers' again."
  }
} else { Say 'Step 1 of 3: Node.js is ready.' 'Green' }

# 2. cloudflared makes the public link. Download it once into this folder.
$cf = Join-Path $root 'cloudflared.exe'
if (-not (Test-Path $cf)) {
  Say 'Step 2 of 3: downloading the link maker (one time only)...' 'Cyan'
  $arch = if ([Environment]::Is64BitOperatingSystem) { 'amd64' } else { '386' }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-$arch.exe" -OutFile $cf -UseBasicParsing
  } catch { Quit "Couldn't download the link maker. Check your internet connection and try again." }
} else { Say 'Step 2 of 3: link maker is ready.' 'Green' }

# 3. Start the game, then the link.
Say 'Step 3 of 3: starting the game and making your link...' 'Cyan'
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$server = Start-Process node -ArgumentList 'server.js' -WorkingDirectory $root -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2
if ($server.HasExited) { Quit 'The game could not start. Is another copy already running? Close other Answers windows and try again.' }

$log = Join-Path $env:TEMP 'answers-link.log'
Remove-Item $log -ErrorAction SilentlyContinue
$tunnel = Start-Process $cf -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:3000' -PassThru -WindowStyle Hidden -RedirectStandardError $log

$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $log) {
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
}
if (-not $url) {
  Stop-Process $server -Force -ErrorAction SilentlyContinue
  Stop-Process $tunnel -Force -ErrorAction SilentlyContinue
  Quit "Couldn't make a link (the link service may be busy). Wait a minute and double-click 'Start Answers' again."
}

Start-Sleep -Seconds 3   # give the link a moment to go live
try { Set-Clipboard $url } catch {}
Start-Process $url

Say ''
Say '  ======================================================' 'Yellow'
Say '   YOUR LINK (already copied, just paste it to friends):' 'Yellow'
Say ''
Say "   $url" 'Green'
Say ''
Say '  ======================================================' 'Yellow'
Say ''
Say '  1. The game just opened in your browser. Type your name and click Play.' 'White'
Say '  2. Send the link above to your friends (it is already copied, press Ctrl+V in a text or Discord).' 'White'
Say '  3. They open it, type their name and the 4-letter room code shown on your screen.' 'White'
Say ''
Say '  Keep THIS window open while you play. Closing it ends the game.' 'Red'
Say '  You get a new link each time you start it.' 'Gray'
Say ''
Read-Host 'When you are done playing, press Enter here to stop'
Stop-Process $tunnel -Force -ErrorAction SilentlyContinue
Stop-Process $server -Force -ErrorAction SilentlyContinue
