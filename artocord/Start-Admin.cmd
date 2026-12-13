@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 26 from https://nodejs.org/ then run this file again.
    pause
    exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 26) { console.error('Node.js 26 or newer is required. Update from https://nodejs.org/'); process.exit(1); }"
if errorlevel 1 (
    pause
    exit /b 1
)
node server/launcher.mjs
if errorlevel 1 pause
