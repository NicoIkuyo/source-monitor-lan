@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 18+ first.
  echo         https://nodejs.org/
  pause
  exit /b 1
)

set "PORT=8080"
if not "%~1"=="" set "PORT=%~1"

echo.
echo Starting source monitor LAN server on port %PORT% ...
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:%PORT%/"

set "PORT=%PORT%"
node server.js
echo.
echo Server stopped.
pause
