$ErrorActionPreference = 'Stop'
$sourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$releaseVersion = (Get-Content -LiteralPath (Join-Path $sourceRoot 'artocord/upstreams.json') -Raw | ConvertFrom-Json).version
$releaseNumber = $releaseVersion.Split('.')[0]
$outPath = Join-Path $sourceRoot 'artocord-release'
New-Item -ItemType Directory -Path $outPath -Force | Out-Null
$desktopOut = Join-Path $sourceRoot 'desktop/dist'
Copy-Item -LiteralPath (Join-Path $desktopOut ("artocord-Setup-" + $releaseVersion + ".exe")) -Destination $outPath
foreach ($reportName in @('artocord-verification.json','packaged-startup.json','antivirus-scan.json')) {
    Copy-Item -LiteralPath (Join-Path $desktopOut $reportName) -Destination $outPath
}
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/COMPATIBILITY.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/README.ar.md') -Destination (Join-Path $outPath 'README.ar.md')
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/audits/resostore-review.ar.md') -Destination $outPath
$serverFiles = @('common','server','assets','Start-Admin.cmd','compose.yml','package.json','README.ar.md','THIRD_PARTY.md') | ForEach-Object { Join-Path $sourceRoot ('artocord/' + $_) }
Compress-Archive -LiteralPath $serverFiles -DestinationPath (Join-Path $outPath ("artocord-license-service-" + $releaseNumber + ".zip")) -Force
# Use a new source staging directory. Copy only corresponding source and licenses; never private files.
$stagingPath = Join-Path $outPath 'source'
New-Item -ItemType Directory -Path $stagingPath -Force | Out-Null
foreach ($projectName in @('client','desktop','artocord')) {
    $projectRoot = Join-Path $sourceRoot $projectName
    $projectStage = Join-Path $stagingPath $projectName
    New-Item -ItemType Directory -Path $projectStage -Force | Out-Null
    foreach ($item in Get-ChildItem -LiteralPath $projectRoot -Force) {
        if ($item.Name -in @('.git','node_modules','dist','.artocord-smoke')) { continue }
        if ($item.PSIsContainer) {
            & robocopy $item.FullName (Join-Path $projectStage $item.Name) /E /XD .git node_modules dist .artocord-smoke private /XF .env .env.local /NFL /NDL /NJH /NJS /NP | Out-Null
            if ($LASTEXITCODE -gt 7) { throw 'Failed to copy corresponding source' }
        } else { Copy-Item -LiteralPath $item.FullName -Destination $projectStage -Force }
    }
}
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/upstreams.json') -Destination $stagingPath
$sourceEntries = @(Get-ChildItem -LiteralPath $stagingPath -Force | ForEach-Object { $_.FullName })
Compress-Archive -LiteralPath $sourceEntries -DestinationPath (Join-Path $outPath ("artocord-corresponding-source-" + $releaseNumber + ".zip")) -Force

exit 0
