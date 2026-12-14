$ErrorActionPreference='Stop'
$target=Join-Path $PSScriptRoot '../assets/update-helper.exe'
New-Item -ItemType Directory -Path (Split-Path $target) -Force|Out-Null
if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'update-helper.cs'))) -OutputAssembly $target -OutputType WindowsApplication
if(!(Test-Path -LiteralPath $target)){throw 'Native updater helper compilation failed'}
Write-Output 'ARTOCORD_WINDOWLESS_UPDATE_HELPER_BUILT'
