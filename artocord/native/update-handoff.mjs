/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';import {spawn}from 'node:child_process';
// The signed core contains a small GUI-subsystem helper. It waits for the actual
// native process to exit before NSIS replaces its core ASAR. No console or shell
// is required, and the app stays open if the helper cannot start.
export async function launchUpdateInstaller({file,installationDirectory,directory,helperSource,sha256,parentPid=process.pid}){
 if(process.platform!=='win32'||!path.isAbsolute(file)||!path.isAbsolute(installationDirectory)||!Number.isSafeInteger(parentPid)||parentPid<=0||!path.isAbsolute(helperSource??''))throw Error('Invalid update installation handoff');
 fs.mkdirSync(directory,{recursive:true});const helper=path.join(directory,'artocord-update-helper.exe'),status=path.join(directory,'install-status.json'),bytes=fs.readFileSync(helperSource);
 if(!fs.existsSync(helper)||!fs.readFileSync(helper).equals(bytes))fs.writeFileSync(helper,bytes);
 try{fs.unlinkSync(status);}catch(error){if(error.code!=='ENOENT')throw error;}
 if(!sha256){const hash=createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);sha256=hash.digest('hex');}
 if(!/^[0-9a-f]{64}$/.test(sha256))throw Error('Invalid installer digest');
 const child=spawn(helper,[file,installationDirectory,String(parentPid),status,sha256],{detached:true,stdio:'ignore',windowsHide:true});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
 const deadline=Date.now()+10000;while(Date.now()<deadline){try{const value=JSON.parse(fs.readFileSync(status,'utf8'));if(value.phase==='waiting-for-exit'&&value.parentPid===parentPid)return;if(value.completed===false)throw Error(value.error);}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100));}
 throw Error('تعذر بدء تثبيت التحديث؛ التطبيق ما زال مفتوحًا.');
}
