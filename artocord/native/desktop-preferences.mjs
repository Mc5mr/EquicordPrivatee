/* SPDX-License-Identifier: GPL-3.0-or-later */
import {platforms} from './local-platform.mjs';
import {voicePreference} from './first-voice.mjs';
import fs from 'node:fs';import path from 'node:path';import {randomUUID}from 'node:crypto';
export const desktopDefaults=Object.freeze({nativeHistory:true,rawMicrophone:false,disableNoiseFilter:true,stereoMicrophone:true,localPlatform:'Off',hardwareAcceleration:true,hardwareVideoAcceleration:true,hardwareVideoEncoding:true,nativeTitleBar:false,staticTitle:false,enableMenu:false,enableShadow:true,enableRoundedCorners:true,tray:true,minimizeToTray:true,clickTrayToShowHide:false,disableMinSize:false,disableSmoothScroll:false,enableTaskbarFlashing:true,appBadge:true,middleClickAutoscroll:false,autoStartMinimized:false,transparencyOption:'none',webRTCIPHandlingPolicy:'default'});
const enums={localPlatform:platforms,transparencyOption:['none','mica','acrylic','tabbed'],webRTCIPHandlingPolicy:['default','default_public_interface_only','default_public_and_private_interfaces','disable_non_proxied_udp']};
function read(file){try{const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>256000)return;const value=JSON.parse(fs.readFileSync(file,'utf8'));return value&&typeof value==='object'&&!Array.isArray(value)?value:undefined;}catch{}}
// Normal message loading is the only supported mode. Do not restore a legacy false value.
function valid(key,value){if(key==='nativeHistory')return value===true;return Object.hasOwn(desktopDefaults,key)&&(typeof desktopDefaults[key]==='boolean'?typeof value==='boolean':enums[key].includes(value));}
export function desktopPreferences({profile,appData,channel}){
 const file=path.join(profile,'artocord-settings.json');let saved=read(file),migrated=false;
 if(!saved){const names=channel==='second'?['artocord-desktop','artocord','Equibop','Vesktop']:['artocord','Equibop','Vesktop'];for(const name of names){saved=read(path.join(appData,name,name==='artocord-desktop'?'artocord-settings.json':'settings.json'));if(saved){migrated=true;break;}}}
 const purify=voicePreference(profile)==='purify';
 let values={...desktopDefaults};for(const[key,value]of Object.entries(saved??{}))if(valid(key,value)&&!(migrated&&['rawMicrophone','disableNoiseFilter','stereoMicrophone','localPlatform'].includes(key)))values[key]=value;
 const write=()=>{fs.mkdirSync(profile,{recursive:true});const temporary=file+'.'+randomUUID()+'.tmp';fs.writeFileSync(temporary,JSON.stringify(values,null,2),{flag:'wx',mode:0o600});fs.renameSync(temporary,file);};if(migrated||saved?.nativeHistory===false)write();
 // A legacy choice does not prove that a voice module is present.
 const effective=()=>({...values});
 return{file,purify,read:effective,set(patch){if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).length>Object.keys(desktopDefaults).length)throw Error('إعدادات التطبيق غير صالحة.');for(const[key,value]of Object.entries(patch))if(!valid(key,value))throw Error('خيار غير صالح: '+key);values={...values,...patch};write();return effective();}};
}
