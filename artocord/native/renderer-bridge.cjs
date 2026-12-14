/* SPDX-License-Identifier: GPL-3.0-or-later */
var __acElectron=require('electron/renderer'),__acIpc=__acElectron.ipcRenderer,__acBridge=__acElectron.contextBridge;
var __acListen=function(name,callback){var listener=function(_event,value){callback(value);};__acIpc.on(name,listener);return function(){__acIpc.removeListener(name,listener);};};
__acBridge.exposeInMainWorld('ArtocordNative',{
 openUpdater:function(){return __acIpc.invoke('artocord:open-updater');},updateState:function(){return __acIpc.invoke('artocord:update-state');},
 checkUpdate:function(){return __acIpc.invoke('artocord:check-update');},downloadUpdate:function(){return __acIpc.invoke('artocord:download-update');},installUpdate:function(){return __acIpc.invoke('artocord:install-update');},
 companionState:function(){return __acIpc.invoke('artocord:companion-state');},checkCompanion:function(){return __acIpc.invoke('artocord:check-companion');},downloadCompanion:function(){return __acIpc.invoke('artocord:download-companion');},installCompanion:function(){return __acIpc.invoke('artocord:install-companion');},openCompanion:function(){return __acIpc.invoke('artocord:open-companion');},
 onUpdate:function(callback){return __acListen('artocord:update',callback);},onCompanion:function(callback){return __acListen('artocord:companion',callback);}
});
var __acExpose=__acBridge.exposeInMainWorld;
__acBridge.exposeInMainWorld=function(name,api){
 if(name==='VencordNative'&&api.pluginHelpers&&api.pluginHelpers.StereoInstaller){
  var original=api.pluginHelpers.StereoInstaller;
  api=Object.assign({},api,{pluginHelpers:Object.assign({},api.pluginHelpers,{StereoInstaller:Object.assign({},original,{detect:async function(){return __acIpc.invoke('artocord:native-runtime-root');},clients:async function(){
   var clients=await original.clients(),root=await __acIpc.invoke('artocord:native-runtime-root'),state=await __acIpc.invoke('artocord:update-state'),name=state.channel==='second'?'artocord 2':'artocord';
   try{var own=await original.inspect(root);return [Object.assign({},own,{name:name}),...clients.filter(function(value){return value.root!==root;})];}catch(error){return [{name:name,root:root,version:'Voice module pending',compatible:false,patched:false,nativePatchSupported:false,reason:String(error.message||error)},...clients.filter(function(value){return value.root!==root;})];}
  }})})});
 }
 return __acExpose.call(this,name,api);
};
