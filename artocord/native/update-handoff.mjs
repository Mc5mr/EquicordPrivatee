/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {spawn}from 'node:child_process';
// The native Discord process has the core ASAR open. NSIS only detects the
// artocord launcher, so wait for the actual caller before replacing its files.
const script=String.raw`param([string]$Installer,[string]$InstallDirectory,[int]$ParentPid,[string]$StatusFile)
$ErrorActionPreference='Stop'
try{
 $parent=Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
 if($parent -and !$parent.WaitForExit(60000)){throw 'The running application did not exit; the update was not installed.'}
 $arguments='/S --updated --force-run /D='+$InstallDirectory
 $process=Start-Process -FilePath $Installer -ArgumentList $arguments -PassThru -Wait -WindowStyle Hidden
 @{exitCode=$process.ExitCode;completed=$true}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
}catch{
 @{completed=$false;error=$_.Exception.Message}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
 exit 1
}
`;
export async function launchUpdateInstaller({file,installationDirectory,directory,parentPid=process.pid}){
 if(process.platform!=='win32'||!path.isAbsolute(file)||!path.isAbsolute(installationDirectory)||!Number.isSafeInteger(parentPid)||parentPid<=0)throw Error('Invalid update installation handoff');
 fs.mkdirSync(directory,{recursive:true});const helper=path.join(directory,'install-after-exit.ps1'),status=path.join(directory,'install-status.json');fs.writeFileSync(helper,script);try{fs.unlinkSync(status);}catch(error){if(error.code!=='ENOENT')throw error;}
 const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',helper,'-Installer',file,'-InstallDirectory',installationDirectory,'-ParentPid',String(parentPid),'-StatusFile',status],{detached:true,stdio:'ignore',windowsHide:true});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
}
