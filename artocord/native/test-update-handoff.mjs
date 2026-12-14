/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import assert from 'node:assert/strict';import {spawn,execFileSync}from 'node:child_process';import {launchUpdateInstaller}from './update-handoff.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'artocord handoff ')),installer=path.join(root,'setup.exe'),compile=path.join(root,'compile.ps1');
fs.writeFileSync(compile,String.raw`param([string]$Output)
Add-Type -TypeDefinition @'
using System;using System.IO;using System.Reflection;
public class TestSetup { public static int Main(string[] args){File.WriteAllText(Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location),"args.txt"),Environment.CommandLine);return 0;}}
'@ -OutputAssembly $Output -OutputType ConsoleApplication
`);
try{
 execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',compile,'-Output',installer],{stdio:'inherit'});
 const parent=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Sleep -Seconds 5'],{stdio:'ignore'}),directory=path.join(root,'cache'),installationDirectory=path.join(root,'Installed App');fs.mkdirSync(installationDirectory);
 await launchUpdateInstaller({file:installer,installationDirectory,directory,parentPid:parent.pid}).catch(error=>{console.error('HANDOFF_PARENT',parent.pid,parent.exitCode);console.error('HANDOFF_SCRIPT',fs.readFileSync(path.join(directory,'install-after-exit.ps1'),'utf8'));console.error('HANDOFF_CACHE',fs.readdirSync(directory));throw error;});
 const status=path.join(directory,'install-status.json'),first=JSON.parse(fs.readFileSync(status,'utf8').replace(/^\uFEFF/,''));assert.equal(first.phase,'waiting-for-exit');assert.ok(!fs.existsSync(path.join(root,'args.txt')));
 const deadline=Date.now()+30000;let result;while(Date.now()<deadline){try{result=JSON.parse(fs.readFileSync(status,'utf8').replace(/^\uFEFF/,''));if(result.completed)break;if(result.completed===false)throw Error(result.error);}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}await new Promise(r=>setTimeout(r,100));}
 assert.equal(result.completed,true,fs.readFileSync(path.join(directory,'installer-handoff.log'),'utf8'));assert.equal(result.exitCode,0);const args=fs.readFileSync(path.join(root,'args.txt'),'utf8');assert.ok(args.includes('--force-run'));assert.ok(args.includes('/D='+installationDirectory));
 console.log('ARTOCORD_UPDATE_HANDOFF_PASSED parent exit, PowerShell readiness, installer startup, explicit install directory');
}finally{fs.rmSync(root,{recursive:true,force:true});}
