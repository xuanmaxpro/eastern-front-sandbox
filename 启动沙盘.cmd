@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\node.exe" set "PATH=%CD%\.venv\Scripts;%PATH%"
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
node -e "fetch('http://127.0.0.1:4173/', {signal:AbortSignal.timeout(2000)}).then(r=>r.arrayBuffer()).then(b=>process.exit(Buffer.from(b).equals(require('fs').readFileSync('dist/index.html'))?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4173/"
  exit /b 0
)
node node_modules\vite\bin\vite.js preview --host 127.0.0.1 --port 4173 --strictPort --open
if errorlevel 1 pause
