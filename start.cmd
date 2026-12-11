@echo off
setlocal
title Arknights Operator Matrix
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto :no_node
where npm >nul 2>nul
if errorlevel 1 goto :no_node

if not exist "node_modules\.bin\vite.cmd" (
  echo [setup] Installing dependencies...
  call npm install
  if errorlevel 1 goto :install_failed
)

set "OPEN_FLAG=--open"
if /i "%~1"=="--no-open" set "OPEN_FLAG="

echo.
echo [run] Starting dev server...
echo [run] Press Ctrl+C to stop.
echo.
call npm run dev -- --host 127.0.0.1 %OPEN_FLAG%
if errorlevel 1 goto :run_failed
goto :eof

:no_node
echo.
echo [error] Node.js / npm was not found.
echo         Install Node.js 20.19+ from https://nodejs.org/
echo.
pause
exit /b 1

:install_failed
echo.
echo [error] npm install failed. Check your network and try again.
echo.
pause
exit /b 1

:run_failed
echo.
echo [error] Dev server exited with an error.
echo.
pause
exit /b 1
