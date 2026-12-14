/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {createRequire}from 'node:module';import {spawn}from 'node:child_process';import {once}from 'node:events';
const desktop=path.resolve(process.argv[2]??'desktop'),core=path.resolve(process.argv[3]??'client'),require=createRequire(path.join(desktop,'package.json')),build=require('esbuild').build,tmp=path.join(desktop,'.artocord-controls-smoke');
fs.mkdirSync(tmp,{recursive:true});
const dock=path.join(core,'src/userplugins/UserAreaTweaks.desktop'),stereo=path.join(core,'src/userplugins/StereoInstaller.desktop');
const shims={
 '@api/PluginManager':'export const isPluginEnabled=()=>true;',
 '@api/Settings':`import React from "react";const listeners=new Set();export const useSettings=()=>({});export function definePluginSettings(def){const store=new Proxy(Object.fromEntries(Object.entries(def).map(([k,v])=>[k,v.default])),{set(t,k,v){t[k]=v;for(const f of listeners)f();return true;}});return {store,use(){React.useSyncExternalStore(f=>{listeners.add(f);return()=>listeners.delete(f);},()=>JSON.stringify(store));return store;}};}`,
 '@api/UserArea':`import React from "react";export const UserAreaButton=({icon,tooltipText,...props})=><button title={tooltipText} {...props}>{icon}</button>;`,
 '@components/ErrorBoundary':'export default Object.assign(({children})=>children,{wrap:C=>C});',
 '@components/Icons':`import React from "react";export const Microphone=props=><svg {...props}><path d="M12 2v14"/></svg>;`,
 '@plugins/betterMicrophone.desktop/modals':'export const openMicrophoneSettingsModal=()=>{window.openedMicrophone=(window.openedMicrophone??0)+1;};',
 '@plugins/betterScreenshare.desktop/modals':'export const openScreenshareModal=()=>{window.openedScreenshare=(window.openedScreenshare??0)+1;};',
 '@plugins/philsPluginLibrary':`import React from "react";export const MicrophoneSettingsIcon=()=><svg aria-label="Microphone settings"/>;export const ScreenshareSettingsIcon=()=><svg aria-label="Screenshare settings"/>;`,
 '@plugins/_core/settings':'export default {customEntries:[],customSections:[]};',
 '@utils/css':'export const classNameFactory=prefix=>suffix=>prefix+suffix;',
 '@utils/misc':'export const classes=(...names)=>names.filter(Boolean).join(" ");',
 '@utils/types':'export default p=>p;export const OptionType={BOOLEAN:3,STRING:0};',
 '@webpack':'export const findCssClassesLazy=()=>({actionButtons:"voice-actions",button:"voice-button",buttonColor:"voice-color"});',
 '@webpack/common':'export {default as React}from "react";',
 '../FakeMute.desktop':'export default {name:"FakeMute"};',
 '../FakeDeaf.desktop':'export default {name:"FakeDeaf"};',
 '../FakeMuteDeaf.desktop':'export default {name:"FakeMuteDeaf"};',
 '../FakeCamera.desktop':'export default {name:"FakeCamera"};',
 '../FakeVoiceCore.desktop':`import React from "react";export const ModeButton=({label,disabled,className})=><button aria-label={label} disabled={disabled} className={className}>{label}</button>;`
};
const entry=`import React from "react";import {createRoot}from "react-dom/client";import Dock from ${JSON.stringify(path.join(dock,'index.tsx'))};import Stereo from ${JSON.stringify(path.join(stereo,'index.tsx'))};const styles=document.createElement("style");styles.textContent=${JSON.stringify(fs.readFileSync(path.join(dock,'styles.css'),'utf8')+'\n'+fs.readFileSync(path.join(stereo,'style.css'),'utf8'))};document.head.append(styles);Stereo.start();const Panel=Stereo.settingsAboutComponent;const root=createRoot(document.getElementById("root"));root.render(<><div style={{width:390}}>{Dock.userAreaButton.render()}</div><Panel/></>);`;
const bundled=await build({stdin:{contents:entry,loader:'tsx',resolveDir:tmp},bundle:true,write:false,format:'iife',platform:'browser',jsx:'transform',jsxFactory:'React.createElement',jsxFragment:'React.Fragment',nodePaths:[path.join(desktop,'node_modules'),path.join(core,'node_modules')],plugins:[{name:'fixture-host',setup(b){
 b.onResolve({filter:/.*/},a=>{if(a.path in shims)return {path:a.path,namespace:'shim'};if(a.path.endsWith('.css')||a.path.includes('.css?'))return {path:a.path,namespace:'css'};});
 b.onLoad({filter:/.*/,namespace:'shim'},a=>({contents:shims[a.path],loader:'tsx',resolveDir:tmp}));
 b.onLoad({filter:/.*/,namespace:'css'},()=>({contents:'export default "";',loader:'js'}));
}}]});
fs.writeFileSync(path.join(tmp,'ui.js'),bundled.outputFiles[0].text);
fs.copyFileSync(new URL('../tests/controls-smoke.cjs',import.meta.url),path.join(tmp,'main.cjs'));
const child=spawn(require('electron'),[path.join(tmp,'main.cjs')],{env:{...process.env,ARTOCORD_CONTROLS_BUNDLE:path.join(tmp,'ui.js')},stdio:'inherit',windowsHide:true});
const [exit]=await once(child,'exit');if(exit!==0)throw Error('Original controls UI smoke failed: '+exit);
