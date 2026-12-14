/* SPDX-License-Identifier: GPL-3.0-or-later */
const {contextBridge,ipcRenderer}=require('electron/renderer');
const __acListen=(name,callback)=>{const listener=(_event,value)=>callback(value);ipcRenderer.on(name,listener);return()=>ipcRenderer.removeListener(name,listener);};
const __acApi={
 info:()=>ipcRenderer.invoke('artocord:license-info'),activate:(server,code)=>ipcRenderer.invoke('artocord:activate',server,code),retry:()=>ipcRenderer.invoke('artocord:retry-license'),
 applyUpdate:()=>ipcRenderer.invoke('artocord:apply-update'),
 openUpdater:()=>ipcRenderer.invoke('artocord:open-updater'),updateState:()=>ipcRenderer.invoke('artocord:update-state'),
 check:()=>ipcRenderer.invoke('artocord:check-update'),download:()=>ipcRenderer.invoke('artocord:download-update'),install:()=>ipcRenderer.invoke('artocord:install-update'),
 companionState:()=>ipcRenderer.invoke('artocord:companion-state'),checkCompanion:()=>ipcRenderer.invoke('artocord:check-companion'),downloadCompanion:()=>ipcRenderer.invoke('artocord:download-companion'),installCompanion:()=>ipcRenderer.invoke('artocord:install-companion'),openCompanion:()=>ipcRenderer.invoke('artocord:open-companion'),
 onUpdate:callback=>__acListen('artocord:update',callback),onNotice:callback=>__acListen('artocord:notice',callback),onCompanion:callback=>__acListen('artocord:companion',callback)
};
contextBridge.exposeInMainWorld('Artocord',__acApi);
