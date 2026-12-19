$ErrorActionPreference='Stop'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$one='purify-release\artocord-Setup-169.0.1.exe'
$two='purify-release\artocord-Second-Setup-169.0.1.exe'
$source=[IO.File]::ReadAllText((Resolve-Path 'artocord\native\SetupPair.cs'))
$source=$source.Replace('MAIN_DIGEST',(Get-FileHash -LiteralPath $one).Hash.ToLowerInvariant()).Replace('SECOND_DIGEST',(Get-FileHash -LiteralPath $two).Hash.ToLowerInvariant())
Set-Content 'native-build\Pair.cs' $source -Encoding utf8BOM
$out='native-release\artocord-Setup-Pair-169.0.1.exe'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /win32icon:artocord\native\icons\stable.ico "/resource:$one,Main.exe" "/resource:$two,Second.exe" "/out:$out" ".\native-build\Pair.cs"
if($LASTEXITCODE -ne 0){throw 'Setup compilation failed'}
$test=Start-Process -FilePath $out -ArgumentList '--verify-only' -PassThru -Wait
if($test.ExitCode -ne 0){throw 'Setup resources or initial form failed'}
Write-Output 'KYVECORD_SETUP_FORM_AND_HASHES_OK'
