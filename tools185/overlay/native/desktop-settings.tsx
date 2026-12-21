/* SPDX-License-Identifier: GPL-3.0-or-later */
const liteKey = "kyve.performance.v1";
function liteEnabled() {
 try { return localStorage.getItem(liteKey) === "1"; } catch { return false; }
}
if (typeof document !== "undefined") document.documentElement?.toggleAttribute("data-kyve-lite", liteEnabled());
const micStatus:Record<string,string>={
 off:'خيارات الصوت في ديسكورد هي اللي تتحكم بالمايك.',
 waiting:'ادخل روم صوتي عشان نقدر نتحقق من إعدادات المايك.',
 confirmed:'خيارات المعالجة المحددة مقفلة في الاتصال الحالي.',
 requested:'طلبنا إيقاف المعالجة. المحرّك ما يعرض حالة كل الخيارات.',
 partial:'بعض الخيارات ما استجابت أو ما نقدر نقرأ حالتها. جرّب تطلع من الروم وترجع.',
 unsupported:'هالإصدار ما يتيح لنا التحكم بمعالجة المايك.',
 reconnect:'اطلع من الروم وارجع عشان تستعيد كل إعدادات ديسكورد.'
};
export function DesktopSettings({React,api,mic,stereo,toggleProfiles}:any){
 const [lite,setLite]=React.useState(liteEnabled);
 const [tab,setTab]=React.useState(0);
 const [profiles,setProfiles]=React.useState(false);
 React.useEffect(()=>{if(api.profileEnabled)void api.profileEnabled().then(setProfiles).catch(()=>{});},[]);
 const stereoState=React.useSyncExternalStore(stereo.subscribe,stereo.snapshot);
 const stereoStatus:Record<string,string>={off:'إعدادات Discord تتحكم بالقنوات. أعد الاتصال إذا استمر التغيير.',waiting:'بانتظار اتصال صوتي.',requested:'طُلبت قناتان من مرمّز Opus. يعتمد الصوت المستلم على المايك ودعم المكالمة.',unsupported:'تعذّر تأكيد طلب الستيريو. قد تكون إعدادات المحرّك أو إضافة أخرى هي المتحكّمة.'};
 const micState=React.useSyncExternalStore(mic.subscribe,mic.snapshot);
 const[state,setState]=React.useState(null),[error,setError]=React.useState('');React.useEffect(()=>{void api.desktopSettings().then(setState).catch((e:any)=>setError(e.message));},[]);
 const h=React.createElement,change=async(key:string,value:any)=>{try{setError('');const saved=await api.setDesktopSettings({[key]:value});setState(saved);if(key==='stereoMicrophone')stereo.enable(saved.values.stereoMicrophone);if(key==='rawMicrophone'||key==='disableNoiseFilter')mic.configure(saved.values);}catch(e:any){setError(e.message);}};
 const toggle=(key:string,title:string,description='')=>h('div',{className:'ac-native-setting',key},h('div',null,h('strong',null,title),description?h('p',{className:'ac-native-muted'},description):null),h('button',{type:'button',role:'switch','aria-label':title,'aria-checked':!!state.values[key],className:'ac-native-switch',onClick:()=>void change(key,!state.values[key])},h('span')));
 const section=(title:string,...children:any[])=>h('section',{className:'ac-native-settings-section',key:title},h('h3',null,title),...children);
 if(!state)return h('p',{role:'status'},error||'جارٍ تحميل إعدادات التطبيق…');
 const tabs=['الصوت','الأداء','النافذة','الحساب'];
 const pages=[
 [ section('المايك',toggle('stereoMicrophone','ستيريو المايك','طلب قناتين تلقائيًا عند الدخول لمكالمة. صوت مشاركة الشاشة مستقل.'),h('p',{role:'status',className:'kv-hint'},stereoStatus[stereoState]),!state.values.rawMicrophone && toggle('disableNoiseFilter','تعطيل عزل الضوضاء','يحافظ على إعدادات الصدى ومستوى الصوت. قد يسمع الآخرون أصوات الغرفة.'),toggle('rawMicrophone','الصوت الخام','يوقف عزل الضوضاء والصدى وضبط مستوى الصوت التلقائي إذا دعمها المحرّك. ممكن اللي معك يسمعون أصوات الغرفة.'),
  h('p',{role:'status',className:'kv-hint'},micStatus[micState]),
)],
 [ section('بدء التشغيل والأداء',
 h('div',{className:'ac-native-setting'},h('div',null,h('strong',null,'وضع الأداء'),h('p',{className:'ac-native-muted'},'يوقف الضبابية والحركات الإضافية والثلج ويبطّئ تحديث مؤشرات الصوت وإحصائيات النشاط والثيمات ومصادر صوت الشير.')),
 h('button',{type:'button',role:'switch','aria-label':'وضع الأداء','aria-checked':lite,className:'ac-native-switch',onClick:()=>{
  try { localStorage.setItem(liteKey,lite?'0':'1'); }
  catch { setError('تعذّر حفظ وضع الأداء'); return; }
  document.documentElement.toggleAttribute('data-kyve-lite',!lite);
  setLite(!lite);
 }},h('span'))),h('div',{className:'ac-native-setting'},h('strong',null,'التشغيل مع ويندوز'),h('button',{type:'button',role:'switch','aria-label':'التشغيل مع ويندوز','aria-checked':state.autoStart,className:'ac-native-switch',onClick:()=>void api.setAutoStart(!state.autoStart).then(setState).catch((e:any)=>setError(e.message))},h('span'))),toggle('autoStartMinimized','بدء التشغيل مصغّرًا'),toggle('hardwareAcceleration','تسريع العتاد — Hardware Acceleration'),toggle('hardwareVideoAcceleration','فك ترميز الفيديو بالـGPU'),toggle('hardwareVideoEncoding','ترميز مشاركة الشاشة بالـGPU')),
],
 [ section('واجهة النافذة',toggle('nativeTitleBar','شريط عنوان النظام'),toggle('staticTitle','اسم ثابت للنافذة'),toggle('enableMenu','شريط القوائم'),toggle('enableShadow','ظل النافذة'),toggle('enableRoundedCorners','زوايا دائرية'),h('label',{className:'ac-native-setting'},'خلفية النافذة',h('select',{value:state.values.transparencyOption,onChange:(e:any)=>void change('transparencyOption',e.target.value)},...['none','mica','acrylic','tabbed'].map(value=>h('option',{value,key:value},value==='none'?'عادي':value))))),
 section('سلوك التطبيق',toggle('tray','أيقونة بجانب الساعة'),toggle('minimizeToTray','التصغير بجانب الساعة عند إغلاق النافذة'),toggle('clickTrayToShowHide','تبديل الإظهار والإخفاء بالنقر على الأيقونة'),toggle('disableMinSize','إلغاء الحد الأدنى لحجم النافذة'),toggle('disableSmoothScroll','تعطيل التمرير السلس'),toggle('middleClickAutoscroll','التمرير بزر الفأرة الأوسط')),
 section('الإشعارات',toggle('appBadge','شارة الإشعارات على الأيقونة'),toggle('enableTaskbarFlashing','وميض شريط المهام عند التنبيه')),
],
 [ section('إعدادات الحساب',h('p',{className:'ac-native-muted'},'يفصل خيارات الإضافات عند تبديل الحساب ويعيد تحميل النافذة. الحساب الحالي يبدأ بخياراته، والحسابات الجديدة تبدأ بالإعدادات الافتراضية. إيقاف الفصل يعيد الخيارات المشتركة.'),
 h('button',{type:'button',className:'ac-native-button',onClick:()=>{if(window.confirm('ستُعاد تهيئة النافذة. أنهِ أي مكالمة واحفظ عملك أولًا.'))void toggleProfiles(!profiles).catch((e:any)=>setError(e.message));}},profiles?'العودة إلى الإعدادات المشتركة':'فصل إعدادات الإضافات حسب الحساب')),
 section('PlatformSpoofer',h('p',{className:'ac-native-muted'},'الإضافة الأصلية متاحة في Plugins. غيّر المنصة من إعداداتها ثم أعد تشغيل التطبيق. قد تتأثر الجلسة ولا نضمن ظهور المنصة عند الآخرين.')),
 section('خصوصية الاتصال',h('label',{className:'ac-native-setting'},'سياسة اتصال WebRTC',h('select',{value:state.values.webRTCIPHandlingPolicy,onChange:(e:any)=>void change('webRTCIPHandlingPolicy',e.target.value)},...['default','default_public_interface_only','default_public_and_private_interfaces','disable_non_proxied_udp'].map(value=>h('option',{value,key:value},value==='default'?'الافتراضي':value))))),
 h('p',{className:'ac-native-muted'},'خيارات الصوت والفيديو، الاختصارات والنشاط متاحة أيضًا في إعدادات Discord المعتادة.'),h('div',{className:'ac-native-actions'},h('button',{className:'ac-native-button',onClick:()=>void api.openUpdater()},'التحديثات والتطبيق الثاني'),h('button',{className:'ac-native-button',onClick:()=>void api.openSettingsFolder()},'فتح مجلد الإعدادات')),
]];
 return h('section',{className:'ac-native-updater kv-studio',dir:'rtl'},
  hero(h,'إعدادات التطبيق',state.name,lite?'وضع الأداء':'الوضع العادي'),
  h('nav',{'aria-label':'أقسام الإعدادات',className:'kv-tabs'},...tabs.map((title,i)=>h('button',{type:'button',key:title,'aria-pressed':i===tab,onClick:()=>setTab(i)},glyph(h,i),title))),
  h('div',{className:'kv-page',key:tab},...pages[tab]),
 state.restartRequired?h('div',{role:'status'},'توجد تغييرات تحتاج إعادة تشغيل. ',h('button',{className:'ac-native-button',onClick:()=>void api.restartDesktop()},'إعادة تشغيل التطبيق')):null,error?h('p',{role:'alert'},error):null);
}

function glyph(h:any,i:number){
 const d=['M4 10v4m4-8v12m4-16v20m4-16v12m4-8v4','M3 17a10 10 0 1 1 18 0M12 14l5-6M4 18h16','M3 4h18v16H3zM3 9h18M7 6.5h.2M10 6.5h.2','M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0','M3 16v-4a9 9 0 0 1 18 0v4M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z'];
 return h('svg',{width:19,height:19,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:d[i]}));
}
function hero(h:any,title:string,sub:string,tag:string){
 return h('header',{className:'kv-heading'},h('div',{className:'kv-symbol'},glyph(h,title==='Stereo Installer'?4:0)),
  h('div',null,h('small',{dir:'ltr'},sub),h('h2',null,title)),h('span',{className:'kv-pill'},tag));
}
export function StereoInstaller({React,api}:any){
 const h=React.createElement;
 const [report,set]=React.useState(null),[busy,work]=React.useState(''),[note,say]=React.useState('');
 const pending=React.useRef(false);
 const run=async(action:string)=>{
  if(pending.current)return;
  pending.current=true;work(action);say('');
  try{
   if(action==='check'){
    const state=await api.stereoState();
    const own=state.clients.find((c:any)=>c.id==='artocord');
    const inventory=await api.voiceInventory();
    set({installed:!!own?.installed,backup:!!own?.backup,version:own?.version,...inventory});
    if(state.operation?.status==='failed')say('تعذر تطبيق آخر تغيير. راجع حالة الملفات قبل المحاولة مرة أخرى.');
   }else{
    const result=await(action==='save'?api.downloadOptionalAudio():api.stereoAction(action));
    say(result.message);
   }
  }catch{say('تعذّر إتمام العملية. أعد فحص ملفات الصوت.');}
  finally{pending.current=false;work('');}
 };
 React.useEffect(()=>{void run('check');},[]);
 const active=report?.state==='match',ready=report?.installed&&['match','different'].includes(report.state);
 const act=(id:string,title:string,disabled=false)=>h('button',{type:'button',className:'ac-native-button kv-'+id,disabled:!!busy||disabled,onClick:()=>void run(id)},busy===id?'جارٍ التنفيذ…':title);
 return h('section',{className:'ac-native-updater kv-studio',dir:'rtl'},
  hero(h,'Stereo Installer','KYVECORD AUDIO','مدمج'),
  h('section',{className:'ac-native-settings-section kv-audio'},
   h('div',{className:'kv-package'},h('div',null,h('h3',{dir:'ltr'},'PURIFY'),h('small',null,'Discord Audio Collective')),
    h('span',{className:'kv-pill'},busy==='check'?'جارٍ الفحص':active?'الملفات مطابقة':ready?'جاهز للتفعيل':'غير متاح')),
   h('p',{className:'ac-native-muted'},'الحزمة موجودة على جهازك. التفعيل يحفظ ملفات الصوت الأصلية ويعيد تشغيل هذه النسخة فقط.'),
   h('div',{className:'kv-hint',role:'status'},active?'ملفات PURIFY الثمانية مطابقة. جرّب المايك داخل مكالمة للتأكد من الصوت.':ready?'ما زلت تستخدم ملفات صوت مختلفة عن الحزمة المدمجة.':busy==='check'?'نتحقق من مجلد الصوت…':'ادخل رومًا صوتيًا مرة واحدة ثم أعد الفحص.'),
   h('div',{className:'ac-native-actions'},act('patch',report?.backup?'إعادة تطبيق PURIFY':'تفعيل PURIFY',!ready||active),act('revert','استعادة الصوت الأصلي',!report?.backup),act('check','إعادة الفحص')),
   note?h('p',{className:'kv-hint',role:'status'},note):null),
  h('section',{className:'ac-native-settings-section'},h('h3',null,'نسخة للحفظ'),
   h('p',{className:'ac-native-muted'},'احفظ الحزمة المجانية بصيغة ZIP من النسخة المدمجة، بدون اتصال إضافي أو تشغيل ملف خارجي.'),
   act('save','حفظ PURIFY.zip')));
}
