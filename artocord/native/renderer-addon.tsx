/* SPDX-License-Identifier: GPL-3.0-or-later */
import voiceHub from './voice-hub/index';
import {restoreSettingsLayout}from './settings-layout.mjs';
import {DesktopSettings}from './desktop-settings';
declare const e1n:any;declare const m0:Promise<void>;declare const ei:any;
const __acPlugins=e1n.Plugins.plugins,__acCommon=e1n.Webpack.Common;
const __acOriginalPlugins=Object.keys(__acPlugins);
delete __acPlugins.Mc5mrVoiceCards;delete __acPlugins.VoiceCards;
__acPlugins.Mc5mrVoiceHub=voiceHub;
ei.Mc5mrVoiceHub={folderName:'Mc5mrVoiceHub',userPlugin:true};
Object.defineProperty(window,'__ARTOCORD_PLUGIN_RESTORATION',{value:Object.freeze({baseVersion:158,original:Object.freeze(__acOriginalPlugins),metadata:Object.freeze([...__acOriginalPlugins,"Mc5mrVoiceHub"].map(name=>({name,folder:typeof ei==='object'?ei[name]?.folderName??'':'',userPlugin:typeof ei==='object'?!!ei[name]?.userPlugin:false}))),removed:Object.freeze(__acOriginalPlugins.filter(name=>name==='Mc5mrVoiceCards'||name==='VoiceCards'))}),writable:false,configurable:false});
let __acReact:any,__acReady=false;
m0.then(()=>{__acReact=__acCommon.React;__acReady=!!__acReact;});
const __acApi=()=> (window as any).ArtocordNative;
const __acTitles:any={idle:"جاهز للتحقق",checking:"جارٍ التحقق",available:"تحديث متاح",downloading:"جارٍ التحميل",ready:"جاهز للتثبيت",installing:"جارٍ التثبيت",current:"أنت على آخر إصدار",unpublished:"التحديث لم ينشر بعد",error:"تعذر التحديث"};
function __acPanel(){
 if(!__acReady)return null;const React=__acReact,api=__acApi(),[state,setState]=React.useState({state:"idle",currentVersion:"166.0.0"} as any),[companion,setCompanion]=React.useState({state:"idle",name:"artocord 2"} as any),[message,setMessage]=React.useState("");
 React.useEffect(()=>{if(!api)return;void api.updateState().then(setState).catch((e:any)=>setMessage(e.message));void api.companionState().then(setCompanion).catch(()=>{});const off=api.onUpdate(setState),offCompanion=api.onCompanion(setCompanion);return()=>{off();offCompanion();};},[]);
 const run=async(action:string,second=false)=>{try{setMessage("");const value=await api[action]();if(value&&typeof value==='object')(second?setCompanion:setState)(value);}catch(e:any){setMessage(e.message);}};
 const busy=["checking","downloading","installing"].includes(state.state),secondBusy=["checking","downloading","installing"].includes(companion.state);
 const h=React.createElement,button=(title:string,action:string,disabled=false,second=false)=>h("button",{type:"button",disabled,className:"ac-native-button",onClick:()=>void run(action,second)},title);
 return h("section",{className:"ac-native-updater",dir:"rtl"},
  h("h2",null,"Updater"),
  h("p",{className:"ac-native-muted"},state.channel==="second"?"artocord 2":"artocord"),
  h("div",{className:"ac-native-versions"},h("span",null,"الإصدار المثبّت: ",h("strong",null,state.currentVersion)),h("span",null,"آخر إصدار: ",h("strong",null,state.latestVersion||"—"))),
  h("p",{role:"status"},__acTitles[state.state]||state.state),
  state.state==="downloading"?h("progress",{max:100,value:state.progress||0}):null,
  h("div",{className:"ac-native-actions"},button("التحقق من التحديثات","checkUpdate",busy),button(state.state==="ready"?"تثبيت وإعادة التشغيل":"تحديث وإعادة التشغيل","applyUpdate",!["available","ready"].includes(state.state))),
  state.notes?h("p",{className:"ac-native-notes"},state.notes):null,
  h("div",{className:"ac-native-companion"},h("h3",null,companion.name||"التطبيق الثاني"),h("p",null,"تطبيق مستقل بحساباته وإعداداته. نفس بلوقناتك واشتراك جهازك."),
   companion.installed?h("p",null,"مثبّت · ",companion.installedVersion):h("p",null,__acTitles[companion.state]||"جاهز للتحميل"),
   companion.state==="downloading"?h("progress",{max:100,value:companion.progress||0}):null,
   h("div",{className:"ac-native-actions"},companion.installed?button("فتح التطبيق الثاني","openCompanion",false,true):button("البحث عن التطبيق الثاني","checkCompanion",secondBusy,true),!companion.installed?button("تحميل التطبيق الثاني","downloadCompanion",companion.state!=="available",true):null,!companion.installed?button("تثبيت التطبيق الثاني","installCompanion",companion.state!=="ready",true):null),
   companion.error?h("p",{role:"alert"},companion.error):null),
  state.error||message?h("p",{role:"alert"},message||state.error):null
 );
}
function __acDesktopPanel(){return __acReady?__acReact.createElement(DesktopSettings,{React:__acReact,api:__acApi()}):null;}
function __acIcon(props:any){return __acReact?.createElement("svg",{...props,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8},__acReact.createElement("path",{d:"M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M18 17a7 7 0 0 1-12 1l-2-3"}));}
const __acPrior=__acPlugins.Mc5mrUpdates;
__acPlugins.Mc5mrUpdates={
 ...(__acPrior??{}),name:"Mc5mrUpdates",required:true,enabledByDefault:true,hidden:true,description:"artocord application and plugin updates.",dependencies:["Settings"],
 settingsAboutComponent:__acPanel,
 start(){
  const settings=__acPlugins.Settings;if(!settings)return;
  const entry={key:"artocord_updater",title:"Updater",Component:__acPanel,Icon:__acIcon},desktop={key:"artocord_settings",title:"artocord Settings",Component:__acDesktopPanel,Icon:__acIcon};
  if(typeof settings.buildLayout==="function"){
   const original=settings.buildLayout;settings.buildLayout=function(...args:any[]){
    const layout=original.apply(this,args);if(!Array.isArray(layout))return layout;
    const section=layout.find((value:any)=>value?.key==="equicord_section");
    if(section&&!section.__artocord){section.__artocord=true;const build=section.buildLayout;section.buildLayout=()=>{const list=build();return restoreSettingsLayout(list,settings.buildEntry(entry),settings.buildEntry(desktop));};}
    return layout;
   };
  }else{settings.customEntries??=[];if(!settings.customEntries.some((value:any)=>value.key===entry.key))settings.customEntries.push(entry);if(!settings.customEntries.some((value:any)=>value.key===desktop.key))settings.customEntries.push(desktop);}
  const api=__acApi();if(api?.onUpdate)api.onUpdate((state:any)=>{if(state.state==="available")try{e1n.Api.Notifications.showNotification({title:"artocord",body:"يتوفر تحديث "+state.latestVersion,onClick:()=>api.openUpdater()});}catch{}});
 },
 stop(){}
};
