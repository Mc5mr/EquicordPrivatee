$ErrorActionPreference='Stop'
$edition=if ($env:KYVE_PURIFY_EDITION -eq 'yes'){'purify'}else{'remembered'}
$release=if ($edition -eq 'purify'){'purify-release'}else{'native-release'}
$version=(Get-Content artocord/native/runtime-pins.json -Raw|ConvertFrom-Json).version
$records=@()
$activation=Join-Path $env:APPDATA 'artocord-license/activation.json'
$proofBefore=if(Test-Path $activation){(Get-FileHash $activation -Algorithm SHA256).Hash}else{$null}
foreach($channel in @('stable','second')){
  $prefix=if($channel -eq 'stable'){'artocord-Setup-'}else{'artocord-Second-Setup-'}
  $exeName=if($channel -eq 'stable'){'artocord.exe'}else{'artocord-second.exe'}
  $installer=(Resolve-Path ($release+'/'+$prefix+$version+'.exe')).Path
  $slot=if($channel -eq 'stable'){'Main'}else{'Second'}
  $directory=Join-Path $env:LOCALAPPDATA ('Programs\KyvecordDesktop\'+$slot)
  $legacy=Join-Path $env:LOCALAPPDATA ('Programs\old launcher '+$channel)
  New-Item -Type Directory -Path ($legacy+'\resources') -Force | Out-Null
  $sample=Join-Path $legacy 'resources\artocord.asar'
  Set-Content -LiteralPath $sample -Value 'existing launcher'
  $lock=[IO.File]::Open($sample,'Open','Read','None')
  try {
  foreach($pass in 1..2){
    $process=Start-Process -FilePath $installer -ArgumentList @('/S',('/D='+$legacy)) -PassThru -Wait -WindowStyle Hidden
    if($process.ExitCode -ne 0){throw "Installer failed: $channel $pass $($process.ExitCode)"}
    $exe=Join-Path $directory $exeName
    if(!(Test-Path -LiteralPath $exe)){throw 'Installed launcher missing'}
    foreach($running in Get-Process -Name ($exeName -replace '\.exe$','') -ErrorAction SilentlyContinue){if($running.Path -eq $exe){Stop-Process -Id $running.Id -Force}}
    $config=Get-Content (Join-Path $directory 'resources/channel.json') -Raw|ConvertFrom-Json
    if($config.voiceOffer -ne $edition){throw 'Incorrect voice edition'}
    if($config.channel -ne $channel -or $config.version -ne $version){throw 'Wrong installed channel'}
    $registry=Get-ItemProperty ('HKCU:\Software\artocord\Channels\'+$channel)
    if($registry.InstallDir -ne $directory -or $registry.Version -ne $version){throw 'Companion registration missing'}
  }
  } finally { $lock.Dispose() }
  if ((Get-Content -LiteralPath $sample) -ne 'existing launcher') { throw 'Legacy install changed' }
  $shortcutName=if($channel -eq 'stable'){'kyvecord'}else{'kyvecord (2)'}
  $shortcut=Join-Path ([Environment]::GetFolderPath('Desktop')) ($shortcutName+'.lnk')
  if(!(Test-Path $shortcut)){throw 'Independent desktop shortcut missing'}
  $link=(New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
  if($link.TargetPath -ne $exe){throw 'Desktop shortcut points to another app'}
  $folder=(New-Object -ComObject Shell.Application).NameSpace((Split-Path $shortcut));$item=$folder.ParseName((Split-Path $shortcut -Leaf));$aumi=$item.ExtendedProperty('System.AppUserModel.ID')
  $expected=if($channel -eq 'stable'){'com.mc5mr.kyvecord.main'}else{'com.mc5mr.kyvecord.second'}
  if($aumi -ne $expected){throw ('Shortcut application identity mismatch: '+$aumi)}
  $records+=@{voiceOffer=$edition;legacyLocked='unchanged';channel=$channel;install='passed';repair='passed';registry='passed';shortcut='passed';appId=$aumi;version=$version}
}
if($proofBefore -and ((Get-FileHash $activation -Algorithm SHA256).Hash -ne $proofBefore)){throw 'Installer changed the saved device activation'}
$records|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $release 'artocord-installer-smoke.json') -Encoding utf8
Write-Output 'ARTOCORD_NATIVE_INSTALLERS_PASSED stable second'
