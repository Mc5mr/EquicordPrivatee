/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id), api = window.Artocord;
const titles = { idle: '��� �颥�� �� �颥��', checking: '���� �颥�� �� ��� �����', unpublished: '�럡 �颥�� ��쪡', current: '�� ��� ��� �����', available: '���� ��� ���⟩�', downloading: '���� ����� �颥��', ready: '�颥�� ��� �颣��', installing: '���� ���� �颥��', error: '�㨩 ���� �颥��' };
const details = { unpublished: '���� ��� ���� �� �ꤩ� 묩�. �秩 ����� ꩡ ���� �� �� ��.', available: '��� �靭��� �餧�? �� ����� �� ����� artocord.', ready: '���� �颥��� �颥��. �颣�� 異�� ������� �㧟����.', downloading: '�秩 ����� ������� ����� ��럘 �颥���.', current: '� ��� ���� ���� ꢟ� �����.' };
function render(s) {
 document.querySelector('.ac-updater').dataset.state = s.state;
 $('current').textContent=s.currentVersion || '?'; $('latest').textContent=s.latestVersion || '?';
 $('latest-note').textContent=s.latestVersion ? '�� �颥�� �� �靭���' : '�� �� �颥��';
 $('notes').textContent=s.notes || ''; $('notes').hidden=!s.notes; $('empty-notes').hidden=!!s.notes;
 $('status').textContent=titles[s.state] || titles.idle;
 $('detail').textContent=s.error || details[s.state] || '��� ��� ���� 뫦� �� artocord? �� ��� ퟥ�.';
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
else { $('check').disabled=true; $('detail').textContent='�㨩 ������ ��� ��� �颥�� ���� �����.'; }
