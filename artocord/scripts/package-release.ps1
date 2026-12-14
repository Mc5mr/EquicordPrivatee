$ErrorActionPreference = 'Stop'
$sourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$releaseVersion = (Get-Content -LiteralPath (Join-Path $sourceRoot 'artocord/upstreams.json') -Raw | ConvertFrom-Json).version
$releaseNumber = $releaseVersion.Split('.')[0]
$outPath = Join-Path $sourceRoot 'artocord-release'
New-Item -ItemType Directory -Path $outPath -Force | Out-Null
$desktopOut = Join-Path $sourceRoot 'desktop/dist'
Copy-Item -LiteralPath (Join-Path $desktopOut ("artocord-Setup-" + $releaseVersion + ".exe")) -Destination $outPath
foreach ($reportName in @('artocord-verification.json','packaged-startup.json','antivirus-scan.json','full-desktop-startup.json')) {
    Copy-Item -LiteralPath (Join-Path $desktopOut $reportName) -Destination $outPath
}
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/COMPATIBILITY.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/plugin-catalog.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'desktop/dist/stereo-smoke.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/README.ar.md') -Destination (Join-Path $outPath 'README.ar.md')
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/audits/resostore-review.ar.md') -Destination $outPath
$serverFiles = @('common','server','assets','cloud','Start-Admin.cmd','Start-Share.cmd','Deploy-Cloud.cmd','CLOUD.ar.md','SHARE.ar.md','compose.yml','package.json','README.ar.md','THIRD_PARTY.md') | ForEach-Object { Join-Path $sourceRoot ('artocord/' + $_) }
$serviceStage = Join-Path $outPath 'license-service'
New-Item -ItemType Directory -Path $serviceStage -Force | Out-Null
foreach ($entry in $serverFiles) { Copy-Item -LiteralPath $entry -Destination $serviceStage -Recurse -Force }
$runtimeStage = Join-Path $serviceStage 'runtime'
New-Item -ItemType Directory -Path $runtimeStage -Force | Out-Null
$nodeExecutable = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$nodeVersion = & $nodeExecutable -p 'process.version'
if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v26\.\d+\.\d+$') { throw 'The bundled license service requires the tested Node.js 26 runtime' }
Copy-Item -LiteralPath $nodeExecutable -Destination (Join-Path $runtimeStage 'node.exe')
$runtimeLicense = Join-Path (Split-Path -Parent $nodeExecutable) 'LICENSE'
if (Test-Path -LiteralPath $runtimeLicense) {
    Copy-Item -LiteralPath $runtimeLicense -Destination (Join-Path $runtimeStage 'LICENSE')
} else {
    Invoke-WebRequest -Uri ("https://raw.githubusercontent.com/nodejs/node/" + $nodeVersion + "/LICENSE") -OutFile (Join-Path $runtimeStage 'LICENSE')
}
if ((Get-Item -LiteralPath (Join-Path $runtimeStage 'LICENSE')).Length -lt 1000) { throw 'Node.js license was not packaged' }
Push-Location $serviceStage
try {
    & (Join-Path $runtimeStage 'node.exe') --input-type=module -e 'await import("./server/launcher.mjs"); console.log("Bundled admin runtime and SQLite ready");'
    if ($LASTEXITCODE -ne 0) { throw 'Bundled admin runtime failed' }
    & (Join-Path $runtimeStage 'node.exe') (Join-Path $PSScriptRoot 'test-service-package.mjs') $serviceStage
    if ($LASTEXITCODE -ne 0) { throw 'Packaged license service integration failed' }
} finally { Pop-Location }
$serviceEntries = @(Get-ChildItem -LiteralPath $serviceStage -Force | ForEach-Object { $_.FullName })
Compress-Archive -LiteralPath $serviceEntries -DestinationPath (Join-Path $outPath ("artocord-license-service-" + $releaseNumber + ".zip")) -Force
# Use a new source staging directory. Copy only corresponding source and licenses; never private files.
$stagingPath = Join-Path $outPath 'source'
New-Item -ItemType Directory -Path $stagingPath -Force | Out-Null
foreach ($projectName in @('client','desktop','artocord')) {
    $projectRoot = Join-Path $sourceRoot $projectName
    $projectStage = Join-Path $stagingPath $projectName
    New-Item -ItemType Directory -Path $projectStage -Force | Out-Null
    foreach ($item in Get-ChildItem -LiteralPath $projectRoot -Force) {
        if ($item.Name -in @('.git','node_modules','dist','.artocord-smoke','.artocord-stereo-smoke','.artocord-desktop-smoke','.artocord-controls-smoke','.wrangler')) { continue }
        if ($item.PSIsContainer) {
            & robocopy $item.FullName (Join-Path $projectStage $item.Name) /E /XD .git node_modules dist .artocord-smoke .artocord-stereo-smoke .artocord-desktop-smoke .artocord-controls-smoke .wrangler private /XF .env .env.local /NFL /NDL /NJH /NJS /NP | Out-Null
            if ($LASTEXITCODE -gt 7) { throw 'Failed to copy corresponding source' }
        } else { Copy-Item -LiteralPath $item.FullName -Destination $projectStage -Force }
    }
}
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/upstreams.json') -Destination $stagingPath
$sourceEntries = @(Get-ChildItem -LiteralPath $stagingPath -Force | ForEach-Object { $_.FullName })
Compress-Archive -LiteralPath $sourceEntries -DestinationPath (Join-Path $outPath ("artocord-corresponding-source-" + $releaseNumber + ".zip")) -Force

exit 0
