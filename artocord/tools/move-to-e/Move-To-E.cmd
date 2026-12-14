@echo off
setlocal
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0Move-Artocord-To-E.ps1"
echo.
pause
