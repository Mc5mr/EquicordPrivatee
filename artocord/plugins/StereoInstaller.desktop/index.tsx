/* SPDX-License-Identifier: GPL-3.0-or-later */
import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin, { OptionType } from "@utils/types";
import { React } from "@webpack/common";
import { createStereoEngine, type StereoStatus } from "./engine.mjs";
import "./style.css";
import SettingsPlugin from "@plugins/_core/settings";

const settings=definePluginSettings({
 enabledStereo:{type:OptionType.BOOLEAN,description:"تفعيل ستيريو artocord للمكالمات الجديدة",default:false},
 rawInput:{type:OptionType.BOOLEAN,description:"صوت خام: إيقاف معالجة المايك في المكالمات الجديدة",default:false},
 duplicateMono:{type:OptionType.BOOLEAN,description:"توزيع المايك الأحادي على قناتين متطابقتين",default:false},
 lastPatchedAt:{type:OptionType.STRING,description:"آخر تطبيق لإعداد الستيريو",default:""}
});
let engine:ReturnType<typeof createStereoEngine>|undefined;
const listeners=new Set<()=>void>();
function notify(){for(const listener of listeners)listener();}
function StereoIcon(props:any){return <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"/></svg>;}
const entry={key:"artocord_stereo",title:"Stereo Installer",Component:Panel,Icon:StereoIcon};
const section=()=>({section:"ArtocordStereo",label:"Stereo Installer",element:Panel});
function Panel(){
 const config=settings.use(["enabledStereo","rawInput","duplicateMono","lastPatchedAt"]);
 const [notice,setNotice]=React.useState("");
 const [,refresh]=React.useReducer((n:number)=>n+1,0);
 React.useEffect(()=>{listeners.add(refresh);return()=>{listeners.delete(refresh);};},[]);
 const status:StereoStatus=engine?.status()??{mode:"waiting",inputChannels:0,outputChannels:0,error:"",activeGraphs:0};
 const mode=status.mode==="stereo"?"مصدر ستيريو":status.mode==="dual-mono"?"أحادي موزّع على قناتين":status.mode==="mono"?"مصدر أحادي":"بانتظار المكالمة";
 const patch=()=>{settings.store.enabledStereo=true;settings.store.lastPatchedAt=new Date().toISOString();setNotice("Stereo installed. اطلع من الروم وادخل من جديد لتطبيقه على المكالمة.");};
 const revert=()=>{settings.store.enabledStereo=false;setNotice("تم إرجاع إعدادات الصوت للمكالمات القادمة. اطلع من الروم وادخل من جديد.");};
 const updated=()=>{refresh();setNotice("تم تحديث حالة artocord.");};
 return <section className="ac-stereo" dir="ltr">
  <div className="ac-stereo-summary" dir="rtl"><h3>StereoInstaller</h3><p>تطبيق إعداد الستيريو داخل artocord. بعد الضغط على Patch، اطلع من الروم وادخل من جديد. زر Revert يرجع إعداد الصوت الافتراضي.</p></div>
  <dl className="ac-stereo-fields"><dt>Installer method</dt><dd>WebRTC / Opus stereo</dd><dt>Source code</dt><dd><a href="https://github.com/Mc5mr/EquicordPrivatee/tree/codex/artocord161-ui/artocord/plugins/StereoInstaller.desktop" target="_blank" rel="noreferrer">artocord audio ↗</a></dd><dt>Client</dt><dd><select aria-label="Client" value="artocord" onChange={()=>{}}><option value="artocord">artocord · 162.0.0</option></select></dd></dl>
  <div className="ac-stereo-path">artocord · microphone / WebRTC</div>
  <div className="ac-stereo-actions"><button type="button" onClick={updated}>Auto-detect</button><button type="button" className="ac-stereo-install" onClick={patch}>Patch artocord audio</button><button type="button" className="ac-stereo-revert" disabled={!config.enabledStereo} onClick={revert}>Revert</button><button type="button" onClick={updated}>Refresh</button></div>
  <div className={"ac-stereo-summary "+(config.enabledStereo?"installed":"")} dir="rtl" role="status"><strong>{config.enabledStereo?"Stereo installed":"Stereo must be installed"}</strong><p>{config.enabledStereo?"الإعداد محفوظ للمكالمات الجديدة.":"اضغط Patch artocord audio لتطبيقه على artocord."} {mode}</p></div>
  <dl className="ac-stereo-info"><dt>CLIENT</dt><dd>artocord 162.0.0</dd><dt>PLATFORM</dt><dd>{navigator.platform.includes("Win")?"Windows":navigator.platform}</dd><dt>VOICE ENGINE</dt><dd>WebRTC · Opus</dd><dt>LAST PATCH</dt><dd>{config.lastPatchedAt?new Date(config.lastPatchedAt).toLocaleString():"Not installed yet"}</dd><dt>INPUT / LOCAL OUTPUT</dt><dd>{status.inputChannels||"—"} / {status.outputChannels||"—"}</dd><dt>STATUS</dt><dd>{mode}</dd></dl>
  {notice&&<p className="ac-stereo-notice" role="status">{notice}</p>}
  <div className="ac-stereo-advanced" dir="rtl"><h3>خيارات المايك</h3>
   <label className="ac-stereo-option"><span><strong>صوت خام</strong><small>إيقاف مانع الضوضاء والصدى والكسب التلقائي عند التقاط المايك.</small></span><input type="checkbox" checked={config.rawInput} onChange={e=>{settings.store.rawInput=e.currentTarget.checked;}}/></label>
   <label className="ac-stereo-option"><span><strong>توزيع المصدر الأحادي</strong><small>نسخ الصوت نفسه يمينًا ويسارًا.</small></span><input type="checkbox" checked={config.duplicateMono} onChange={e=>{settings.store.duplicateMono=e.currentTarget.checked;}}/></label>
  </div>
  <p className="ac-stereo-tip" dir="rtl">اختَر المايك من إعدادات المايك فوق الحساب. حالة القنوات هنا تصف الالتقاط المحلي؛ استقبال الستيريو عند الطرف الآخر يعتمد على تفاوض المكالمة وخادم Discord.</p>
  {status.error&&<p role="alert">{status.error}</p>}
 </section>;
}
export default definePlugin({
 name:"StereoInstaller",
 description:"ستيريو WebRTC داخل artocord مع اختيار المايك المعتاد وحالة القنوات.",
 authors:[{name:"Mc5mr",id:523157034141745153n}],
 required:true,
 settings,
 settingsAboutComponent:()=> <ErrorBoundary><Panel/></ErrorBoundary>,
 start(){SettingsPlugin.customEntries.push(entry);SettingsPlugin.customSections.push(section);engine=createStereoEngine(globalThis,()=>({enabled:settings.store.enabledStereo,raw:settings.store.rawInput,duplicateMono:settings.store.duplicateMono}),notify);},
 stop(){engine?.stop();engine=undefined;SettingsPlugin.customEntries=SettingsPlugin.customEntries.filter(x=>x!==entry);SettingsPlugin.customSections=SettingsPlugin.customSections.filter(x=>x!==section);},
});
