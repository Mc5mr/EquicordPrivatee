/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';
const forbidden=/token|password|secret|api.?key|webhook|authorization|cookie|session/i;
const excluded=/^(Mc5mrVoiceCards|VoiceCards|SpatialAudio|StereoInstaller|ProdHallowStereo|StereoMic|Mc5mrUpdates|MassDM|TokenImporter|tokenImporter|FakeVoiceCore|FakeMute|FakeDeaf|FakeMuteDeaf|FakeCamera)$/i;
const originalGlobalKeys=['notifyAboutUpdates','autoUpdate','useQuickCss','themeLinks','enabledThemes','notifications','transparent','frameless','winCtrlQ','disableMinSize','winNativeTitleBar','minimizeToTray'];
const restoredGlobalKeys=['autoUpdateNotification','disableBackgroundOptimization','eagerPatches','enabledThemeLinks','enableOnlineThemes','pinnedThemes','themeNames','themeActivationModes','enableReactDevtools','mainWindowFrameless','noRoundCorners','macosVibrancyStyle','windowsMaterial','nativeTitleBar','uiElements'];
const globalKeys=[...originalGlobalKeys,...restoredGlobalKeys];
function regular(file,max){try{const s=fs.lstatSync(file);return s.isFile()&&!s.isSymbolicLink()&&s.size<=max;}catch{return false;}}
function sanitize(value,depth=0){if(depth>15)return undefined;if(Array.isArray(value))return value.slice(0,1000).map(x=>sanitize(x,depth+1));if(value&&typeof value==='object'){const result=Object.create(null);for(const [key,entry]of Object.entries(value)){if(key==='__proto__'||key==='prototype'||key==='constructor'||forbidden.test(key))continue;result[key]=sanitize(entry,depth+1);}return result;}return typeof value==='string'?value.slice(0,100000):value;}
export function filterLegacySettings(input,pluginNames=[]){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid settings');
 const output=Object.create(null);for(const key of globalKeys)if(Object.hasOwn(input,key))output[key]=sanitize(input[key]);
 output.autoUpdate=false;
 if(Array.isArray(output.themeLinks))output.themeLinks=output.themeLinks.filter(x=>typeof x==='string'&&x.startsWith('https://')).slice(0,100);
 const allowed=new Set(pluginNames);output.plugins=Object.create(null);
 for(const [name,value]of Object.entries(input.plugins??{})){if(!allowed.has(name)||excluded.test(name)||!value||typeof value!=='object'||Array.isArray(value))continue;output.plugins[name]=sanitize(value);}
 return output;
}
export function migrateLegacySettings({appData,target,pluginNames=[]}){
 const destination=path.join(target,'settings','settings.json'),marker=path.join(target,'migration-v160.json');
 if(fs.existsSync(destination))return mergeRestoredSettings({appData,target,pluginNames});
 if(fs.existsSync(marker))return {skipped:true};
 const roots=['Equicord','Vencord','Equibop','Vesktop'],candidates=roots.map(name=>({name,file:path.join(appData,name,'settings','settings.json')})).filter(x=>regular(x.file,2*1024*1024)).sort((a,b)=>fs.statSync(b.file).mtimeMs-fs.statSync(a.file).mtimeMs);
 if(!candidates.length)return {skipped:true};
 const source=candidates[0],settings=filterLegacySettings(JSON.parse(fs.readFileSync(source.file,'utf8')),pluginNames);
 fs.mkdirSync(path.dirname(destination),{recursive:true});
 // Exclusive creation prevents overwriting data created by another launch.
 fs.writeFileSync(destination,JSON.stringify(settings,null,2),{flag:'wx',mode:0o600});
 const report={version:160,source:source.name,plugins:Object.keys(settings.plugins).length,copiedCss:0};
 const sourceDir=path.dirname(source.file),quick=path.join(sourceDir,'quickCss.css');
 if(regular(quick,1024*1024)){const to=path.join(target,'settings','quickCss.css');if(!fs.existsSync(to)){fs.copyFileSync(quick,to,fs.constants.COPYFILE_EXCL);report.copiedCss++;}}
 const themes=path.join(appData,source.name,'themes'),themeDest=path.join(target,'themes');let total=0;
 try{if(!fs.lstatSync(themes).isSymbolicLink())for(const name of fs.readdirSync(themes).filter(x=>x.endsWith('.css')).slice(0,50)){const from=path.join(themes,name);if(!regular(from,1024*1024))continue;const n=fs.statSync(from).size;if(total+n>10*1024*1024)break;total+=n;fs.mkdirSync(themeDest,{recursive:true});const to=path.join(themeDest,name);if(!fs.existsSync(to)){fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);report.copiedCss++;}}}catch{}
 fs.writeFileSync(marker,JSON.stringify(report,null,2),{flag:'wx',mode:0o600});return report;
}


/** Merge only previously absent plugin entries. Credentials and existing user choices never migrate over. */
export function mergeRestoredSettings({appData,target,pluginNames=[]}){
 const destination=path.join(target,'settings','settings.json');
 if(!regular(destination,2*1024*1024))return {skipped:true};
 const before=fs.readFileSync(destination,'utf8'),current=JSON.parse(before);
 if(!current||typeof current!=='object'||Array.isArray(current)||current.plugins&&typeof current.plugins!=='object')return {skipped:true};
 const candidates=['Equicord','Vencord','Equibop','Vesktop'].map(name=>({name,file:path.join(appData,name,'settings','settings.json')})).filter(x=>regular(x.file,2*1024*1024)).sort((a,b)=>fs.statSync(b.file).mtimeMs-fs.statSync(a.file).mtimeMs);
 let added=0,globals=0,source='';const rootKeysCopied=new Set();const restoreGlobals=!fs.existsSync(path.join(target,'migration-v161-restored.json'));
 current.plugins??={};
 for(const candidate of candidates){
  const filtered=filterLegacySettings(JSON.parse(fs.readFileSync(candidate.file,'utf8')),pluginNames),incoming=filtered.plugins;
  if(restoreGlobals)for(const key of restoredGlobalKeys)if(!rootKeysCopied.has(key)&&Object.hasOwn(filtered,key)){rootKeysCopied.add(key);current[key]=filtered[key];globals++;source||=candidate.name;}
  for(const [name,settings]of Object.entries(incoming)){
   if(Object.hasOwn(current.plugins,name))continue;
   Object.defineProperty(current.plugins,name,{value:settings,enumerable:true,writable:true,configurable:true});added++;source||=candidate.name;
  }
 }
 if(!added&&!globals)return {skipped:true};
 // Abort if another process saved preferences while we inspected the old profile.
 if(fs.readFileSync(destination,'utf8')!==before)return {skipped:true};
 const tmp=destination+'.migration-'+process.pid;
 fs.writeFileSync(tmp,JSON.stringify(current,null,2),{flag:'wx',mode:0o600});
 try{
  if(fs.readFileSync(destination,'utf8')!==before){fs.unlinkSync(tmp);return {skipped:true};}
  fs.renameSync(tmp,destination);
 }catch(error){try{fs.unlinkSync(tmp);}catch{}throw error;}
 const report={version:161,source,plugins:added,globals,copiedCss:0};
 fs.writeFileSync(path.join(target,'migration-v161-restored.json'),JSON.stringify(report,null,2),{mode:0o600});
 return report;
}
