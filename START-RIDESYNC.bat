@echo off
title RideSync - Live Group Navigation (Built By SHYAM)
cd /d "%~dp0"
echo.
echo ============================================
echo   RideSync - Built By SHYAM / Built to RIDE
echo ============================================
echo.
if not exist "node_modules" (
  echo Installing dependencies for first-time run...
  call npm install
)
if not exist "dist\index.html" (
  echo Building production app...
  call npm run build
)
echo Starting RideSync server on http://localhost:3001 ...
start "" http://localhost:3001
node server/index.js
pause
