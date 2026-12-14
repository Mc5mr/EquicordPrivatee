/* SPDX-License-Identifier: GPL-3.0-or-later */
export function restoreSettingsLayout(entries,updater,desktop){
 const list=entries.filter(entry=>entry?.key!=='artocord_updater'&&entry?.key!=='artocord_settings');let index=list.findIndex(entry=>entry?.key==='equicord_updater');
 if(index>=0)list.splice(index,1,updater,desktop);else{index=list.findIndex(entry=>entry?.key==='equicord_themes');list.splice(index<0?list.length:index+1,0,updater,desktop);}
 return list;
}
