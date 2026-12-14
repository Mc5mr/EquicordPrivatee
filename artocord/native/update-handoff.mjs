/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {spawn}from 'node:child_process';
// The native Discord process has the core ASAR open. NSIS only detects the
// artocord launcher, so wait for the actual caller before replacing its files.
// PowerShell needs a console even with NonInteractive. A headless conhost
// keeps it alive after the app exits without creating a visible console.
const script=String.raw`param([string]$Installer,[string]$InstallDirectory,[int]$ParentPid,[string]$StatusFile)
$ErrorActionPreference='Stop'
try{
 @{phase='waiting-for-exit';parentPid=$ParentPid}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
 $parent=Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
 if($parent -and !$parent.WaitForExit(60000)){throw 'The running application did not exit; the update was not installed.'}
 $arguments='/S --updated --force-run /D='+$InstallDirectory
 $process=Start-Process -FilePath $Installer -ArgumentList $arguments -PassThru -WindowStyle Hidden
 @{phase='installing';installerPid=$process.Id}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
 $process.WaitForExit()
 @{exitCode=$process.ExitCode;completed=$true}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
}catch{
 @{completed=$false;error=$_.Exception.Message}|ConvertTo-Json -Compress|Set-Content -LiteralPath $StatusFile -Encoding utf8
 exit 1
}
`;
export async function launchUpdateInstaller({file,installationDirectory,directory,parentPid=process.pid}){
 if(process.platform!=='win32'||!path.isAbsolute(file)||!path.isAbsolute(installationDirectory)||!Number.isSafeInteger(parentPid)||parentPid<=0)throw Error('Invalid update installation handoff');
 fs.mkdirSync(directory,{recursive:true});const helper=path.join(directory,'install-after-exit.ps1'),status=path.join(directory,'install-status.json');fs.writeFileSync(helper,script);try{fs.unlinkSync(status);}catch(error){if(error.code!=='ENOENT')throw error;}
 const log=path.join(directory,'installer-handoff.log'),descriptor=fs.openSync(log,'w');let child;try{child=spawn(path.join(process.env.SystemRoot??'C:\\Windows','System32','conhost.exe'),['--headless','powershell.exe','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',helper,'-Installer',file,'-InstallDirectory',installationDirectory,'-ParentPid',String(parentPid),'-StatusFile',status],{detached:true,stdio:['ignore',descriptor,descriptor],windowsHide:true});}finally{fs.closeSync(descriptor);}
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
 const deadline=Date.now()+10000;while(Date.now()<deadline){try{const value=JSON.parse(fs.readFileSync(status,'utf8').replace(/^\uFEFF/,''));if(value.phase==='waiting-for-exit'&&value.parentPid===parentPid)return;if(value.completed===false)throw Error(value.error);}catch(error){if(!['ENOENT'].includes(error.code)&&!(error instanceof SyntaxError))throw error;}if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100));}
 throw Error('تعذر بدء تثبيت التحديث؛ التطبيق ما زال مفتوحًا. exit='+child.exitCode+' status='+(fs.existsSync(status)?fs.readFileSync(status,'utf8'):'missing')+' log='+fs.readFileSync(log,'utf8').slice(-1500));
}
