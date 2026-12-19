/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {createRequire}from 'node:module';
const require=createRequire(path.resolve('artocord-desktop-controls.cjs'));import {desktopPreferences}from './desktop-preferences.mjs';import {channelInfo}from './channels.mjs';import {installedCompanion}from './companion.mjs';
const restartKeys=new Set(['nativeHistory','hardwareAcceleration','hardwareVideoAcceleration','hardwareVideoEncoding','nativeTitleBar','enableRoundedCorners','tray','disableSmoothScroll','middleClickAutoscroll']);
export function installDesktopControls({electron,profile,appData,channel,version,coreDirectory}){
 const {app}=electron,info=channelInfo(channel),preferences=desktopPreferences({profile,appData,channel}),initial=preferences.read(),windows=new Map();let quitting=false,mainId,needsRestart=false;
 const icon=path.join(profile,'native','icon-'+version+'.ico');fs.mkdirSync(path.dirname(icon),{recursive:true});const bytes=fs.readFileSync(path.join(coreDirectory,'artocord/static/icon.ico'));if(!fs.existsSync(icon)||!fs.readFileSync(icon).equals(bytes))fs.writeFileSync(icon,bytes);
 const installed=installedCompanion(channel,coreDirectory,version),identity={appId:info.appId,appIconPath:icon,appIconIndex:0,...(installed?{relaunchCommand:'"'+installed.exe+'"',relaunchDisplayName:info.name}:{})};
 const mainWindow=()=>windows.get(mainId)?.win;
 // Keep the two login entries separate even though both display names match.
 const login={name:info.appId,path:installed?.exe,args:['--start-minimized']};
 if(!initial.hardwareAcceleration)app.disableHardwareAcceleration();if(!initial.hardwareVideoAcceleration)app.commandLine.appendSwitch('disable-accelerated-video-decode');if(!initial.hardwareVideoEncoding)app.commandLine.appendSwitch('disable-accelerated-video-encode');if(initial.disableSmoothScroll)app.commandLine.appendSwitch('disable-smooth-scrolling');
 if(initial.middleClickAutoscroll){const flags=new Set(app.commandLine.getSwitchValue('enable-features').split(',').filter(Boolean));flags.add('MiddleClickAutoscroll');app.commandLine.appendSwitch('enable-features',[...flags].join(','));}
 const OriginalWindow=electron.BrowserWindow;
 class BrandedWindow extends OriginalWindow{constructor(options={}){super({...options,icon,title:info.name,frame:initial.nativeTitleBar,hasShadow:initial.enableShadow,roundedCorners:initial.enableRoundedCorners});}}
 Object.assign(BrandedWindow,OriginalWindow);Object.defineProperty(BrandedWindow,'name',{value:'BrowserWindow',configurable:true});
 function title(value){if(preferences.read().staticTitle)return info.name;const clean=String(value??'').replace(/^(?:artocord|kyvecord)(?: 2)?\s*[·-]\s*/i,'').replace(/^Discord\s*[·-]\s*|\s*[·-]\s*Discord$/gi,'').replace(/^Discord$/i,'').replace(/^\s*[-·]\s*|\s*[-·]\s*$/g,'').trim();return clean?info.name+' · '+clean:info.name;}
 function apply(record){const p=preferences.read(),{win}=record;if(win.isDestroyed())return;record.setIcon(icon);record.setAppDetails(identity);record.setTitle(title(record.pageTitle));win.setHasShadow(p.enableShadow);win.setAutoHideMenuBar(!p.enableMenu);win.setMenuBarVisibility(p.enableMenu);if(p.disableMinSize)record.setMinimum(1,1);else record.setMinimum(record.minimum[0],record.minimum[1]);try{win.setBackgroundMaterial(p.transparencyOption);}catch{}try{win.webContents.setWebRTCIPHandlingPolicy(p.webRTCIPHandlingPolicy);}catch{}if(!p.appBadge)record.overlay?.(null,'');}
 app.on('before-quit',()=>{quitting=true;});
 app.on('browser-window-created',(_event,win)=>{
  const record={win,setTitle:win.setTitle.bind(win),setIcon:win.setIcon.bind(win),setAppDetails:win.setAppDetails.bind(win),overlay:win.setOverlayIcon?.bind(win),setMinimum:win.setMinimumSize.bind(win),minimum:win.getMinimumSize(),pageTitle:win.getTitle()};windows.set(win.id,record);
  win.setMinimumSize=(width,height)=>{record.minimum=[width,height];return preferences.read().disableMinSize?record.setMinimum(1,1):record.setMinimum(width,height);};
  win.setTitle=value=>{record.pageTitle=value;return record.setTitle(title(value));};win.setIcon=()=>record.setIcon(icon);win.setAppDetails=options=>record.setAppDetails({...options,...identity});
  const flash=win.flashFrame.bind(win);win.flashFrame=value=>flash(preferences.read().enableTaskbarFlashing?value:false);if(record.overlay)win.setOverlayIcon=(image,description)=>record.overlay(preferences.read().appBadge?image:null,description);
  const refreshIcon=()=>{if(!win.isDestroyed()){record.setIcon(icon);record.setAppDetails(identity);}};
  win.once('ready-to-show',refreshIcon);
  win.webContents.on('did-finish-load',refreshIcon);
  win.on('restore',refreshIcon);
  win.on('show',refreshIcon);
  win.webContents.on('page-title-updated',(event,value)=>{event.preventDefault();win.setTitle(value);});
  win.webContents.on('did-navigate',(_event,url)=>{try{const u=new URL(url);if(!mainId&&u.origin==='https://discord.com'&&!u.pathname.startsWith('/popout')){mainId=win.id;if(process.argv.includes('--start-minimized')&&preferences.read().autoStartMinimized){if(preferences.read().tray)win.hide();else win.minimize();}}}catch{}});
  const emit=win.emit;win.emit=function(name,...args){if(name==='close'&&win.id===mainId&&!quitting){args[0]?.preventDefault();const p=preferences.read();if(p.tray&&p.minimizeToTray)win.hide();else app.quit();return true;}return emit.call(this,name,...args);};
  win.once('closed',()=>{windows.delete(win.id);if(mainId===win.id)mainId=undefined;});apply(record);
 });
 const OriginalTray=electron.Tray;
 class BrandedTray extends OriginalTray{constructor(){super(icon);const image=this.setImage.bind(this),tooltip=this.setToolTip.bind(this);this.setImage=()=>{if(!this.isDestroyed())image(icon);};this.setToolTip=()=>{if(!this.isDestroyed())tooltip(info.name);};for(const method of ['setContextMenu','setTitle','displayBalloon','popUpContextMenu','closeContextMenu'])if(typeof this[method]==='function'){const original=this[method].bind(this);this[method]=(...args)=>{if(!this.isDestroyed())return original(...args);};}this.setToolTip(info.name);if(!initial.tray)queueMicrotask(()=>this.destroy());}
  emit(name,...args){if(name==='click'){const win=mainWindow();if(win&&!win.isDestroyed()){if(preferences.read().clickTrayToShowHide&&win.isVisible())win.hide();else{if(win.isMinimized())win.restore();win.show();win.focus();}return true;}}return super.emit(name,...args);}}
 // Electron's original export getters are read-only. Replace the cache with
 // a plain export object, as the original Equicord injector does, so its later
 // preload wrapper can extend this window class without losing either layer.
 const electronModule=require.cache[require.resolve('electron')];if(!electronModule)throw Error('Electron module cache is unavailable');delete electronModule.exports;electronModule.exports={...electron,BrowserWindow:BrandedWindow,Tray:BrandedTray};
 const snapshot=()=>({purifySelected:preferences.purify,values:preferences.read(),restartRequired:needsRestart,name:info.name,channel,appId:info.appId,icon,autoStart:installed?app.getLoginItemSettings(login).openAtLogin:false});
 return{snapshot,historyMode:()=>initial.nativeHistory,showMainWindow(){const win=mainWindow();if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}},update(patch){const before=preferences.read(),values=preferences.set(patch);if(Object.keys(patch).some(key=>restartKeys.has(key)&&before[key]!==values[key]))needsRestart=true;for(const record of windows.values())apply(record);return snapshot();},setAutoStart(enabled){if(typeof enabled!=='boolean'||!installed)throw Error('ثبّت التطبيق أولًا لإدارة تشغيله مع ويندوز.');app.setLoginItemSettings({...login,openAtLogin:enabled});return snapshot();},restart(){app.relaunch(installed?{execPath:installed.exe,args:[]}:undefined);app.quit();},openFolder(){void electron.shell.openPath(profile);return true;},identity};
}
