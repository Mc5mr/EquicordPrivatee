@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
:chooseStage
set "stage=KyveCord-check-%RANDOM%-%RANDOM%"
if exist "%stage%" goto chooseStage
mkdir "%stage%" || goto writeError
call :assemble artocord-Setup-173.0.0 5baf4a546383252b153e1ed9c0abed7faeb9836e5a750b760ec5b6803f5a86f1
if errorlevel 1 goto failed
call :assemble artocord-Second-Setup-173.0.0 cd366c2586112e04408611e9185bfb00be5d3020f5c5fe4ad6f1feb0e5cfbdef
if errorlevel 1 goto failed
set "out=KyveCord-173-Ready"
if exist "%out%" set "out=KyveCord-173-Ready-%RANDOM%"
ren "%stage%\artocord-Setup-173.0.0.bin" "artocord-Setup-173.0.0.exe" || goto writeError
ren "%stage%\artocord-Second-Setup-173.0.0.bin" "artocord-Second-Setup-173.0.0.exe" || goto writeError
ren "%stage%" "%out%" || goto writeError
echo Verified both installers. Open the folder: %out%
popd
if /i not "%~1"=="--quiet" pause
exit /b 0

:assemble
echo Checking %~1
for %%i in (0 1 2 3 4) do if not exist "%~1.part%%i" (
 echo Missing %~1.part%%i - put Prepare-173.cmd next to all ten parts.
 exit /b 1
)
copy /b "%~1.part0"+"%~1.part1"+"%~1.part2"+"%~1.part3"+"%~1.part4" "%stage%\%~1.bin" >nul
if errorlevel 1 (
 echo Copy failed. Check free space and folder permissions.
 exit /b 1
)
"%SystemRoot%\System32\certutil.exe" -hashfile "%stage%\%~1.bin" SHA256 > "%stage%\check.txt"
if errorlevel 1 (
 echo Windows CertUtil could not calculate SHA256.
 type "%stage%\check.txt"
 exit /b 1
)
"%SystemRoot%\System32\findstr.exe" /i /x /l /c:"%~2" "%stage%\check.txt" >nul
if errorlevel 1 (
 echo SHA256 check failed for %~1. Do not run this installer.
 type "%stage%\check.txt"
 exit /b 1
)
del "%stage%\check.txt"
exit /b 0

:writeError
echo Cannot write the output. Use a writable local folder.
:failed
echo No new Ready folder was produced. Do not use old installers.
popd
if /i not "%~1"=="--quiet" pause
exit /b 1
