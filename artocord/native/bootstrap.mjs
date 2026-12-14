/* SPDX-License-Identifier: GPL-3.0-or-later */
import {app,BrowserWindow,protocol,net}from 'electron';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL}from 'node:url';
import {channelInfo,channelPaths}from './channels.mjs';import {restoreNativeSettings}from './migration.mjs';
export function startNative({coreDirectory,channel,version,startOriginal}){
 const selected=channelInfo(channel),appData=app.getPath('appData'),localAppData=process.env.LOCALAPPDATA??path.join(appData,'..','Local'),paths=channelPaths({appData,localAppData,channel});
 fs.mkdirSync(paths.profile,{recursive:true});app.setName(selected.name);app.setPath('userData',paths.profile);app.setPath('sessionData',paths.profile);app.setAppUserModelId?.(selected.appId);
 process.env.EQUICORD_USER_DATA_DIR=paths.profile;process.env.DISCORD_USER_DATA_DIR=paths.profile;process.env.DATA_DIR=paths.profile;
 globalThis.__ARTOCORD_NATIVE={channel,version,profileDirectory:paths.profile,licenseDirectory:paths.license,runtimeRoot:paths.runtime,legacyActivation:channel==='stable'?path.join(appData,'artocord/activation.json'):undefined};
 const originalSetPath=app.setPath.bind(app);app.setPath=(name,value)=>originalSetPath(name,['userData','sessionData'].includes(name)?paths.profile:value);
 const originalSetName=app.setName.bind(app);app.setName=()=>originalSetName(selected.name);
 const originalModel=app.setAppUserModelId?.bind(app);if(originalModel)app.setAppUserModelId=()=>originalModel(selected.appId);
 if(!app.requestSingleInstanceLock()){app.quit();return;}
 const originalLock=app.requestSingleInstanceLock.bind(app);app.requestSingleInstanceLock=data=>app.hasSingleInstanceLock()||originalLock(data);
 let booted=false,runtime;
 app.on('second-instance',()=>{if(!booted)runtime?.showActivation();});
 app.on('window-all-closed',()=>{if(!booted)app.quit();});
 const legacySchemes=JSON.parse(fs.readFileSync(path.join(coreDirectory,'artocord/native-schemes.json'),'utf8'));
 protocol.registerSchemesAsPrivileged([...new Map([...legacySchemes,{scheme:'artocord',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}].map(value=>[value.scheme,value])).values()]);
 app.on('browser-window-created',(_event,win)=>{
  win.webContents.on('page-title-updated',(event,title)=>{if(!title||title.startsWith(selected.name+' · '))return;event.preventDefault();win.setTitle(selected.name+' · '+title);});
  if(process.platform==='win32')try{win.setIcon(path.join(coreDirectory,'artocord/static/icon.ico'));}catch{}
 });
 app.whenReady().then(async()=>{
  const staticRoot=path.resolve(coreDirectory,'artocord/static');
  protocol.handle('artocord',request=>{
   const u=new URL(request.url);if(u.hostname!=='static')return new Response(null,{status:404});
   let file;try{file=path.resolve(staticRoot,'.'+decodeURIComponent(u.pathname));}catch{return new Response(null,{status:400});}
   if(!file.startsWith(staticRoot+path.sep)||!fs.existsSync(file))return new Response(null,{status:404});
   return net.fetch(pathToFileURL(file).href);
  });
  try{const catalog=JSON.parse(fs.readFileSync(path.join(coreDirectory,'artocord/plugins.json'),'utf8'));restoreNativeSettings({appData,target:paths.profile,channel,pluginNames:catalog});}catch(error){console.error('Settings restoration:',error.message);}
  // Native stock updates must never replace this signed, licensed application core.
  try{const file=path.join(paths.profile,'settings/settings.json');if(fs.existsSync(file)){const saved=JSON.parse(fs.readFileSync(file,'utf8'));if(saved.autoUpdate!==false){saved.autoUpdate=false;fs.writeFileSync(file,JSON.stringify(saved,null,2));}}}catch{}
  runtime=require(path.join(coreDirectory,'artocord/runtime.cjs'));
  await runtime.startArtocord({onReady:async()=>{
   if(booted){app.relaunch();app.quit();return;}
   booted=true;
   const late=(name,listener)=>{if(name==='ready'&&app.isReady()){queueMicrotask(()=>listener.call(app));return true;}return false;};
   const on=app.on,once=app.once;app.on=function(name,listener){return late(name,listener)?this:on.call(this,name,listener);};app.once=function(name,listener){return late(name,listener)?this:once.call(this,name,listener);};
   try{startOriginal();}catch(error){console.error('Native bootstrap failure:',error.stack);throw error;}
   const {ipcMain}=require('electron');
   for(const name of ['VencordFetchUpdate','VencordApplyUpdate']){ipcMain.removeHandler(name);ipcMain.handle(name,()=>{throw Error('استخدم Updater داخل artocord لتحديث التطبيق والبلوقنات.');});}
  }});
 }).catch(error=>{console.error('artocord native startup:',error.stack);app.exit(1);});
}
