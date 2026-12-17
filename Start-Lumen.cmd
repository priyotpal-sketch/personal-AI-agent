@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 LTS from https://nodejs.org/ and open Start-Lumen again.
  pause
  exit /b 1
)
set "NODE_USE_ENV_PROXY=1"
node server.mjs --open
if errorlevel 1 pause
