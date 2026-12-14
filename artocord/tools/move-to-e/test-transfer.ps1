$ErrorActionPreference='Stop'
. "$PSScriptRoot/Move-Artocord-To-E.ps1"
$testDirectory=Join-Path $env:RUNNER_TEMP ('artocord-transfer-test-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testDirectory|Out-Null
try{
 $source=Join-Path $testDirectory 'C-profile';$destination=Join-Path $testDirectory 'E-profile'
 New-Item -ItemType Directory -Path (Join-Path $source 'Local Storage/leveldb') -Force|Out-Null
 [IO.File]::WriteAllBytes((Join-Path $source 'activation.json'),[byte[]](0,1,2,254,255))
 [IO.File]::WriteAllText((Join-Path $source 'Local Storage/leveldb/fixture.ldb'),'opaque profile fixture')
 $before=Get-TransferManifest $source;$record=Move-VerifiedDirectory $source $destination
 if(!$record.verified -or $record.files -ne 2){throw 'Transfer result incomplete'}
 Assert-TransferEqual $before $destination;Assert-TransferEqual $before $source
 if(!((Get-Item -LiteralPath $source -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Original path was not retained as a junction'}
 [IO.File]::WriteAllText((Join-Path $source 'new-preference.txt'),'new preference');if(!(Test-Path (Join-Path $destination 'new-preference.txt'))){throw 'New writes did not go to E destination'}
 try{Move-VerifiedDirectory $source (Join-Path $testDirectory 'another');throw 'LINK_WAS_MOVED'}catch{if($_.Exception.Message -eq 'LINK_WAS_MOVED'){throw}}
 [IO.Directory]::Delete($source)
 $private=Join-Path $testDirectory 'private';Initialize-PrivateDestination $private
 if((Get-Acl -LiteralPath $private).Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -in @('S-1-1-0','S-1-5-11')}){throw 'Profile destination has broad read access'}
 $source2=Join-Path $testDirectory 'C-failure';$destination2=Join-Path $testDirectory 'E-failure';New-Item -ItemType Directory -Path $source2|Out-Null
 [IO.File]::WriteAllText((Join-Path $source2 'settings.json'),'original')
 function New-Item {param($ItemType,$Path,$Target)if($ItemType -eq 'Junction'){throw 'INJECTED_JUNCTION_FAILURE'};Microsoft.PowerShell.Management\New-Item -ItemType $ItemType -Path $Path}
 try{try{Move-VerifiedDirectory $source2 $destination2;throw 'FAILURE_WAS_IGNORED'}catch{if($_.Exception.Message -ne 'INJECTED_JUNCTION_FAILURE'){throw}}}finally{Remove-Item Function:\New-Item}
 if([IO.File]::ReadAllText((Join-Path $source2 'settings.json')) -ne 'original'){throw 'Rollback lost the source'}
 if([IO.File]::ReadAllText((Join-Path $destination2 'settings.json')) -ne 'original'){throw 'Recovery copy was lost'}
 Write-Host 'ARTOCORD_TRANSFER_VERIFIED: junction paths, opaque profile and subscription bytes, writes on destination, private ACL, failure rollback'
}finally{Remove-Item -LiteralPath $testDirectory -Recurse -Force}

$global:LASTEXITCODE=0
