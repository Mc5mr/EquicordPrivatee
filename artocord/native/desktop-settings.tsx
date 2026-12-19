/* SPDX-License-Identifier: GPL-3.0-or-later */
const micStatus:Record<string,string>={
 off:'خيارات الصوت في ديسكورد هي اللي تتحكم بالمايك.',
 waiting:'ادخل روم صوتي عشان نقدر نتحقق من إعدادات المايك.',
 confirmed:'خيارات المعالجة المحددة مقفلة في الاتصال الحالي.',
 requested:'طلبنا إيقاف المعالجة. المحرّك ما يعرض حالة كل الخيارات.',
 partial:'بعض الخيارات ما استجابت أو ما نقدر نقرأ حالتها. جرّب تطلع من الروم وترجع.',
 unsupported:'هالإصدار ما يتيح لنا التحكم بمعالجة المايك.',
 reconnect:'اطلع من الروم وارجع عشان تستعيد كل إعدادات ديسكورد.'
};
export function DesktopSettings({React,api,mic,badge,stereo,toggleProfiles}:any){
 const [inventory,setInventory]=React.useState(''),[checking,setChecking]=React.useState(false);
 const checkVoice=async()=>{
  if(checking)return;
  setChecking(true);setInventory('');
  try{
   const report=await api.voiceInventory();
   if(report.state==='match')setInventory('تطابق الملفات نسخة KyveCord المعدّلة. هذا الفحص لا يؤكد سلامة التوقيع أو عمل الستيريو في المكالمة.');
   else if(report.state==='different')setInventory('من أصل '+report.total+' ملفات، المفقود '+report.missing+' والمختلف '+report.changed+'.');
   else if(report.state==='missing')setInventory('مجلد الصوت غير موجود في إصدار التطبيق الحالي.');
   else setInventory('تعذّر التحقق من ملفات الصوت في هذه النسخة.');
  }catch{setInventory('تعذّر التحقق من ملفات الصوت في هذه النسخة.');}
  finally{setChecking(false);}
 };
 const [audioNotice,setAudioNotice]=React.useState(''),[audioBusy,setAudioBusy]=React.useState(false);
 const getAudio=async()=>{
  if(audioBusy)return;
  setAudioBusy(true);setAudioNotice('');
  try{const response=await api.downloadOptionalAudio();setAudioNotice(response.message);}
  catch{setAudioNotice('تعذّر التحقق من توفر الحزمة.');}
  finally{setAudioBusy(false);}
 };
 const [profiles,setProfiles]=React.useState(false);
 React.useEffect(()=>{if(api.profileEnabled)void api.profileEnabled().then(setProfiles).catch(()=>{});},[]);
 const stereoState=React.useSyncExternalStore(stereo.subscribe,stereo.snapshot);
 const stereoStatus:Record<string,string>={off:'إعدادات Discord تتحكم بالقنوات. أعد الاتصال إذا استمر التغيير.',waiting:'بانتظار اتصال صوتي.',requested:'طُلبت قناتان من مرمّز Opus. يعتمد الصوت المستلم على المايك ودعم المكالمة.',unsupported:'تعذّر تأكيد طلب الستيريو. قد تكون إعدادات المحرّك أو إضافة أخرى هي المتحكّمة.'};
 const micState=React.useSyncExternalStore(mic.subscribe,mic.snapshot);
 const[state,setState]=React.useState(null),[error,setError]=React.useState('');React.useEffect(()=>{void api.desktopSettings().then(setState).catch((e:any)=>setError(e.message));},[]);
 const h=React.createElement,change=async(key:string,value:any)=>{try{setError('');const saved=await api.setDesktopSettings({[key]:value});setState(saved);if(key==='stereoMicrophone')stereo.enable(saved.values.stereoMicrophone);if(key==='localPlatform')badge.set(saved.values.localPlatform);if(key==='rawMicrophone'||key==='disableNoiseFilter')mic.configure(saved.values);}catch(e:any){setError(e.message);}};
 const toggle=(key:string,title:string,description='')=>h('div',{className:'ac-native-setting',key},h('div',null,h('strong',null,title),description?h('p',{className:'ac-native-muted'},description):null),h('button',{type:'button',role:'switch','aria-checked':!!state.values[key],className:'ac-native-switch',onClick:()=>void change(key,!state.values[key])},h('span')));
 const section=(title:string,...children:any[])=>h('section',{className:'ac-native-settings-section'},h('h3',null,title),...children);
 if(!state)return h('p',{role:'status'},error||'جارٍ تحميل إعدادات التطبيق…');
 return h('section',{className:'ac-native-updater',dir:'rtl'},h('h2',null,state.name+' Settings'),h('p',{className:'ac-native-muted'},'إعدادات هذا التطبيق مستقلة عن التطبيق الثاني.'),
 section('إعدادات الحساب',h('p',{className:'ac-native-muted'},'يفصل خيارات الإضافات عند تبديل الحساب ويعيد تحميل النافذة. الحساب الحالي يبدأ بخياراته، والحسابات الجديدة تبدأ بالإعدادات الافتراضية. إيقاف الفصل يعيد الخيارات المشتركة.'),
 h('button',{type:'button',className:'ac-native-button',onClick:()=>{if(window.confirm('ستُعاد تهيئة النافذة. أنهِ أي مكالمة واحفظ عملك أولًا.'))void toggleProfiles(!profiles).catch((e:any)=>setError(e.message));}},profiles?'العودة إلى الإعدادات المشتركة':'فصل إعدادات الإضافات حسب الحساب')),
 section('شارة المنصة المحلية',h('label',null,'المنصة ',h('select',{value:state.values.localPlatform??'Off',onChange:(event:any)=>void change('localPlatform',event.target.value)},...['Off','Desktop','Web','iOS','Android','Xbox','PlayStation','VR'].map(name=>h('option',{key:name,value:name},name==='Off'?'إخفاء':name)))),
 h('p',{className:'ac-native-muted'},'تظهر بجانب اسمك في قائمة الأعضاء عند تشغيل PlatformSpooferLocal أو Friends in Voice. لا يراها الآخرون ولا تتغيّر بيانات الاتصال.')),
 section('المايك',toggle('stereoMicrophone','ستيريو المايك','طلب قناتين تلقائيًا عند الدخول لمكالمة. لا يؤثر على صوت مشاركة الشاشة.'),h('p',{role:'status',className:'ac-native-muted'},stereoStatus[stereoState]),!state.values.rawMicrophone && toggle('disableNoiseFilter','إيقاف عزل الضوضاء تلقائيًا','يحافظ على إعدادات الصدى ومستوى الصوت. قد يسمع الآخرون أصوات الغرفة.'),toggle('rawMicrophone','إيقاف معالجة المايك','يوقف عزل الضوضاء والصدى وضبط مستوى الصوت التلقائي إذا دعمها المحرّك. ممكن اللي معك يسمعون أصوات الغرفة.'),
  h('p',{role:'status',className:'ac-native-muted'},micStatus[micState]),
  h('p',{className:'ac-native-muted'},'تنزيل PURIFY اختياري. يحفظ الحزمة على جهازك دون تثبيتها تلقائيًا.'),
  h('button',{type:'button',className:'ac-native-button',disabled:audioBusy,onClick:getAudio},audioBusy?'جارٍ التحقق…':'تنزيل PURIFY'),
  audioNotice?h('p',{role:'status',className:'ac-native-muted'},audioNotice):null,
  h('button',{type:'button',className:'ac-native-button',disabled:checking,onClick:checkVoice},checking?'جارٍ الفحص…':'فحص ملفات PURIFY'),
  inventory?h('p',{role:'status',className:'ac-native-muted'},inventory):null),
 section('بدء التشغيل والأداء',h('div',{className:'ac-native-setting'},h('strong',null,'التشغيل مع ويندوز'),h('button',{type:'button',role:'switch','aria-checked':state.autoStart,className:'ac-native-switch',onClick:()=>void api.setAutoStart(!state.autoStart).then(setState).catch((e:any)=>setError(e.message))},h('span'))),toggle('autoStartMinimized','بدء التشغيل مصغّرًا'),toggle('hardwareAcceleration','تسريع العتاد — Hardware Acceleration'),toggle('hardwareVideoAcceleration','فك ترميز الفيديو بالـGPU'),toggle('hardwareVideoEncoding','ترميز مشاركة الشاشة بالـGPU')),
 section('واجهة النافذة',toggle('nativeTitleBar','شريط عنوان النظام'),toggle('staticTitle','اسم ثابت للنافذة'),toggle('enableMenu','شريط القوائم'),toggle('enableShadow','ظل النافذة'),toggle('enableRoundedCorners','زوايا دائرية'),h('label',{className:'ac-native-setting'},'خلفية النافذة',h('select',{value:state.values.transparencyOption,onChange:(e:any)=>void change('transparencyOption',e.target.value)},...['none','mica','acrylic','tabbed'].map(value=>h('option',{value,key:value},value==='none'?'عادي':value))))),
 section('سلوك التطبيق',toggle('tray','أيقونة بجانب الساعة'),toggle('minimizeToTray','التصغير بجانب الساعة عند إغلاق النافذة'),toggle('clickTrayToShowHide','تبديل الإظهار والإخفاء بالنقر على الأيقونة'),toggle('disableMinSize','إلغاء الحد الأدنى لحجم النافذة'),toggle('disableSmoothScroll','تعطيل التمرير السلس'),toggle('middleClickAutoscroll','التمرير بزر الفأرة الأوسط')),
 section('الإشعارات',toggle('appBadge','شارة الإشعارات على الأيقونة'),toggle('enableTaskbarFlashing','وميض شريط المهام عند التنبيه')),
 section('خصوصية الاتصال',h('label',{className:'ac-native-setting'},'سياسة اتصال WebRTC',h('select',{value:state.values.webRTCIPHandlingPolicy,onChange:(e:any)=>void change('webRTCIPHandlingPolicy',e.target.value)},...['default','default_public_interface_only','default_public_and_private_interfaces','disable_non_proxied_udp'].map(value=>h('option',{value,key:value},value==='default'?'الافتراضي':value))))),
 h('p',{className:'ac-native-muted'},'خيارات الصوت والفيديو، الاختصارات والنشاط متاحة أيضًا في إعدادات Discord المعتادة.'),h('div',{className:'ac-native-actions'},h('button',{className:'ac-native-button',onClick:()=>void api.openUpdater()},'التحديثات والتطبيق الثاني'),h('button',{className:'ac-native-button',onClick:()=>void api.openSettingsFolder()},'فتح مجلد الإعدادات')),
 state.restartRequired?h('div',{role:'status'},'توجد تغييرات تحتاج إعادة تشغيل. ',h('button',{className:'ac-native-button',onClick:()=>void api.restartDesktop()},'إعادة تشغيل التطبيق')):null,error?h('p',{role:'alert'},error):null);
}
