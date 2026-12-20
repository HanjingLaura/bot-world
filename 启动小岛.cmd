@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1 || (
  echo Node.js 22 or newer is required.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  if not exist "node_modules\.bin\vite.cmd" (
    call npm.cmd ci
    if errorlevel 1 goto failed
  )
  call npm.cmd run build
  if errorlevel 1 goto failed
)
node server\open.mjs
if errorlevel 1 goto failed
exit /b 0
:failed
echo Unable to launch Bot World. See the message above.
pause
exit /b 1
