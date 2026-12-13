$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$releaseVersion = (Get-Content -LiteralPath (Join-Path $projectRoot 'artocord/upstreams.json') -Raw | ConvertFrom-Json).version
$releaseNumber = $releaseVersion.Split('.')[0]
$installerFile = Join-Path $projectRoot ("desktop/dist/artocord-Setup-" + $releaseVersion + ".exe")
$scanReport = Join-Path $projectRoot 'desktop/dist/antivirus-scan.json'
$defenderRoot = Join-Path $env:ProgramData 'Microsoft/Windows Defender/Platform'
$scanner = Get-ChildItem -LiteralPath $defenderRoot -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'MpCmdRun.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$scanner) {
    $fallback = Join-Path $env:ProgramFiles 'Windows Defender/MpCmdRun.exe'
    if (Test-Path -LiteralPath $fallback) { $scanner = $fallback }
}
if (!$scanner) {
    '{"status":"not_available","reason":"Defender CLI was not installed on this runner. No malware-free claim."}' | Set-Content -LiteralPath $scanReport -Encoding utf8
    Write-Warning 'Antivirus scan unavailable; package checks and source review do not replace it.'
    exit 0
}
& $scanner -Scan -ScanType 3 -File $installerFile -DisableRemediation
$scanExit = $LASTEXITCODE
@{scanner='Windows Defender';exitCode=$scanExit;status= if ($scanExit -eq 0) {'no_threats_reported'} else {'scan_failed_or_detection'};note='A completed scan is not a guarantee.'} | ConvertTo-Json | Set-Content -LiteralPath $scanReport -Encoding utf8
if ($scanExit -ne 0) { throw "Installer antivirus scan returned $scanExit" }
