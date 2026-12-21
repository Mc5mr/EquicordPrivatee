// SPDX-License-Identifier: GPL-3.0-or-later
export const shared=[
 ["UserRadar","UserRadar","تنبيهات الأصدقاء وسجل محلي","نسخة معدّلة"],
 ["FakeUrl","LinkDestination","عرض وجهة الرابط ونسخها بوضوح","بديل"],
 ["FakeControls","VoiceStatePreview","معاينة محلية متحركة للكتم والصمم والكاميرا","بديل"],
 ["ControlUsers","CallRequests","نسخ طلب للمكالمة وإرساله يدويًا","بديل"],
 ["$ 6mr","VoiceExplorer","بحث وفلاتر للسيرفر والروم والصديق، ونسخ رابط الروم","جزئي"],
 ["PasscodeLock","PasscodeLock","قفل الواجهة برمز","مدمج سابقًا"],
 ["rvnn-pair-tools","JoinFriendOnce","انضم لروم صديق من قائمته مرة واحدة","بديل"],
 ["rvnn-slide-next","NextVoiceRoom","انتقل بنفسك إلى الروم التالي المتاح","بديل"],
 ["SmoothMessages","SmoothMessages","حركة ظهور الرسائل الجديدة","مدمج سابقًا"],
 ["Follow Users","FollowUsers","متابعة عدة أصدقاء مع ترتيب الأولوية","نسخة معدّلة"],
 ["FollowUser","FollowUser","متابعة صديق واحد في الرومات المتاحة","نسخة معدّلة"],
 ["سكورجي","MyRoomPermissions","اعرض صلاحياتك من قائمة الروم","بديل"],
 ["6morh","ServerMuteAlerts","تنبيه عند كتمك أو منعك من السماع","بديل"],
 ["VoiceSettings","VoiceSettings","معدل الترميز وتأخير تحرير زر التحدث","نسخة معدّلة"],
 ["VoicePanelButtons","VoicePanelButtons","تخصيص أزرار المكالمة","نسخة معدّلة"],
 ["FriendsInVoice","FriendsInVoice","عرض الأصدقاء المتصلين بالرومات","نسخة معدّلة"]
];
export function creditShared(plugins:any){
 for(const [alias,key,,kind] of shared){
  const plugin=plugins[key];
  if(!plugin)throw Error("Missing shared plugin "+key);
  plugin.authors=[{name:"Mc5mr",id:523157034141745153n},{name:"6mr_.",id:335996659546980352n}];
  const prefix=(alias===key?"":kind+" · "+alias+" · ")+"Mc5mr + 6mr_. — ";
  if(!plugin.description.startsWith(prefix))plugin.description=prefix+plugin.description;
 }
}
export function sharedPanel(React:any,plugins:any){
 const h=React.createElement,[query,set]=React.useState(""),[copied,copy]=React.useState("");
 const rows=shared.filter(row=>row.concat(["Mc5mr","6mr_.","335996659546980352","523157034141745153"]).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 return h("section",{dir:"rtl",className:"ac-native-updater kv-studio"},
 h("h2",null,"الإضافات المشتركة · "+rows.length),
 h("p",{className:"kv-hint",dir:"ltr"},"Mc5mr · 523157034141745153  /  6mr_. · 335996659546980352"),
 h("input",{style:{width:"100%",boxSizing:"border-box",marginBottom:16,padding:12,borderRadius:10,background:"#22232c",color:"white"},placeholder:"ابحث بالاسم القديم أو الحالي أو الوظيفة",value:query,onChange:(e:any)=>set(e.target.value)}),
 h("div",{role:"status"},copied),
 ...rows.map(([alias,key,label,kind])=>h("section",{key,className:"ac-native-settings-section"},
 h("div",{className:"kv-package"},h("h3",{dir:"auto"},alias===key?key:alias+"  /  "+key),h("span",{className:"kv-pill"},kind)),
 h("p",null,label),h("p",{dir:"ltr",className:"ac-native-muted"},"Authors · "+plugins[key].authors.map((a:any)=>a.name).join(" + ")),
 h("button",{className:"ac-native-button",onClick:async()=>{try{await navigator.clipboard.writeText(key);copy("تم نسخ "+key+" للبحث في Plugins");}catch{copy(key);}}},"نسخ اسم الإضافة"))),
 !rows.length&&h("p",null,"ما فيه نتائج"));
}
