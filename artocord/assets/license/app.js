/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id), api = window.Artocord;
let busy = false;
const message = value => $('message').textContent = value || '';
async function run(task) { if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{message('جارٍ التحقق من الاشتراك…');await task();}catch(e){message(String(e.message).replace(/^Error invoking remote method '[^']+': Error: /,''));}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}}
$('activation').addEventListener('submit',event=>{event.preventDefault();run(async()=>{await api.activate($('server').value.trim(),$('code').value.trim());$('code').value='';message('تم التفعيل. جارٍ فتح artocord…');});});
$('retry').addEventListener('click',()=>run(()=>api.retry()));$('updater').addEventListener('click',()=>api.openUpdater().catch(e=>message(e.message)));
if(api){api.onNotice(message);api.info().then(info=>{$('server').value=info.server;message(info.error);}).catch(e=>message(e.message));}else{message('تعذر فتح جسر التفعيل الآمن. أعد تثبيت التطبيق.');document.querySelectorAll('button').forEach(b=>b.disabled=true);}
