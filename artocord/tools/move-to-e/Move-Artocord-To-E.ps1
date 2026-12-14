# SPDX-License-Identifier: GPL-3.0-or-later
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2
function Assert-PlainDirectory([string]$Directory){
 $item=Get-Item -LiteralPath $Directory -Force
 if(!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw ('Not a plain directory: '+$Directory)}
 foreach($child in Get-ChildItem -LiteralPath $Directory -Recurse -Force){if($child.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('Nested link requires manual review: '+$child.FullName)}}
}
function Get-TransferManifest([string]$Directory){
 $manifest=@{};$base=[IO.Path]::GetFullPath($Directory).TrimEnd('\')+'\'
 foreach($file in Get-ChildItem -LiteralPath $Directory -Recurse -Force -File){$manifest[$file.FullName.Substring($base.Length)]=@{size=$file.Length;hash=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash}}
 return $manifest
}
function Assert-TransferEqual($Before,[string]$Destination){
 $after=Get-TransferManifest $Destination
 if($Before.Count -ne $after.Count){throw 'File count changed during transfer'}
 foreach($name in $Before.Keys){if(!$after.ContainsKey($name) -or $Before[$name].size -ne $after[$name].size -or $Before[$name].hash -ne $after[$name].hash){throw ('Copied file verification failed: '+$name)}}
}
function Move-VerifiedDirectory([string]$Source,[string]$Destination){
 Assert-PlainDirectory $Source
 if(Test-Path -LiteralPath $Destination){throw ('Destination already exists; nothing overwritten: '+$Destination)}
 $stamp=[Guid]::NewGuid().ToString('N');$temporary=$Destination+'.copy-'+$stamp;$backup=$Source+'.artocord-backup-'+$stamp;$renamed=$false;$linked=$false;$promoted=$false
 $manifest=Get-TransferManifest $Source
 try{
  New-Item -ItemType Directory -Path $temporary|Out-Null
  & robocopy.exe $Source $temporary /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /XJ /MT:4 /NFL /NDL /NJH /NJS /NP|Out-Null
  if($LASTEXITCODE -ge 8){throw ('Copy failed with code '+$LASTEXITCODE)}
  Assert-TransferEqual $manifest $temporary
  # Detect a process that modified its profile while the copy was running.
  Assert-TransferEqual $manifest $Source
  [IO.Directory]::Move($temporary,$Destination);$promoted=$true
  [IO.Directory]::Move($Source,$backup);$renamed=$true
  New-Item -ItemType Junction -Path $Source -Target $Destination|Out-Null;$linked=$true
  Assert-TransferEqual $manifest $Source
  $target=(Get-Item -LiteralPath $Source -Force).Target
  if([IO.Path]::GetFullPath([string]$target).TrimEnd('\') -ne [IO.Path]::GetFullPath($Destination).TrimEnd('\')){throw 'Junction verification failed'}
  # Only this verified, renamed original is removed. The full verified copy is
  # now on E, and the original application paths resolve to that same copy.
  try{Remove-Item -LiteralPath $backup -Recurse -Force}catch{Write-Warning ('Transfer succeeded; a source backup could not be fully removed: '+$backup)}
  return [PSCustomObject]@{source=$Source;destination=$Destination;files=$manifest.Count;verified=$true}
 }catch{
  $failure=$_
  if($linked){[IO.Directory]::Delete($Source)}
  if($renamed -and (Test-Path -LiteralPath $backup) -and !(Test-Path -LiteralPath $Source)){[IO.Directory]::Move($backup,$Source)}
  # Never delete the E copy on a failure; it can be recovered independently.
  throw $failure
 }
}
function Initialize-PrivateDestination([string]$Directory){
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 $marker=Join-Path $Directory 'artocord-transfer-owner.json'
 if(Test-Path -LiteralPath $Directory){
  Assert-PlainDirectory $Directory
  if(!(Test-Path -LiteralPath $marker)){throw 'E:\artocord-data already exists and is not owned by this transfer tool. Nothing changed.'}
  $owner=Get-Content -LiteralPath $marker -Raw|ConvertFrom-Json
  if($owner.sid -ne $sid -or $owner.version -ne 1){throw 'Destination belongs to another Windows user'}
 }else{New-Item -ItemType Directory -Path $Directory|Out-Null}
 $acl=New-Object Security.AccessControl.DirectorySecurity
 $acl.SetAccessRuleProtection($true,$false)
 foreach($value in @($sid,'S-1-5-18','S-1-5-32-544')){
  $identity=New-Object Security.Principal.SecurityIdentifier($value)
  $rule=New-Object Security.AccessControl.FileSystemAccessRule($identity,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $Directory -AclObject $acl
 @{sid=$sid;version=1}|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding utf8
}
function Start-ArtocordTransfer{
 $drive=New-Object IO.DriveInfo('E:\')
 if(!$drive.IsReady -or $drive.DriveType -ne [IO.DriveType]::Fixed){throw 'A local E: drive must be connected.'}
 $destination='E:\artocord-data';$native=Join-Path $env:LOCALAPPDATA 'artocord-native'
 $mappings=@(
  @{source=$native;name='native-runtime'},
  @{source=(Join-Path $env:APPDATA 'artocord-desktop');name='main-profile'},
  @{source=(Join-Path $env:APPDATA 'artocord-second-desktop');name='second-profile'},
  @{source=(Join-Path $env:APPDATA 'artocord-license');name='subscription'},
  @{source=(Join-Path $env:APPDATA 'artocord-launcher');name='launchers'}
 )
 $roots=@($native)
 foreach($channel in @('stable','second')){try{$installed=Get-ItemProperty ('HKCU:\Software\artocord\Channels\'+$channel);if($installed.InstallDir){$roots+=[string]$installed.InstallDir}}catch{}}
 foreach($process in Get-Process){try{if($process.Path){foreach($root in $roots){if($process.Path.StartsWith($root.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)){throw ('ARTOCORD_RUNNING:'+ $process.Id)}}}}catch{if($_.Exception.Message -like 'ARTOCORD_RUNNING:*'){throw 'Quit both artocord apps from the tray menu near the clock, then run this tool again. Nothing has moved.'}}}
 $pending=@();[long]$required=0
 foreach($map in $mappings){if(!(Test-Path -LiteralPath $map.source)){continue};$target=Join-Path $destination $map.name;$item=Get-Item -LiteralPath $map.source -Force
  if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){if([string]$item.Target -eq $target){continue};throw ('Existing link needs review: '+$map.source)}
  Assert-PlainDirectory $map.source
  if(Test-Path -LiteralPath $target){throw ('Destination already exists; nothing overwritten: '+$target)}
  foreach($file in Get-ChildItem -LiteralPath $map.source -Recurse -Force -File){$required+=$file.Length}
  $pending+=@{source=$map.source;target=$target}
 }
 if($pending.Count -eq 0){Write-Host 'No unmoved artocord data was found. Existing E: links are kept.';return}
 if($drive.AvailableFreeSpace -lt ($required+512MB)){throw 'E: needs more free space for the verified transfer.'}
 Initialize-PrivateDestination $destination
 Write-Host 'Copying and verifying both app engines, profiles, update caches and saved subscription. Please wait...'
 $records=@();foreach($map in $pending){Write-Host ('Moving '+(Split-Path $map.source -Leaf));$records+=Move-VerifiedDirectory $map.source $map.target}
 $records|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $destination ('transfer-'+[DateTime]::Now.ToString('yyyyMMdd-HHmmss')+'.json')) -Encoding utf8
 Write-Host 'TRANSFER COMPLETE. App engines and data are on E:\artocord-data. Open the same shortcuts normally.' -ForegroundColor Green
 Write-Host 'The small installed launchers and shortcuts remain at their registered location so signed updates continue working.'
}
if($MyInvocation.InvocationName -ne '.'){
 try{Start-ArtocordTransfer;exit 0}catch{Write-Host ('STOPPED: '+$_.Exception.Message) -ForegroundColor Red;Write-Host 'Keep any E: copy and original folders. Do not manually delete transfer backups.';exit 1}
}
