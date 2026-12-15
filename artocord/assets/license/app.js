/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id), api = window.Artocord;
let busy = false;
const message = value => $('message').textContent = value || '';
function applyInfo(info){
 $('server').value=info.server;const saved=!!(info.savedActivation||info.licensed);$('activation').hidden=saved;
 $('retry').textContent=info.licensed?'إعادة محاولة فتح التطبيق':'إعادة التحقق من التفعيل المحفوظ';
 $('change-code').hidden=!saved||!!info.licensed;
 $('activation-intro').textContent=saved?'اشتراكك محفوظ على هذا الجهاز. يمكنك إعادة محاولة التشغيل دون إدخال الرمز.':'فعّل اشتراكك لتبدأ. يعمل الرمز على جهاز واحد، وتبدأ مدته من أول تفعيل.';
}

async function run(task) { if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{message('جارٍ التحقق من الاشتراك…');await task();}catch(e){message(String(e.message).replace(/^Error invoking remote method '[^']+': Error: /,''));}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}}
$('activation').addEventListener('submit',event=>{event.preventDefault();run(async()=>{await api.activate($('server').value.trim(),$('code').value.trim());$('code').value='';message('تم التفعيل. جارٍ فتح kyvecord…');});});
$('retry').addEventListener('click',()=>run(()=>api.retry()));$('updater').addEventListener('click',()=>api.openUpdater().catch(e=>message(e.message)));
$('change-code').addEventListener('click',()=>{$('activation').hidden=false;$('change-code').hidden=true;});
if(api){api.onNotice(value=>{message(value);void api.info().then(applyInfo).catch(()=>{});});api.info().then(info=>{applyInfo(info);message(info.error);}).catch(e=>message(e.message));}else{message('تعذر فتح جسر التفعيل الآمن. أعد تثبيت التطبيق.');document.querySelectorAll('button').forEach(b=>b.disabled=true);}
