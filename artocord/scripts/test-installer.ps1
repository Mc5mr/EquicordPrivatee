$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$releaseVersion = (Get-Content -LiteralPath (Join-Path $projectRoot 'artocord/upstreams.json') -Raw | ConvertFrom-Json).version
$releaseNumber = $releaseVersion.Split('.')[0]
$installerPath = Join-Path $projectRoot ("desktop/dist/artocord-Setup-" + $releaseVersion + ".exe")
$installedDirectory = Join-Path $env:LOCALAPPDATA 'Programs/artocord-ci'
$installedExe = Join-Path $installedDirectory 'artocord.exe'
$profileDirectory = Join-Path $env:APPDATA 'artocord'
$activationFile = Join-Path $profileDirectory 'activation.json'
if (!(Test-Path -LiteralPath $activationFile)) { throw 'Packaged startup did not create protected activation identity' }
$activationHash = (Get-FileHash -LiteralPath $activationFile -Algorithm SHA256).Hash
$settingsDirectory = Join-Path $profileDirectory 'settings'
New-Item -ItemType Directory -Path $settingsDirectory -Force | Out-Null
$settingsFile = Join-Path $settingsDirectory 'settings.json'
[System.IO.File]::WriteAllText($settingsFile, '{"plugins":{},"useQuickCss":false}')
$settingsHash = (Get-FileHash -LiteralPath $settingsFile -Algorithm SHA256).Hash
foreach ($pass in 1..2) {
    $result = Start-Process -FilePath $installerPath -ArgumentList @('/S',("/D=" + $installedDirectory)) -WindowStyle Hidden -PassThru -Wait
    if ($result.ExitCode -ne 0) { throw "Installer pass $pass failed with $($result.ExitCode)" }
    if (!(Test-Path -LiteralPath $installedExe)) { throw 'Installed executable missing' }
    foreach ($process in Get-Process -Name artocord -ErrorAction SilentlyContinue) {
        if ($process.Path -eq $installedExe) { Stop-Process -Id $process.Id -Force }
    }
    if ((Get-FileHash -LiteralPath $activationFile -Algorithm SHA256).Hash -ne $activationHash) { throw 'Installer changed activation storage' }
    if ((Get-FileHash -LiteralPath $settingsFile -Algorithm SHA256).Hash -ne $settingsHash) { throw 'Installer changed preferences' }
}
$shortcutCandidates = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory')) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'artocord.lnk' }
$shortcut = $shortcutCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$shortcut) { throw 'Desktop shortcut missing in both current-user and shared desktop locations' }
if (!((Get-Item -LiteralPath $installedExe).VersionInfo.ProductVersion.StartsWith($releaseVersion))) { throw 'Wrong installed version' }
node (Join-Path $PSScriptRoot 'test-packaged-startup.mjs') (Join-Path $projectRoot 'desktop') $installedExe
if ($LASTEXITCODE -ne 0) { throw 'Installed application startup failed' }
Write-Output "Installer and repair verified: version $releaseVersion, desktop shortcut, activation and settings preserved."
