/* SPDX-License-Identifier: GPL-3.0-or-later */
import {showNotice}from "@api/Notices";
import definePlugin from "@utils/types";
import {React}from "@webpack/common";
const removers:Array<()=>void>=[];let shownApp="",shownDiscord=false;
function api(){return (window as any).ArtocordNative;}
function application(state:any){if(state.state!=="available"||state.latestVersion===shownApp)return;shownApp=state.latestVersion;showNotice({message:"يتوفر تحديث جديد لـ artocord: "+state.latestVersion,buttonText:"فتح التحديث",callback:({dismiss})=>{void api()?.openUpdater();void dismiss();}});}
function discord(state:any){if(!state.available){shownDiscord=false;return;}if(shownDiscord)return;shownDiscord=true;showNotice({message:"يتوفر تحديث جديد لـ Discord. أعد التشغيل لتطبيقه.",buttonText:"تحديث Discord",callback:({dismiss})=>{void api()?.applyDiscordUpdate();void dismiss();}});}
export default definePlugin({
 name:"Artocord",description:"Subscription, saved preferences and application updates.",authors:[{name:"Mc5mr",id:523157034141745153n}],required:true,
 start(){const bridge=api();if(!bridge)return;removers.push(bridge.onUpdate(application));if(bridge.onDiscordUpdate)removers.push(bridge.onDiscordUpdate(discord));void bridge.updateState().then(application).catch(()=>{});void bridge.discordUpdateState?.().then(discord).catch(()=>{});},
 stop(){for(const remove of removers.splice(0))remove();},
 settingsAboutComponent:()=> <div dir="rtl"><h3>artocord</h3><p>اشتراكك وإعداداتك محفوظة على جهازك. يظهر تنبيه داخل التطبيق عند توفر تحديث.</p><button type="button" onClick={()=>void api()?.openUpdater()}>Updater</button></div>
});
