/* SPDX-License-Identifier: GPL-3.0-or-later */
import {app,BrowserWindow,protocol,net}from 'electron';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL}from 'node:url';
import {pinProfile,prepareProfile,attachSessionLifecycle} from './session-lifecycle.mjs';
import {windowShown} from './launch-recovery.mjs';
import {markHost} from './startup-update.mjs';
import {prepareSettings} from './boot-settings.mjs';
import {channelInfo,channelPaths}from './channels.mjs';import {restoreNativeSettings}from './migration.mjs';
import {rememberRunningHost,keepManagedLaunchers}from './host-manager.mjs';
import {retainNativeUpdates}from './host-updates.mjs';
import {installDesktopControls}from './desktop-controls.mjs';
export function startNative({coreDirectory,channel,version,startOriginal}){
 const selected=channelInfo(channel),appData=app.getPath('appData'),localAppData=process.env.LOCALAPPDATA??path.join(appData,'..','Local'),paths=channelPaths({appData,localAppData,channel});
 try{prepareProfile(paths,channel);}catch{require('electron').dialog.showErrorBox('kyvecord','تعذّر فتح مجلد حسابك المعتاد. تأكد إن قرص البيانات متصل وفيه مساحة، وافتح النسخة من اختصارها.');app.exit(1);return;}
 app.setName(selected.name);pinProfile(app,paths.profile);app.setAppUserModelId?.(selected.appId);
 process.env.EQUICORD_USER_DATA_DIR=paths.profile;process.env.DISCORD_USER_DATA_DIR=paths.profile;process.env.DATA_DIR=paths.profile;
 globalThis.__ARTOCORD_NATIVE={channel,version,profileDirectory:paths.profile,licenseDirectory:paths.license,runtimeRoot:paths.runtime,legacyActivation:channel==='stable'?path.join(appData,'artocord/activation.json'):undefined};
 const originalSetPath=app.setPath.bind(app);app.setPath=(name,value)=>originalSetPath(name,['userData','sessionData'].includes(name)?paths.profile:value);
 const originalSetName=app.setName.bind(app);app.setName=()=>originalSetName(selected.name);
 const originalModel=app.setAppUserModelId?.bind(app);if(originalModel)app.setAppUserModelId=()=>originalModel(selected.appId);
 if(!app.requestSingleInstanceLock()){app.quit();return;}
 markHost(app,paths.runtime);
 try{rememberRunningHost(paths.runtime,channel,process.execPath);}catch(error){console.warn('Host record',error.code);}
 globalThis.__KYVE_FLUSH=attachSessionLifecycle({app,powerMonitor:require('electron').powerMonitor});
 // Release the lock while quitting, before the vendor updater starts the
 // next process. Without this the new host can be treated as a second click.
 app.once('will-quit',()=>{if(app.hasSingleInstanceLock())app.releaseSingleInstanceLock();});
 const originalLock=app.requestSingleInstanceLock.bind(app);app.requestSingleInstanceLock=data=>app.hasSingleInstanceLock()||originalLock(data);
 try{const catalog=JSON.parse(fs.readFileSync(path.join(coreDirectory,'artocord/plugins.json'),'utf8'));restoreNativeSettings({appData,target:paths.profile,channel,pluginNames:catalog});}catch(error){console.error('Settings restoration:',error.message);}
 try{prepareSettings(path.join(paths.profile,'settings/settings.json'));}
 catch(error){console.error('Settings startup',error.code);require('electron').dialog.showErrorBox('kyvecord','تعذّر حفظ الإعدادات. تأكد إن قرص البيانات متصل وفيه مساحة.');app.exit(1);return;}
 protocol.registerSchemesAsPrivileged([{scheme:'artocord',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
 try{globalThis.__ARTOCORD_DESKTOP=installDesktopControls({electron:require('electron'),profile:paths.profile,appData,channel,version,coreDirectory});}catch(error){console.error('Native bootstrap failure:',error.stack);app.exit(1);return;}
 const runtime=require(path.join(coreDirectory,'artocord/runtime.cjs')),pending=new Map(),windows=new Map();let unlocked=false,accountOpened=false;
 const retainHost=retainNativeUpdates({root:paths.runtime,channel,coreArchive:coreDirectory,onUpdate:runtime.hostReady});app.on('before-quit',retainHost);
 app.on('before-quit',()=>{try{keepManagedLaunchers(paths.runtime,channel,coreDirectory);}catch(error){console.error('artocord host update handoff:',error.message);}});
 const emit=app.emit;app.emit=function(name,...args){if(name==='window-all-closed'&&!accountOpened)return false;return emit.call(this,name,...args);};
 function reportWindow(win) {
  if (win.isDestroyed() || !win.isVisible())return;
  const contents=win.webContents;
  if(discordURL(contents.getURL())||contents.getURL().startsWith('artocord://static/license/'))windowShown(paths.runtime);
 }
 const accountReady=()=>{accountOpened=true;fs.writeFileSync(path.join(paths.runtime,'artocord-host-ready.json'),JSON.stringify({channel,hostVersion:app.getVersion()}));};
 const discordURL=value=>{try{return new URL(value).origin==='https://discord.com';}catch{return false;}};
 app.on('web-contents-created',(_event,contents)=>{
  const load=contents.loadURL.bind(contents);
  contents.loadURL=(url,options)=>{
   if(!discordURL(url))return load(url,options);if(runtime.isLicensed()){accountReady();return load(url,options);}
   return new Promise((resolve,reject)=>{const previous=pending.get(contents.id);previous?.resolve();pending.set(contents.id,{contents,url,options,load,resolve,reject});});
  };
  contents.on('will-navigate',(event,url)=>{if(discordURL(url)&&!runtime.isLicensed())event.preventDefault();});
  contents.once('destroyed',()=>{pending.get(contents.id)?.resolve();pending.delete(contents.id);});
 });
 app.on('browser-window-created',(_event,win)=>{
  win.on('show',()=>reportWindow(win));
  win.webContents.on('did-finish-load',()=>reportWindow(win));
  win.webContents.on('did-navigate-in-page',()=>reportWindow(win));
  const own=path.basename(win.webContents.getLastWebPreferences()?.preload??'')==='artocordPreload.js';if(own)return;
  const show=win.show.bind(win),inactive=win.showInactive.bind(win);windows.set(win.id,{win,show});
  win.once('closed',()=>windows.delete(win.id));win.show=()=>{if(runtime.isLicensed())show();};win.showInactive=()=>{if(runtime.isLicensed())inactive();};if(!runtime.isLicensed())win.hide();
 });
 app.on('second-instance',()=>{if(!runtime.isLicensed())runtime.showActivation();else globalThis.__ARTOCORD_DESKTOP?.showMainWindow();
  for (const w of BrowserWindow.getAllWindows()) if(w.isVisible()&&discordURL(w.webContents.getURL())){w.focus();break;}});
 const staticRoot=path.resolve(coreDirectory,'artocord/static');
 app.whenReady().then(async()=>{
  protocol.handle('artocord',request=>{const u=new URL(request.url);if(u.hostname!=='static')return new Response(null,{status:404});let file;try{file=path.resolve(staticRoot,'.'+decodeURIComponent(u.pathname));}catch{return new Response(null,{status:400});}if(!file.startsWith(staticRoot+path.sep)||!fs.existsSync(file))return new Response(null,{status:404});return net.fetch(pathToFileURL(file).href);});
  await runtime.startArtocord({onReady:async()=>{
   if(unlocked){app.relaunch();app.quit();return;}unlocked=true;
   for(const item of pending.values()){if(item.contents.isDestroyed()){item.resolve();continue;}accountReady();void item.load(item.url,item.options).then(item.resolve,item.reject);}pending.clear();
   for(const {win,show}of windows.values())if(!win.isDestroyed())show();
  }});
 }).catch(error=>{console.error('artocord native startup:',error.stack);app.exit(1);});
 // Discord must initialize its native protocols before ready. Its account page remains
 // deferred and hidden until the server has verified this device's subscription.
 try{startOriginal();}catch(error){console.error('Native bootstrap failure:',error.stack);throw error;}
 const {ipcMain}=require('electron');for(const name of ['VencordFetchUpdate','VencordApplyUpdate']){ipcMain.removeHandler(name);ipcMain.handle(name,()=>{throw Error('استخدم Updater داخل kyvecord لتحديث التطبيق والبلوقنات.');});}
}
