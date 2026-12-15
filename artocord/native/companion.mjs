/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {channelInfo} from './channels.mjs';

// The running ASAR belongs to the launcher, while process.execPath in a call
// belongs to the voice host on another volume. Never select the latter.
export function identifyLauncher(channel,directory,expectedVersion) {
 const info=channelInfo(channel);
 if(!directory||!path.isAbsolute(directory))return;
 try{
  const resources=path.join(directory,'resources'),exe=path.join(directory,info.executable);
  const file=path.join(resources,'channel.json');
  if(!fs.lstatSync(exe).isFile()||!fs.lstatSync(file).isFile()||fs.statSync(file).size>4096||
     !fs.existsSync(path.join(resources,'artocord.asar'))||!fs.existsSync(path.join(resources,'app.asar')))return;
  const {channel:id,version}=JSON.parse(fs.readFileSync(file,'utf8'));
  if(id!==channel||typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version)||(expectedVersion&&version!==expectedVersion))return;
  return {channel,name:info.name,version,exe};
 }catch{return;}
}
export function fromCore(channel,core,version){
 if(!core||!path.isAbsolute(core)||path.basename(core)!=='artocord.asar'||path.basename(path.dirname(core))!=='resources')return;
 return identifyLauncher(channel,path.resolve(core,'../..'),version);
}
export function installedCompanion(channel,core,version){
 const active=fromCore(channel,core,version);
 if(active)return active;
 channelInfo(channel);
 if(process.platform!=='win32')return;
 for(const view of ['64','32'])try{
  const result=execFileSync('reg.exe',['query','HKCU\\Software\\artocord\\Channels\\'+channel,'/v','InstallDir','/reg:'+view],{encoding:'utf8',windowsHide:true,timeout:2500,stdio:['ignore','pipe','ignore']});
  const installed=identifyLauncher(channel,result.match(/InstallDir\s+REG_SZ\s+([^\r\n]+)/i)?.[1]?.trim(),version);
  if(installed)return installed;
 }catch{}
}
export async function openCompanion(channel){
 const installed=installedCompanion(channel);if(!installed)throw Error('حمّل النسخة الثانية من التحديثات أولًا.');
 const child=spawn(installed.exe,[],{detached:true,stdio:'ignore',windowsHide:true});await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();return true;
}
