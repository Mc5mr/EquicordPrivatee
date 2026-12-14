$ErrorActionPreference='Stop'
$version=(Get-Content artocord/native/runtime-pins.json -Raw|ConvertFrom-Json).version
$records=@()
foreach($channel in @('stable','canary')){
  $prefix=if($channel -eq 'stable'){'artocord-Setup-'}else{'artocord-Canary-Setup-'}
  $exeName=if($channel -eq 'stable'){'artocord.exe'}else{'artocord-canary.exe'}
  $installer=(Resolve-Path ('native-release/'+$prefix+$version+'.exe')).Path
  $directory=Join-Path $env:LOCALAPPDATA ('Programs/artocord-native-ci-'+$channel)
  foreach($pass in 1..2){
    $process=Start-Process -FilePath $installer -ArgumentList @('/S',('/D='+$directory)) -PassThru -Wait -WindowStyle Hidden
    if($process.ExitCode -ne 0){throw "Installer failed: $channel $pass $($process.ExitCode)"}
    $exe=Join-Path $directory $exeName
    if(!(Test-Path -LiteralPath $exe)){throw 'Installed launcher missing'}
    foreach($running in Get-Process -Name ($exeName -replace '\.exe$','') -ErrorAction SilentlyContinue){if($running.Path -eq $exe){Stop-Process -Id $running.Id -Force}}
    $config=Get-Content (Join-Path $directory 'resources/channel.json') -Raw|ConvertFrom-Json
    if($config.channel -ne $channel -or $config.version -ne $version){throw 'Wrong installed channel'}
    $registry=Get-ItemProperty ('HKCU:\Software\artocord\Channels\'+$channel)
    if($registry.InstallDir -ne $directory -or $registry.Version -ne $version){throw 'Companion registration missing'}
  }
  $records+=@{channel=$channel;install='passed';repair='passed';registry='passed';version=$version}
}
$records|ConvertTo-Json -Depth 5|Set-Content native-release/artocord-installer-smoke.json -Encoding utf8
Write-Output 'ARTOCORD_NATIVE_INSTALLERS_PASSED stable canary'
