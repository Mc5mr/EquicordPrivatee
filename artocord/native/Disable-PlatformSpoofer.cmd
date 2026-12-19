@echo off
setlocal
echo Close the affected KyveCord app first, including its tray icon.
echo This disables PlatformSpoofer on the next launch for all accounts in the selected slot.
choice /c MSQ /m "M Main, S Second, Q Quit"
if errorlevel 3 exit /b 1
if errorlevel 2 (set "slot=artocord-second-desktop") else (set "slot=artocord-desktop")
if not defined APPDATA exit /b 1
set "target=%APPDATA%\%slot%\settings"
if not exist "%target%\settings.json" goto fail
echo reset>"%target%\disable-platform.once"
if not exist "%target%\disable-platform.once" goto fail
echo Prepared. Start KyveCord again.
pause
exit /b 0
:fail
echo Profile missing or unavailable. Check the selected slot.
pause
exit /b 1
