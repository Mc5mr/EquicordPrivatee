$ErrorActionPreference = 'Stop'
$sourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$outPath = Join-Path $sourceRoot 'artocord-release'
New-Item -ItemType Directory -Path $outPath -Force | Out-Null
$desktopOut = Join-Path $sourceRoot 'desktop/dist'
Copy-Item -LiteralPath (Join-Path $desktopOut 'artocord-Setup-160.0.0.exe') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $desktopOut 'artocord160-verification.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/COMPATIBILITY.json') -Destination $outPath
Copy-Item -LiteralPath (Join-Path $sourceRoot 'artocord/README.ar.md') -Destination (Join-Path $outPath 'README.ar.md')
$serverFiles = @('common','server','compose.yml','package.json','README.ar.md','THIRD_PARTY.md') | ForEach-Object { Join-Path $sourceRoot ('artocord/' + $_) }
Compress-Archive -LiteralPath $serverFiles -DestinationPath (Join-Path $outPath 'artocord-license-service-160.zip') -Force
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
Compress-Archive -LiteralPath $sourceEntries -DestinationPath (Join-Path $outPath 'artocord-corresponding-source-160.zip') -Force

exit 0
