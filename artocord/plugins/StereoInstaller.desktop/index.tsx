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
 duplicateMono:{type:OptionType.BOOLEAN,description:"توزيع المايك الأحادي على قناتين متطابقتين",default:false}
});
let engine:ReturnType<typeof createStereoEngine>|undefined;
const listeners=new Set<()=>void>();
function notify(){for(const listener of listeners)listener();}
function StereoIcon(props:any){return <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"/></svg>;}
const entry={key:"artocord_stereo",title:"Stereo",Component:Panel,Icon:StereoIcon};
const section=()=>({section:"ArtocordStereo",label:"Stereo",element:Panel});
function Panel(){
 const config=settings.use(["enabledStereo","rawInput","duplicateMono"]);
 const [,refresh]=React.useReducer((n:number)=>n+1,0);
 React.useEffect(()=>{listeners.add(refresh);return()=>{listeners.delete(refresh);};},[]);
 const status:StereoStatus=engine?.status()??{mode:"waiting",inputChannels:0,outputChannels:0,error:"",activeGraphs:0};
 const mode=status.mode==="stereo"?"مصدر ستيريو":status.mode==="dual-mono"?"أحادي موزّع على قناتين":status.mode==="mono"?"مصدر أحادي":"بانتظار المكالمة";
 return <section className="ac-stereo" dir="rtl">
  <p className="ac-stereo-brand">ARTOCORD · AUDIO</p><h2>ستيريو داخل التطبيق</h2><p className="ac-stereo-muted">اختَر المايك من إعدادات الصوت المعتادة، ثم فعّل الستيريو هنا.</p>
  <div className="ac-stereo-status"><span>{config.enabledStereo?"الستيريو مفعّل":"الستيريو متوقف"}</span><strong>{mode}</strong><small>قنوات المصدر: {status.inputChannels||"—"} · قنوات الإرسال المحلية: {status.outputChannels||"—"}</small></div>
  <label className="ac-stereo-option"><span><strong>تفعيل الستيريو</strong><small>طلب قناتين من المايك والتفاوض على ستيريو Opus.</small></span><input type="checkbox" checked={config.enabledStereo} onChange={e=>{settings.store.enabledStereo=e.currentTarget.checked;}}/></label>
  <label className="ac-stereo-option"><span><strong>صوت خام</strong><small>إيقاف مانع الضوضاء والصدى والكسب التلقائي عند التقاط المايك.</small></span><input type="checkbox" checked={config.rawInput} onChange={e=>{settings.store.rawInput=e.currentTarget.checked;}}/></label>
  <label className="ac-stereo-option"><span><strong>توزيع المصدر الأحادي</strong><small>نسخ الصوت نفسه يمينًا ويسارًا؛ لا يضيف فصلًا صوتيًا حقيقيًا.</small></span><input type="checkbox" checked={config.duplicateMono} onChange={e=>{settings.store.duplicateMono=e.currentTarget.checked;}}/></label>
  <p className="ac-stereo-tip">بعد تغيير الخيارات، اطلع من الروم وادخل من جديد لتطبيقها. عرض قناتين هنا يصف الصوت المحلي؛ وصول الستيريو للطرف الآخر يعتمد على تفاوض المكالمة وخادم Discord.</p>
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
