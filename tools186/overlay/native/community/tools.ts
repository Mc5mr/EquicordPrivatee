// SPDX-License-Identifier: GPL-3.0-or-later
// KyveCord local adaptations. No gateway writes, moderation or remote execution.
import {React,Menu,UserStore,ChannelStore,RelationshipStore,PermissionStore,PermissionsBits,VoiceStateStore,ChannelActions,SelectedChannelStore,showNotification,definePlugin} from "./bridge";
const h=(...args:any[])=>React.createElement(...args);
const button=(text:string,click:any)=>h("button",{onClick:click,style:{background:"#535dcc",color:"white",padding:"8px 13px",borderRadius:8,cursor:"pointer"}},text);
const box=(...items:any[])=>h("div",{dir:"rtl",style:{display:"grid",gap:10,color:"var(--text-normal)"}},...items);
function link(){
 const [value,set]=React.useState(""),[state,note]=React.useState("");
 let url:URL|undefined;
 try{const u=new URL(value);if(u.protocol==="https:"&&!u.username&&!u.password)url=u;}catch{}
 return box(h("input",{value,placeholder:"https://example.com",dir:"ltr",onChange:(e:any)=>{set(e.target.value);note("");}}),
 url?h("strong",{dir:"ltr"},url.hostname):"أدخل رابط HTTPS بدون بيانات تسجيل دخول",
 url&&button("نسخ الرابط بوجهته الظاهرة",async()=>{try{await navigator.clipboard.writeText(url.href);note("تم النسخ");}catch{note("تعذر النسخ");}}),state);
}
function preview(){
 const [flags,set]=React.useState({}),[pos,move]=React.useState({x:0,y:0});
 const drag=React.useRef(null);
 const panel=h("div",{style:{position:"relative",left:pos.x,top:pos.y,padding:14,background:"#272735",borderRadius:12}},
 h("div",{style:{cursor:"move",touchAction:"none",padding:10},onPointerDown:(e:any)=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=[e.clientX-pos.x,e.clientY-pos.y];},
 onPointerMove:(e:any)=>{if(drag.current)move({x:Math.max(-120,Math.min(120,e.clientX-drag.current[0])),y:Math.max(-60,Math.min(60,e.clientY-drag.current[1]))});},onLostPointerCapture:()=>{drag.current=null;}},"اسحب لتحريك المعاينة"),
 ...["كتم","صمم","كاميرا"].map(key=>button(key+(flags[key]?" ✓":" —"),()=>set({...flags,[key]:!flags[key]}))));

 return box("معاينة على جهازك فقط. لا تتغير حالة المكالمة.",panel,button("إعادة ضبط",()=>{move({x:0,y:0});set({});}));
}
const can=(c:any,p:string)=>!!c?.guild_id&&PermissionsBits[p]!=null&&PermissionStore.can(PermissionsBits[p],c);
const accessible=(c:any)=>[2,13].includes(c?.type)&&c.name!=="___hidden___"&&!(c.flags&131072)&&can(c,"VIEW_CHANNEL")&&can(c,"CONNECT");
const myRoom=()=>ChannelStore.getChannel(SelectedChannelStore.getVoiceChannelId());
function roomMenu(id:string,label:string,fn:any){
 return {"channel-context":(children:any[],{channel}:any)=>{
  if(channel?.guild_id&&can(channel,"VIEW_CHANNEL"))children.push(h(Menu.MenuItem,{id,label,action:()=>fn(channel)}));
 }};
}
const tell=(title:string,body:string)=>showNotification({title,body});
const pair={"user-context":(children:any[],{user}:any)=>{
 if(!user||!RelationshipStore.isFriend(user.id))return;
 const room=()=>ChannelStore.getChannel(VoiceStateStore.getVoiceStateForUser(user.id)?.channelId);
 if(!accessible(room()))return;
 children.push(h(Menu.MenuItem,{id:"kyve-join-buddy",label:"انضم لصديقك مرة واحدة",action:()=>{
  const c=room();if(RelationshipStore.isFriend(user.id)&&accessible(c))ChannelActions.selectVoiceChannel(c.id);
 }}));
}};
function next(c:any){
 if(myRoom()?.guild_id!==c.guild_id)return tell("التنقل","ادخل رومًا صوتيًا في هذا السيرفر أولًا");
 const list=Object.values(ChannelStore.getMutableGuildChannelsForGuild?.(c.guild_id)??{}).filter(accessible).sort((a:any,b:any)=>a.position-b.position);
 const i=list.findIndex((r:any)=>r.id===c.id);
 const destination:any=list[(i+1)%list.length];
 if(i<0||list.length<2||destination.id===myRoom()?.id)return tell("التنقل","ما فيه روم تالي مختلف ومتاح");
 ChannelActions.selectVoiceChannel(destination.id);
}
function permission(c:any){
 const permissions={VIEW_CHANNEL:"المشاهدة",CONNECT:"الدخول",SPEAK:"التحدث",MOVE_MEMBERS:"النقل",MUTE_MEMBERS:"الكتم",DEAFEN_MEMBERS:"الصمم"};
 tell(c.name,Object.entries(permissions).map(([key,name])=>name+(can(c,key)?" ✓":" ×")).join(" · "));
}
let last="";
function observe({voiceStates=[]}:any){
 const own=UserStore.getCurrentUser()?.id;
 if(!own)return;
 for(const v of voiceStates)if((v.userId??v.user_id)===own){
  const flags=(v.channelId??v.channel_id)?[v.mute&&"كتم السيرفر",v.deaf&&"صمم السيرفر"].filter(Boolean).join(" · "):"";
  if(flags!==last&&flags)tell("تغيّرت حالتك الصوتية",flags);
  last=flags;
 }
}
function requestControls(){
 const [note,set]=React.useState("");
 return box("انسخ طلبًا وأرسله بنفسك. الطرف الثاني يقرر إذا يطبقه.",...["اكتم المايك","افتح مشاركة الشاشة","انضم للروم الصوتي"].map(action=>button(action,async()=>{
 try{await navigator.clipboard.writeText("ممكن "+action+"؟");set("تم نسخ الطلب");}catch{set("تعذر النسخ");}
 })),note);
}
export const localTools=[
 definePlugin({name:"LinkDestination",description:"فحص ونسخ وجهة رابط واضحة",settingsAboutComponent:link}),
 definePlugin({name:"VoiceStatePreview",description:"معاينة محلية لأزرار الصوت والكاميرا",settingsAboutComponent:preview}),
 definePlugin({name:"CallRequests",description:"نسخ طلبات المكالمة الاختيارية",settingsAboutComponent:requestControls}),
 definePlugin({name:"JoinFriendOnce",description:"انضمام اختياري لصديق من قائمة المستخدم",contextMenus:pair}),
 definePlugin({name:"NextVoiceRoom",description:"انتقل بنفسك للروم التالي في السيرفر من قائمة الروم",contextMenus:roomMenu("kyve-next","انتقل للروم التالي",next)}),
 definePlugin({name:"MyRoomPermissions",description:"عرض صلاحياتك الفعلية من قائمة الروم",contextMenus:roomMenu("kyve-perms","صلاحياتي هنا",permission)}),
 definePlugin({name:"ServerMuteAlerts",description:"إشعار بكتمك أو منعك من السماع من إدارة السيرفر",flux:{VOICE_STATE_UPDATES:observe},stop(){last="";}})
];
