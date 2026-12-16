/* SPDX-License-Identifier: GPL-3.0-or-later
 * Native updater attachment follows Equicord's hostUpdateHook, copyright 2026
 * Vendicated and contributors. artocord retains its licensed core only inside
 * its own isolated runtime directory.
 */
import Module from 'node:module';import fs from './runtime-fs.mjs';import path from 'node:path';import {injectHost}from './host-manager.mjs';import {channelInfo}from './channels.mjs';
export function retainNativeUpdates({root,channel,coreArchive,onUpdate=()=>{}}){
 const info=channelInfo(channel),attached=new WeakSet();let updater;
 function retain(){try{
  if(!updater)return;const versions=updater.queryCurrentVersionsSync?.(),numbers=versions?.current_host??updater.committedHostVersion;
  if(!Array.isArray(numbers)||numbers.length!==3||numbers.some(value=>!Number.isSafeInteger(value)||value<0||value>999999)||typeof updater.rootPath!=='string')return;
  const directory=path.resolve(updater.rootPath,'app-'+numbers.join('.')),relative=path.relative(path.resolve(root),directory);
  if(!relative||path.isAbsolute(relative)||relative.split(path.sep).includes('..'))throw Error('Native update target is outside this artocord app');
  const host={directory,exe:path.join(directory,info.discordExecutable),resource:path.join(directory,'resources'),version:numbers.join('.')};
  if(!fs.existsSync(host.exe)||!fs.existsSync(path.join(host.resource,'app.asar'))&&!fs.existsSync(path.join(host.resource,'_app.asar')))return;
  injectHost({root,host,coreArchive});fs.writeFileSync(path.join(root,'artocord-managed-host.json'),JSON.stringify({channel,directory:relative,version:host.version}));return host.version;
 }catch(error){console.error('artocord native update retention:',error.message);}}
 function attach(value){if(!value||attached.has(value))return;attached.add(value);updater=value;value.on?.('host-updated',()=>{const ready=retain();if(ready)onUpdate(ready);});
  for(const method of ['startCurrentVersionSync','startCurrentVersion']){const original=value[method];if(typeof original!=='function')continue;value[method]=function(...args){retain();const result=original.apply(this,args);if(result?.then)return result.then(value=>{retain();return value;});retain();return result;};}
  retain();
 }
 const originalRequire=Module.prototype.require;let captured=false;
 function intercept(id){const result=originalRequire.call(this,id);if(captured||!String(id).includes('discord_desktop_core'))return result;
  const core=result?.default??result;if(typeof core?.startup!=='function')return result;captured=true;
  const startup=core.startup;core.startup=function(options,...rest){
   const factory=options?.updater;attach(factory?.getUpdater?.());
   if(typeof factory?.tryInitUpdater==='function'){const initialize=factory.tryInitUpdater;factory.tryInitUpdater=function(...args){const value=initialize.apply(this,args);attach(factory.getUpdater?.());return value;};}
   return startup.call(this,options,...rest);
  };
  if(Module.prototype.require===intercept)Module.prototype.require=originalRequire;return result;
 }
 Module.prototype.require=intercept;return retain;
}
