$ErrorActionPreference='Stop'
$target=Join-Path $PSScriptRoot '../assets/update-helper.exe'
New-Item -ItemType Directory -Path (Split-Path $target) -Force|Out-Null
if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'update-helper.cs'))) -OutputAssembly $target -OutputType WindowsApplication
if(!(Test-Path -LiteralPath $target)){throw 'Native updater helper compilation failed'}
Write-Output 'ARTOCORD_WINDOWLESS_UPDATE_HELPER_BUILT'

$framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$paint=Join-Path $PSScriptRoot '../assets/kyve-painter.exe'
& "$framework\csc.exe" /nologo /target:winexe /codepage:65001 "/out:$paint" "/reference:$framework\WPF\PresentationFramework.dll" "/reference:$framework\WPF\PresentationCore.dll" "/reference:$framework\WPF\WindowsBase.dll" /reference:System.Xaml.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll (Join-Path $PSScriptRoot 'painter.cs')
if($LASTEXITCODE -ne 0){throw 'Painter compilation failed'}
$probe=Start-Process -FilePath $paint -ArgumentList "$PID test" -PassThru
if(!$probe.WaitForExit(15000) -or $probe.ExitCode -ne 0){throw 'Painter window smoke failed'}
