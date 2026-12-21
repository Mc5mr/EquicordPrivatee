/* SPDX-License-Identifier: GPL-3.0-or-later */
import {stereoControl} from './stereo.mjs';
import {microphoneControl} from './raw-input.mjs';
import voiceHub from './voice-hub/index';
import {restoreSettingsLayout}from './settings-layout.mjs';
import {DesktopSettings,StereoInstaller}from './desktop-settings';
declare const e1n:any;declare const m0:Promise<void>;declare const ei:any;
const __acPlugins=e1n.Plugins.plugins,__acCommon=e1n.Webpack.Common;
import {isolatePluginDefaults} from './migration.mjs';
import {useNativeHistory} from './message-compat.mjs';
import {removeRetiredPlugins} from './retired-plugins.mjs';
const __acOriginalPlugins=Object.keys(__acPlugins);
const __acRetiredPlugins=removeRetiredPlugins(__acPlugins);
useNativeHistory(__acPlugins,true);
import radar from "./radar";
import {installCredits} from "./community/credits";
__acPlugins.UserRadar=radar;
ei.UserRadar={folderName:"UserRadar",userPlugin:true};
__acPlugins.FriendsInVoice=voiceHub;
ei.FriendsInVoice={folderName:'FriendsInVoice',userPlugin:true};
import {creditShared,shared,sharedPanel} from "./community/shared";
import {suite} from "./suite/index.mjs";
import {community} from "./community";
const __extras=[...suite(e1n),...community];
for(const plugin of __extras){if(__acPlugins[plugin.name])throw Error("Duplicate "+plugin.name);__acPlugins[plugin.name]=plugin;ei[plugin.name]={folderName:plugin.name,userPlugin:true};}
creditShared(__acPlugins);
import {installShortcuts} from "./community/shortcuts";
installShortcuts(e1n,__acPlugins);
declare const mc:any,me:any,Ie:any;
installCredits(e1n,shared.map(row=>row[1]),mc,(render:any)=>me(render),(props:any)=>__acCommon.React.createElement(Ie,props));
Object.defineProperty(window,'__ARTOCORD_PLUGIN_RESTORATION',{value:Object.freeze({baseVersion:158,original:Object.freeze(__acOriginalPlugins),metadata:Object.freeze([...__acOriginalPlugins,"FriendsInVoice",...__extras.map(p=>p.name)].map(name=>({name,folder:typeof ei==='object'?ei[name]?.folderName??'':'',userPlugin:typeof ei==='object'?!!ei[name]?.userPlugin:false}))),removed:Object.freeze(__acRetiredPlugins)}),writable:false,configurable:false});
let __acReact:any,__acReady=false;
m0.then(()=>{__acReact=__acCommon.React;__acReady=!!__acReact;});
const __acApi=()=> (window as any).ArtocordNative;
const __acStores=()=>({
 MediaEngineStore:__acCommon.MediaEngineStore??e1n.Webpack.findStore?.('MediaEngineStore'),
 UserStore:__acCommon.UserStore,FluxDispatcher:__acCommon.FluxDispatcher
});
const __acMic=microphoneControl(__acStores),__acStereo=stereoControl(__acStores);
let __acRunning=false;
const __acCleanup:Array<()=>void>=[];
function __acAccount(){return __acCommon.UserStore?.getCurrentUser()?.id;}
async function __acToggleProfiles(on:boolean){
 const id=__acAccount();
 if(!id)throw Error('سجّل الدخول أولًا.');
 const plugins=on?JSON.parse(JSON.stringify(__acLive??{})):undefined;
 const changed=await __acApi().selectProfile(id,on?'enable':'disable',plugins);
 if(changed)location.reload();
}
function __acObserveAccount(){
 const api=__acApi(),store=__acCommon.UserStore;
 if(!store?.addChangeListener||!api?.selectProfile)return;
 let last='',timer:any,closed=false;
 const changed=()=>{
  const id=__acAccount();
  if(!id||last===id)return;
  last=id;
  clearTimeout(timer);
  timer=setTimeout(async()=>{
   if(closed||__acAccount()!==id){last='';return;}
   try{if(await api.selectProfile(id,'switch')&&!closed)location.reload();}
   catch{last='';console.warn('KyveCord could not select plugin settings');}
  },250);
 };
 store.addChangeListener(changed);
 __acCleanup.push(()=>{closed=true;clearTimeout(timer);store.removeChangeListener(changed);});
 changed();
}
const __acTitles:any={idle:"جاهز للتحقق",checking:"جارٍ التحقق",available:"تحديث متاح",downloading:"جارٍ التحميل",ready:"جاهز للتثبيت",installing:"جارٍ التثبيت",current:"أنت على آخر إصدار",unpublished:"التحديث لم ينشر بعد",error:"تعذر التحديث"};
function __acPanel(){
 if(!__acReady)return null;
 const React=__acReact,api=__acApi(),h=React.createElement;
 const [state,setState]=React.useState({state:"idle",currentVersion:"186.0.0"} as any);
 const [companion,setCompanion]=React.useState({state:"idle",name:"kyvecord"} as any);
 const [host,setHost]=React.useState({available:false,version:""});
 const [message,setMessage]=React.useState("");
 React.useEffect(()=>{
  if(!api)return;
  void api.updateState().then(setState).catch((e:any)=>setMessage(e.message));
  void api.companionState().then(setCompanion).catch(()=>{});
  void api.discordUpdate().then(setHost).catch(()=>{});
  const offHost=api.onDiscordUpdate(setHost);
  const off=api.onUpdate(setState),offCompanion=api.onCompanion(setCompanion);
  return()=>{off();offCompanion();offHost();};
 },[]);
 const run=async(action:string,second=false)=>{
  try{setMessage("");const value=await api[action]();if(value&&typeof value==='object')(second?setCompanion:setState)(value);}
  catch(e:any){setMessage(e.message);}
 };
 const busy=["checking","downloading","installing"].includes(state.state);
 const otherBusy=["checking","downloading","installing"].includes(companion.state);
 const canUpdate=state.state==="available"||state.state==="ready";
 const button=(title:string,action:string,primary=false,second=false,disabled=false)=>
  h("button",{type:"button",disabled,className:"ac-native-button"+(primary?" ac-primary":""),onClick:()=>void run(action,second)},title);
 const status=__acTitles[state.state]||state.state;
 const main=state.channel!=="second";
 const mark=(primary:boolean)=>h("img",{src:"artocord://static/"+(primary?"stable":"second")+".png",width:44,height:44,alt:"",className:"ac-channel-icon",onError:(e:any)=>{e.currentTarget.hidden=true;}});
 const otherAction=companion.state==="ready"?button(main?"تثبيت الثانية":"تثبيت الرئيسية","installCompanion",true,true)
  :companion.state==="available"?button("تحميل "+companion.latestVersion,"downloadCompanion",true,true)
  :button(otherBusy?__acTitles[companion.state]:"التحقق من التحديثات","checkCompanion",false,true,otherBusy);
 return h("section",{className:"ac-native-updater ac-update-page",dir:"rtl"},
  h("div",{className:"ac-channel-heading"},mark(main),
   h("div",null,h("h2",{dir:"ltr"},"kyvecord"),
    h("p",{className:"ac-native-muted"},main?"الرئيسية · ":"الثانية · ",h("bdi",null,state.currentVersion))),
   h("span",{role:"status",className:"ac-status-tag","data-state":state.state},status)),
  h("div",{className:"ac-release"},
   h("h3",null,canUpdate?"جاهز للتحديث إلى ":state.state==="current"?"وش تغيّر في ":"آخر إصدار ",h("bdi",null,state.latestVersion||"—")),
   state.notes?h("p",{className:"ac-native-notes"},state.notes):h("p",{className:"ac-native-muted"},"من هنا تحدّث التطبيق والبلوقنات مع بعض."),
   state.state==="downloading"?h("progress",{max:100,value:state.progress||0}):null,
   state.error||message?h("p",{role:"alert"},message||state.error):null,
   h("div",{className:"ac-native-actions"},
    canUpdate?button(state.state==="ready"?"تثبيت وإعادة التشغيل":"تحديث وإعادة التشغيل","applyUpdate",true):null,
    button(busy?status:"التحقق من التحديثات","checkUpdate",!canUpdate,false,busy)),
   canUpdate?h("p",{className:"ac-native-muted"},"بيُعاد تشغيل هذي النسخة فقط. حسابك وتفعيلك يبقون محفوظين."):null),
  host.available?h("div",{className:"ac-release"},
   h("h3",null,"تحديث Discord جاهز · ",h("bdi",null,host.version)),
   h("p",{className:"ac-native-muted"},"إذا كنت في مكالمة، انتظر لين تخلصها."),
   button("إعادة التشغيل","applyDiscordUpdate",false,false,busy)):null,
  h("div",{className:"ac-native-companion"},
   h("div",{className:"ac-channel-heading"},mark(!main),h("div",null,h("h3",{dir:"ltr"},companion.name),
    h("p",{className:"ac-native-muted"},main?"الثانية · ":"الرئيسية · ",companion.installed?companion.installedVersion:"بنفس اشتراكك"))),
   h("p",null,"نفس البلوقنات، ولكل نسخة حسابها وإعداداتها."),
   companion.state==="downloading"?h("progress",{max:100,value:companion.progress||0}):null,
   companion.error?h("p",{role:"alert"},companion.error):null,
   companion.installed&&companion.state==="available"?h("p",{className:"ac-native-muted"},"اقفل هالنسخة قبل تثبيت تحديثها."):null,
   companion.state==="current"?h("p",{role:"status"},"النسخة محدّثة."):null,
   h("div",{className:"ac-native-actions"},companion.installed?button("فتح النسخة","openCompanion",false,true,otherBusy):null,otherAction))
 );
}
function __acDesktopPanel(){return __acReady?__acReact.createElement(DesktopSettings,{React:__acReact,api:__acApi(),toggleProfiles:__acToggleProfiles,mic:__acMic,stereo:__acStereo}):null;}
function __acIcon(props:any){return __acReact?.createElement("svg",{...props,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8},__acReact.createElement("path",{d:"M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M18 17a7 7 0 0 1-12 1l-2-3"}));}
const __acPrior=__acPlugins.Mc5mrUpdates;
__acPlugins.Mc5mrUpdates={
 ...(__acPrior??{}),name:"Mc5mrUpdates",required:true,enabledByDefault:true,hidden:true,description:"kyvecord application and plugin updates.",dependencies:["Settings"],
 settingsAboutComponent:__acPanel,
 start(){
  if(__acRunning)return;
  __acRunning=true;
  void m0.then(()=>{
   if(__acRunning&&!location.pathname.startsWith('/popout'))
   {
    __acObserveAccount();
    const saved=__acApi()?.desktopSettings();
    void __acStereo.initialize(saved);
    void __acMic.initialize(()=>saved);
   }
  });
  const settings=__acPlugins.Settings;if(!settings)return;
  settings.customEntries??=[];
  if(!settings.customEntries.some((v:any)=>v.key==="kyve_shared"))settings.customEntries.push({key:"kyve_shared",title:"الإضافات المشتركة",Icon:__acIcon,Component:()=>sharedPanel(__acCommon.React,__acPlugins)});
  const entry={key:"artocord_updater",title:"Updater",Component:__acPanel,Icon:__acIcon},desktop={key:"artocord_settings",title:"kyvecord Settings",Component:__acDesktopPanel,Icon:__acIcon};
  if(typeof settings.buildLayout==="function"){
   const original=settings.buildLayout;settings.buildLayout=function(...args:any[]){
    const layout=original.apply(this,args);if(!Array.isArray(layout))return layout;
    const section=layout.find((value:any)=>value?.key==="equicord_section");
    if(section&&!section.__artocord){section.__artocord=true;const build=section.buildLayout;section.buildLayout=()=>{const list=build();return restoreSettingsLayout(list,settings.buildEntry(entry),settings.buildEntry(desktop));};}
    return layout;
   };
  }else{settings.customEntries??=[];if(!settings.customEntries.some((value:any)=>value.key===entry.key))settings.customEntries.push(entry);if(!settings.customEntries.some((value:any)=>value.key===desktop.key))settings.customEntries.push(desktop);}
  const api=__acApi();
  if(api?.onDiscordUpdate)__acCleanup.push(api.onDiscordUpdate((state:any)=>{if(state.available)try{e1n.Api.Notifications.showNotification({title:"kyvecord",body:"تحديث Discord جاهز. يشتغل مع الفتحة الجاية.",onClick:()=>api.openUpdater()});}catch{}}));
  if(api?.onUpdate)__acCleanup.push(api.onUpdate((state:any)=>{if(state.state==="available")try{e1n.Api.Notifications.showNotification({title:"kyvecord",body:"يتوفر تحديث "+state.latestVersion,onClick:()=>api.openUpdater()});}catch{}}));
 },
 stop(){__acRunning=false;for(const off of __acCleanup.splice(0))try{off();}catch{}__acStereo.enable(false);__acMic.enable(false);}
};

// Execute before core init. Do not pass any settings across profile boundaries.
const __acLive=e1n.Api?.Settings?.SettingsStore?.plain?.plugins;
const __acLocal=__acLive ? (window as any).VencordNative?.settings?.get?.()?.plugins : undefined;
isolatePluginDefaults(__acPlugins,__acLocal,__acLive);

// Reuse the existing StereoInstaller navigation slot, including direct links.
const installerPlugin=__acPlugins.ProdHallowStereo;
if(installerPlugin){
 const before=installerPlugin.start;
 installerPlugin.start=function(...args:any[]){
  const result=before?.apply(this,args);
  const entry=__acPlugins.Settings.customEntries?.find((e:any)=>e.key==="mc5mr_stereo_installer");
  if(entry){
   entry.title="Stereo Installer";
   entry.Component=()=>__acReady?__acReact.createElement(StereoInstaller,{React:__acReact,api:__acApi()}):null;
  }
  return result;
 };
}
