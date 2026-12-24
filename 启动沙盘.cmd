@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  echo Missing dependencies. Run npm ci in this folder.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  call npm run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node node_modules\vite\bin\vite.js preview --host 127.0.0.1 --open
if errorlevel 1 pause
