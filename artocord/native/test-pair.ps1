$ErrorActionPreference='Stop'
$pair=[Reflection.Assembly]::LoadFile((Resolve-Path 'native-release/artocord-Setup-Pair-169.0.1.exe').Path).GetType('SetupPair')
$install=$pair.GetMethod('Install',[Reflection.BindingFlags] 'NonPublic, Static')
foreach($slot in @(0,1)){
 $install.Invoke($null, [object[]]@([int]$slot))
 Write-Output "KYVECORD_PAIR_INSTALL_OK $slot"
}
