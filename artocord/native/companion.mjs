/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {execFileSync,spawn}from 'node:child_process';import {channelInfo}from './channels.mjs';
export function installedCompanion(channel){
 const info=channelInfo(channel);
 try{
  const result=execFileSync('reg.exe',['query','HKCU\\Software\\artocord\\Channels\\'+channel],{encoding:'utf8',windowsHide:true,timeout:3000});
  const directory=result.match(/InstallDir\s+REG_SZ\s+([^\r\n]+)/)?.[1]?.trim(),version=result.match(/Version\s+REG_SZ\s+([\d.]+)/)?.[1];
  if(!directory||!path.isAbsolute(directory)||!/^\d+\.\d+\.\d+$/.test(version??''))return undefined;
  const exe=path.join(directory,info.executable),config=JSON.parse(fs.readFileSync(path.join(directory,'resources/channel.json'),'utf8'));
  if(config.channel!==channel||config.version!==version||!fs.lstatSync(exe).isFile()||fs.lstatSync(exe).isSymbolicLink())return undefined;
  return {channel,name:info.name,version,exe};
 }catch{return undefined;}
}
export async function openCompanion(channel){
 const installed=installedCompanion(channel);if(!installed)throw Error('حمّل التطبيق الثاني من الأبديتر أولًا.');
 const child=spawn(installed.exe,[],{detached:true,stdio:'ignore',windowsHide:true});await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();return true;
}
