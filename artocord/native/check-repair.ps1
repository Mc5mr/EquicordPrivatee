$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$env:LOCALAPPDATA=Join-Path $env:RUNNER_TEMP 'Fixture with spaces'
$env:KYVE_TEST_NO_PAUSE='1'
foreach($pin in (Get-Content pins.json -Raw | ConvertFrom-Json)){
  $ch=if($pin.version -eq '1.0.9273'){'stable'}else{'second'}
  $cmd=if($ch -eq 'stable'){'Repair-Main.cmd'}else{'Repair-Second.cmd'}
  $env:LOCALAPPDATA=Join-Path $env:RUNNER_TEMP ('Fixture with spaces '+$pin.version)
  $root=Join-Path $env:LOCALAPPDATA ('artocord-native\'+$ch+'\Discord')
  $app=Join-Path $root ('app-'+$pin.version)
  New-Item -Type Directory -Force -Path $app,($root+'\packages')|Out-Null
  $file=Join-Path $root ('packages\'+$pin.file)
  Copy-Item $pin.file $file
  $pkg=[IO.Compression.ZipFile]::OpenRead($file)
  [IO.Compression.ZipFileExtensions]::ExtractToFile($pkg.GetEntry('lib/net45/Discord.exe'),(Join-Path $app 'Discord.exe'))
  $pkg.Dispose()
  $bad=Join-Path $app 'snapshot_blob.bin'
  Set-Content -LiteralPath $bad 'damaged'
  foreach($pass in 1..2){
    & (Join-Path $PSScriptRoot $cmd)
    if($LASTEXITCODE -ne 0){throw 'Recovery failed'}
    foreach($prop in $pin.hashes.psobject.Properties){
      if($prop.Name -notlike '*snapshot*.bin'){continue}
      if((Get-FileHash -LiteralPath (Join-Path $app $prop.Name)).Hash -ne $prop.Value){throw 'Wrong snapshot hash'}
    }
    if(@(Get-ChildItem -Path ($app+'\*.bak')).Count -ne 1){throw 'Invalid backup count'}
  }
  Remove-Item -LiteralPath $bad
  Set-Content -LiteralPath $file -Value 'invalid'
  & (Join-Path $PSScriptRoot $cmd)
  if($LASTEXITCODE -eq 0 -or (Test-Path $bad)){throw 'Accepted invalid cache'}
  Write-Host 'RECOVERY_PASSED' $ch $pin.version
}
exit 0