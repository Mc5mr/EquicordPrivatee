/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id),api=window.Artocord;
const titles={idle:'جاهز للتحقق.',checking:'جارٍ التحقق…',unpublished:'لم تُنشر تغذية التحديثات بعد. جرّب التحقق لاحقًا.',current:'نسختك محدّثة.',available:'يتوفر تحديث جديد.',downloading:'جارٍ التحميل…',ready:'اكتمل التحميل والتحقق من سلامة الملف.',installing:'جارٍ التثبيت. سيُعاد تشغيل التطبيق تلقائيًا.',error:'تعذر إكمال التحديث.'};
function render(s){$('current').textContent=s.currentVersion;$('latest').textContent=s.latestVersion||'—';$('notes').textContent=s.notes||'لا توجد تغييرات جديدة لعرضها.';$('status').textContent=s.error||titles[s.state]||'';$('progress').hidden=!['downloading','ready'].includes(s.state);$('progress').value=s.progress;$('check').disabled=['checking','downloading','installing'].includes(s.state);$('download').disabled=s.state!=='available';$('install').hidden=s.state!=='ready';}
for(const [id,method]of [['check','check'],['download','download'],['install','install']])$(id).addEventListener('click',()=>{api[method]().then(s=>{if(s)render(s);}).catch(e=>{$('status').textContent=e.message;});});
if(api){api.onUpdate(render);api.updateState().then(render).catch(e=>{$('status').textContent=e.message;});}else $('status').textContent='تعذر فتح جسر التحديث الآمن.';
