@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo   TokenWise - LLM Cost Optimizer
echo ==================================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found in PATH. Please install Node.js LTS first.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo Starting TokenWise development server at http://localhost:3000 ...
echo Press Ctrl+C in this window to stop the server.
echo.

start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 4; Start-Process 'http://localhost:3000'"
call npm run dev

if errorlevel 1 (
  echo.
  echo [ERROR] Server exited with an error.
  pause
)
