/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id), api = window.Artocord;
const titles = { idle: 'جاهز للتحقق من التحديثات', checking: 'جارٍ التحقق من آخر إصدار', unpublished: 'قناة التحديثات جاهزة', current: 'أنت على آخر إصدار', available: 'تحديث جديد بانتظارك', downloading: 'جارٍ تحميل التحديث', ready: 'التحديث جاهز للتثبيت', installing: 'جارٍ تثبيت التحديث', error: 'تعذر إكمال التحديث' };
const details = { unpublished: 'سيظهر أول تحديث هنا بمجرد نشره. تقدر تتحقق مرة ثانية في أي وقت.', available: 'حمّل الإصدار الجديد، ثم ثبّته وأعد تشغيل artocord.', ready: 'اكتمل التحميل والتحقق. التثبيت يحتفظ بتفعيلك وإعداداتك.', downloading: 'تقدر تتابع استخدام التطبيق أثناء التحميل.', current: 'ما فيه تحديث أحدث متاح حاليًا.' };
function render(s) {
 document.querySelector('.ac-updater').dataset.state = s.state;
 $('current').textContent=s.currentVersion || '—'; $('latest').textContent=s.latestVersion || '—';
 $('latest-note').textContent=s.latestVersion ? 'تم التحقق من الإصدار' : 'يتحدث بعد التحقق';
 $('notes').textContent=s.notes || ''; $('notes').hidden=!s.notes; $('empty-notes').hidden=!!s.notes;
 $('status').textContent=titles[s.state] || titles.idle;
 $('detail').textContent=s.error || details[s.state] || 'خلك على أحدث نسخة من artocord، من مكان واحد.';
 $('progress-area').hidden=!['downloading','ready'].includes(s.state);
 $('progress').value=s.progress; $('percent').textContent=s.progress+'%';
 const busy=['checking','downloading','installing'].includes(s.state);
 document.querySelector('.ac-state-icon').classList.toggle('ac-spinning',busy);
 $('check').disabled=busy; $('download').disabled=s.state!=='available'; $('install').hidden=s.state!=='ready';
}
for(const [id,method] of [['check','check'],['download','download'],['install','install']]) $(id).addEventListener('click',async()=>{
 try { const state=await api[method](); if(state) render(state); } catch(error) { $('detail').textContent=error.message; }
});
if(api) { api.onUpdate(render); api.updateState().then(render).catch(error=>{$('detail').textContent=error.message;}); }
else { $('check').disabled=true; $('detail').textContent='تعذر الوصول إلى خدمة التحديث داخل التطبيق.'; }
