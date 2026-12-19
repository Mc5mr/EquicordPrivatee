/* SPDX-License-Identifier: GPL-3.0-or-later */
import {MemoryPanel}from './memory-panel';
const micStatus:Record<string,string>={
 off:'خيارات الصوت في ديسكورد هي اللي تتحكم بالمايك.',
 waiting:'ادخل روم صوتي عشان نقدر نتحقق من إعدادات المايك.',
 confirmed:'خيارات المعالجة الستة مقفلة في الاتصال الحالي.',
 requested:'طلبنا إيقاف المعالجة. المحرّك ما يعرض حالة كل الخيارات.',
 partial:'بعض الخيارات ما استجابت أو ما نقدر نقرأ حالتها. جرّب تطلع من الروم وترجع.',
 unsupported:'هالإصدار ما يتيح لنا التحكم بمعالجة المايك.',
 reconnect:'اطلع من الروم وارجع عشان تستعيد كل إعدادات ديسكورد.'
};
export function DesktopSettings({React,api,mic}:any){
 const micState=React.useSyncExternalStore(mic.subscribe,mic.snapshot);
 const[state,setState]=React.useState(null),[error,setError]=React.useState('');React.useEffect(()=>{void api.desktopSettings().then(setState).catch((e:any)=>setError(e.message));},[]);
 const h=React.createElement,change=async(key:string,value:any)=>{try{setError('');const saved=await api.setDesktopSettings({[key]:value});setState(saved);if(key==='rawMicrophone')mic.enable(saved.values.rawMicrophone===true);}catch(e:any){setError(e.message);}};
 const toggle=(key:string,title:string,description='')=>h('div',{className:'ac-native-setting',key},h('div',null,h('strong',null,title),description?h('p',{className:'ac-native-muted'},description):null),h('button',{type:'button',role:'switch','aria-checked':!!state.values[key],className:'ac-native-switch',onClick:()=>void change(key,!state.values[key])},h('span')));
 const section=(title:string,...children:any[])=>h('section',{className:'ac-native-settings-section'},h('h3',null,title),...children);
 if(!state)return h('p',{role:'status'},error||'جارٍ تحميل إعدادات التطبيق…');
 return h('section',{className:'ac-native-updater',dir:'rtl'},h('h2',null,state.name+' Settings'),h('p',{className:'ac-native-muted'},'إعدادات هذا التطبيق مستقلة عن التطبيق الثاني.'),
 section('الرسائل',toggle('nativeHistory','تحميل الرسائل من Discord مباشرة','إذا علّقت الرسائل، خلّ الخيار شغّال. يوقف تعديلات التحميل في BetterBackreading وMessageLoggerEnhanced بعد إعادة التشغيل.')),
 h(MemoryPanel,{React,api}),
 section('المايك',state.purifySelected?h('div',{className:'ac-native-setting'},h('div',null,h('strong',null,'PURIFY · إيقاف معالجة المايك'),h('p',{className:'ac-native-muted'},'اختيارك محفوظ. إذا اكتمل تنزيل وحدة الصوت والتطبيق مفتوح، اقفله وافتحه مرة ثانية. تقدر ترجع للصوت العادي من StereoInstaller.'))):toggle('rawMicrophone','إيقاف معالجة المايك','يوقف عزل الضوضاء والصدى وضبط مستوى الصوت التلقائي إذا دعمها المحرّك. ممكن اللي معك يسمعون أصوات الغرفة.'),
  h('p',{role:'status',className:'ac-native-muted'},micStatus[micState])),
 section('بدء التشغيل والأداء',h('div',{className:'ac-native-setting'},h('strong',null,'التشغيل مع ويندوز'),h('button',{type:'button',role:'switch','aria-checked':state.autoStart,className:'ac-native-switch',onClick:()=>void api.setAutoStart(!state.autoStart).then(setState).catch((e:any)=>setError(e.message))},h('span'))),toggle('autoStartMinimized','بدء التشغيل مصغّرًا'),toggle('hardwareAcceleration','تسريع العتاد — Hardware Acceleration'),toggle('hardwareVideoAcceleration','فك ترميز الفيديو بالـGPU'),toggle('hardwareVideoEncoding','ترميز مشاركة الشاشة بالـGPU')),
 section('واجهة النافذة',toggle('nativeTitleBar','شريط عنوان النظام'),toggle('staticTitle','اسم ثابت للنافذة'),toggle('enableMenu','شريط القوائم'),toggle('enableShadow','ظل النافذة'),toggle('enableRoundedCorners','زوايا دائرية'),h('label',{className:'ac-native-setting'},'خلفية النافذة',h('select',{value:state.values.transparencyOption,onChange:(e:any)=>void change('transparencyOption',e.target.value)},...['none','mica','acrylic','tabbed'].map(value=>h('option',{value,key:value},value==='none'?'عادي':value))))),
 section('سلوك التطبيق',toggle('tray','أيقونة بجانب الساعة'),toggle('minimizeToTray','التصغير بجانب الساعة عند إغلاق النافذة'),toggle('clickTrayToShowHide','تبديل الإظهار والإخفاء بالنقر على الأيقونة'),toggle('disableMinSize','إلغاء الحد الأدنى لحجم النافذة'),toggle('disableSmoothScroll','تعطيل التمرير السلس'),toggle('middleClickAutoscroll','التمرير بزر الفأرة الأوسط')),
 section('الإشعارات',toggle('appBadge','شارة الإشعارات على الأيقونة'),toggle('enableTaskbarFlashing','وميض شريط المهام عند التنبيه')),
 section('خصوصية الاتصال',h('label',{className:'ac-native-setting'},'سياسة اتصال WebRTC',h('select',{value:state.values.webRTCIPHandlingPolicy,onChange:(e:any)=>void change('webRTCIPHandlingPolicy',e.target.value)},...['default','default_public_interface_only','default_public_and_private_interfaces','disable_non_proxied_udp'].map(value=>h('option',{value,key:value},value==='default'?'الافتراضي':value))))),
 h('p',{className:'ac-native-muted'},'خيارات الصوت والفيديو، الاختصارات والنشاط متاحة أيضًا في إعدادات Discord المعتادة.'),h('div',{className:'ac-native-actions'},h('button',{className:'ac-native-button',onClick:()=>void api.openUpdater()},'التحديثات والتطبيق الثاني'),h('button',{className:'ac-native-button',onClick:()=>void api.openSettingsFolder()},'فتح مجلد الإعدادات')),
 state.restartRequired?h('div',{role:'status'},'توجد تغييرات تحتاج إعادة تشغيل. ',h('button',{className:'ac-native-button',onClick:()=>void api.restartDesktop()},'إعادة تشغيل التطبيق')):null,error?h('p',{role:'alert'},error):null);
}
