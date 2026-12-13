@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "ARTOCORD_NODE=%~dp0runtime\node.exe"
if not exist "%ARTOCORD_NODE%" (
    where node >nul 2>nul
    if errorlevel 1 (
        echo Extract the complete license-service ZIP, including its runtime folder.
        echo Or install Node.js 26 from https://nodejs.org/ then run this file again.
        pause
        exit /b 1
    )
    set "ARTOCORD_NODE=node"
)
"%ARTOCORD_NODE%" -e "if (Number(process.versions.node.split('.')[0]) < 26) { console.error('Node.js 26 or newer is required.'); process.exit(1); }"
if errorlevel 1 (
    pause
    exit /b 1
)
"%ARTOCORD_NODE%" server/launcher.mjs
if errorlevel 1 pause
