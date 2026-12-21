/* SPDX-License-Identifier: GPL-3.0-or-later */
var __acElectron=require('electron/renderer'),__acIpc=__acElectron.ipcRenderer,__acBridge=__acElectron.contextBridge;
var __acListen=function(name,callback){var listener=function(_event,value){callback(value);};__acIpc.on(name,listener);return function(){__acIpc.removeListener(name,listener);};};
__acBridge.exposeInMainWorld('ArtocordNative',{
 paintScreen:function(open,ar){return __acIpc.invoke("artocord:paint-screen",open,ar);},
 coverStage:function(bytes,target){return __acIpc.invoke('artocord:cover-stage',bytes,target);},
 profileEnabled:function(){return __acIpc.invoke('artocord:profile-enabled');},
 selectProfile:function(id,mode,plugins){return __acIpc.invoke('artocord:profile-select',id,mode,plugins);},
 stereoAction:function(action){return __acIpc.invoke('artocord:stereo-action','artocord',action);},
 stereoState:function(){return __acIpc.invoke('artocord:stereo-state');},
 voiceInventory:function(){return __acIpc.invoke('artocord:voice-inventory');},
 nativeHistory:function(){return __acIpc.sendSync('artocord:native-history')!==false;},
 discordUpdate:function(){return __acIpc.invoke('artocord:discord-update-state');},
 onDiscordUpdate:function(callback){return __acListen('artocord:discord-update',callback);},
 applyDiscordUpdate:function(){return __acIpc.invoke('artocord:apply-discord-update');},
 samplePlugins:function(){return __acIpc.invoke('artocord:sample-plugins');},
 usage:function(){return __acIpc.invoke("artocord:usage");},
 memorySnapshot:function(){return __acIpc.invoke('artocord:memory');},
 applyUpdate:function(){return __acIpc.invoke('artocord:apply-update');},desktopSettings:function(){return __acIpc.invoke('artocord:desktop-settings');},setDesktopSettings:function(patch){return __acIpc.invoke('artocord:set-desktop-settings',patch);},setAutoStart:function(enabled){return __acIpc.invoke('artocord:set-auto-start',enabled);},restartDesktop:function(){return __acIpc.invoke('artocord:restart-desktop');},openSettingsFolder:function(){return __acIpc.invoke('artocord:open-settings-folder');},
 openUpdater:function(){return __acIpc.invoke('artocord:open-updater');},updateState:function(){return __acIpc.invoke('artocord:update-state');},
 checkUpdate:function(){return __acIpc.invoke('artocord:check-update');},downloadUpdate:function(){return __acIpc.invoke('artocord:download-update');},installUpdate:function(){return __acIpc.invoke('artocord:install-update');},
 companionState:function(){return __acIpc.invoke('artocord:companion-state');},checkCompanion:function(){return __acIpc.invoke('artocord:check-companion');},downloadCompanion:function(){return __acIpc.invoke('artocord:download-companion');},installCompanion:function(){return __acIpc.invoke('artocord:install-companion');},openCompanion:function(){return __acIpc.invoke('artocord:open-companion');},
 onUpdate:function(callback){return __acListen('artocord:update',callback);},onCompanion:function(callback){return __acListen('artocord:companion',callback);}
});
var __acExpose=__acBridge.exposeInMainWorld;
__acBridge.exposeInMainWorld=function(name,api){
 if(name==='VencordNative'&&api.settings){
  const watcher={};
  for(const op of ['openLog','appendLog','closeLog','revealLog'])watcher[op]=(...args)=>__acIpc.invoke('artocord:performance-log',op,...args);
  api={...api,pluginHelpers:{...api.pluginHelpers,VencordPerformanceWatchdog:watcher}};
  const shared=api.settings;
  let scope;
  api=Object.assign({},api,{settings:Object.assign({},shared,{
   get:function(){
    const data=shared.get();
    if(scope===undefined)scope=__acIpc.sendSync('artocord:plugin-profile');
    if(scope?.error)return {...data,plugins:{}};
    return scope?.plugins?{...data,plugins:scope.plugins}:data;
   },
   set:async function(data,path){
    if(scope?.error)throw Error('Cannot load plugin preferences');
    if(!scope)return shared.set(data,path);
    const scoped=await __acIpc.invoke('artocord:profile-save',scope.generation,scope.plugins?data.plugins:null);
    if(!scoped)return shared.set(data,path);
    scope.plugins=data.plugins;
    if(typeof path==='string'&&(path==='plugins'||path.startsWith('plugins.')))return;
    return shared.set({...data,plugins:shared.get().plugins},path);
   }
  })});
 }
 if(name==='VencordNative'&&api.pluginHelpers&&api.pluginHelpers.Mc5mrUpdates){
  api=Object.assign({},api,{pluginHelpers:Object.assign({},api.pluginHelpers,{Mc5mrUpdates:Object.assign({},api.pluginHelpers.Mc5mrUpdates,{check:async function(){var state=await __acIpc.invoke('artocord:update-state');return {state:'current',version:state.currentVersion,message:'تحديثات التطبيق والبلوقنات من Updater داخل إعدادات kyvecord.'};}})})});
 }
 if(name==='VencordNative'&&api.pluginHelpers&&api.pluginHelpers.ProdHallowStereo){
  api=Object.assign({},api,{pluginHelpers:Object.assign({},api.pluginHelpers,{ProdHallowStereo:{
   getState:function(){return __acIpc.invoke('artocord:stereo-state');},browse:function(){return __acIpc.invoke('artocord:stereo-browse');},queueAction:function(id,action){return __acIpc.invoke('artocord:stereo-action',id,action);},launch:function(){return __acIpc.invoke('artocord:stereo-open-hub');}
  }})});
 }
 return __acExpose.call(this,name,api);
};
