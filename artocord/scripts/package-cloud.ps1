$ErrorActionPreference='Stop'
$taskSource=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$taskOut=Join-Path $taskSource '../artocord-cloud-setup'
$taskStage=Join-Path $taskOut 'service'
New-Item -ItemType Directory -Path $taskStage -Force | Out-Null
foreach($entry in @('common','server','assets','cloud','Start-Admin.cmd','Start-Share.cmd','Deploy-Cloud.cmd','Sign-Update.cmd','CLOUD.ar.md','SHARE.ar.md','README.ar.md','THIRD_PARTY.md','package.json','compose.yml')){
 Copy-Item -LiteralPath (Join-Path $taskSource $entry) -Destination $taskStage -Recurse -Force
}
foreach($unwanted in @('cloud/.dev.vars','cloud/.wrangler')){
 $taskPath=Join-Path $taskStage $unwanted
 if(Test-Path -LiteralPath $taskPath){throw "Unexpected development state in service bundle: $unwanted"}
}
$taskRuntime=Join-Path $taskStage 'runtime'
New-Item -ItemType Directory -Path $taskRuntime -Force | Out-Null
$taskNode=(Get-Command node -CommandType Application | Select-Object -First 1).Source
Copy-Item -LiteralPath $taskNode -Destination (Join-Path $taskRuntime 'node.exe')
$taskNodeVersion=& $taskNode -p process.version
$taskLicense=Join-Path (Split-Path -Parent $taskNode) 'LICENSE'
if(Test-Path -LiteralPath $taskLicense){Copy-Item -LiteralPath $taskLicense -Destination (Join-Path $taskRuntime 'LICENSE')}else{Invoke-WebRequest -Uri ("https://raw.githubusercontent.com/nodejs/node/"+$taskNodeVersion+"/LICENSE") -OutFile (Join-Path $taskRuntime 'LICENSE')}
$env:WRANGLER_SEND_METRICS='false'
& (Join-Path $taskRuntime 'node.exe') (Join-Path $taskStage 'cloud/node_modules/wrangler/bin/wrangler.js') --version
if($LASTEXITCODE -ne 0){throw 'Packaged cloud deployment runtime did not start'}
$taskZip=Join-Path $taskOut 'artocord-license-service-161.zip'
$taskEntries=@(Get-ChildItem -LiteralPath $taskStage -Force | ForEach-Object FullName)
Compress-Archive -LiteralPath $taskEntries -DestinationPath $taskZip -Force
$taskHash=(Get-FileHash -LiteralPath $taskZip -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText((Join-Path $taskOut 'artocord-license-service-161.sha256'),$taskHash)
Write-Output "ARTOCORD_CLOUD_SETUP_PACKAGED $taskHash"
