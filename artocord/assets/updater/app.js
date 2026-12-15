/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id), api = window.Artocord;
const titles = { idle: 'جاهز للتحقق من التحديثات', checking: 'جارٍ التحقق من آخر إصدار', unpublished: 'قناة التحديثات جاهزة', current: 'أنت على آخر إصدار', available: 'تحديث جديد بانتظارك', downloading: 'جارٍ تحميل التحديث', ready: 'التحديث جاهز للتثبيت', installing: 'جارٍ تثبيت التحديث', error: 'تعذر إكمال التحديث' };
const details = { unpublished: 'سيظهر أول تحديث هنا بمجرد نشره. تقدر تتحقق مرة ثانية في أي وقت.', available: 'اضغط تحديث وإعادة التشغيل. يبقى اشتراكك وإعداداتك محفوظين.', ready: 'اكتمل التحميل والتحقق. التثبيت يحتفظ بتفعيلك وإعداداتك.', downloading: 'تقدر تتابع استخدام التطبيق أثناء التحميل.', current: 'ما فيه تحديث أحدث متاح حاليًا.' };
function render(s) {
 document.querySelector('.ac-updater').dataset.state = s.state;
 $('app-name').textContent=s.channel==='second'?'kyvecord 2':'kyvecord';
 $('current').textContent=s.currentVersion || '—'; $('latest').textContent=s.latestVersion || '—';
 $('latest-note').textContent=s.latestVersion ? 'تم التحقق من الإصدار' : 'يتحدث بعد التحقق';
 $('notes').textContent=s.notes || ''; $('notes').hidden=!s.notes; $('empty-notes').hidden=!!s.notes;
 $('status').textContent=titles[s.state] || titles.idle;
 $('detail').textContent=s.error || details[s.state] || 'خلك على أحدث نسخة من kyvecord، من مكان واحد.';
 $('progress-area').hidden=!['downloading','ready'].includes(s.state);
 $('progress').value=s.progress; $('percent').textContent=s.progress+'%';
 const busy=['checking','downloading','installing'].includes(s.state);
 document.querySelector('.ac-state-icon').classList.toggle('ac-spinning',busy);
 $('check').disabled=busy; $('download').hidden=true; $('install').hidden=!['available','ready'].includes(s.state);$('install').disabled=busy;$('install').textContent='تحديث وإعادة التشغيل';
}
for(const [id,method] of [['check','check'],['download','download'],['install','applyUpdate']]) $(id).addEventListener('click',async()=>{
 try { const state=await api[method](); if(state) render(state); } catch(error) { $('detail').textContent=error.message; }
});
if(api) { api.onUpdate(render); api.updateState().then(render).catch(error=>{$('detail').textContent=error.message;}); }
else { $('check').disabled=true; $('detail').textContent='تعذر الوصول إلى خدمة التحديث داخل التطبيق.'; }

function renderCompanion(s){
 $('companion-name').textContent=s.name||'التطبيق الثاني';
 $('companion-status').textContent=s.error||(s.installed?'مثبّت · '+s.installedVersion:titles[s.state]||titles.idle);
 const busy=['checking','downloading','installing'].includes(s.state);
 $('companion-check').hidden=!!s.installed;$('companion-check').disabled=busy;
 $('companion-download').hidden=!!s.installed;$('companion-download').disabled=s.state!=='available';
 $('companion-install').hidden=s.state!=='ready'||s.installed;$('companion-open').hidden=!s.installed;
 $('companion-progress').hidden=s.state!=='downloading';$('companion-progress').value=s.progress||0;
}
if(api?.companionState){
 api.companionState().then(renderCompanion).catch(()=>{$('companion-status').textContent='فعّل اشتراكك أولًا.';});
 api.onCompanion(renderCompanion);
 for(const [id,method]of [['companion-check','checkCompanion'],['companion-download','downloadCompanion'],['companion-install','installCompanion'],['companion-open','openCompanion']])$(id).addEventListener('click',async()=>{try{const state=await api[method]();if(state&&typeof state==='object')renderCompanion(state);}catch(error){$('companion-status').textContent=error.message;}});
}else $('companion').hidden=true;
