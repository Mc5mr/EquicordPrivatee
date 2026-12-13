@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "ARTOCORD_NODE=%~dp0runtime\node.exe"
if not exist "%ARTOCORD_NODE%" set "ARTOCORD_NODE=node"
"%ARTOCORD_NODE%" server/share.mjs
if errorlevel 1 pause
