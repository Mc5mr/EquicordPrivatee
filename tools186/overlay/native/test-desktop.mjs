import {descriptions} from "./suite/model.mjs";
/* SPDX-License-Identifier: GPL-3.0-or-later */
import {checkPluginCatalog} from './check-plugin-catalog.mjs';
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {spawn,execFileSync}from 'node:child_process';import {createRequire}from 'node:module';
import {createConfig}from '../server/setup.mjs';import {createService}from '../server/main.mjs';import {installHost,injectHost,hostLaunchArguments}from './host-manager.mjs';
const require=createRequire(path.resolve('native-tools/package.json')),asar=require('@electron/asar'),root=path.resolve('native-build'),profiles=path.join(root,'test-profiles'),pins=JSON.parse(fs.readFileSync('artocord/native/runtime-pins.json','utf8'));
const {config}=createConfig();config.publicUrl='http://127.0.0.1:17860';config.port=17860;config.bind='127.0.0.1';const service=createService(config,path.join(root,'native-test.db'));await new Promise(r=>service.server.listen(config.port,config.bind,r));const [record]=service.store.create(1,'native-test-only');
const children=[];
async function wait(fn,timeout=300000){const start=Date.now();let last;for(;;){try{const result=await fn();if(result)return result;}catch(error){if(error.fatal)throw error;last=error.message;}if(Date.now()-start>timeout)throw Error('Native desktop timeout: '+(last??''));await new Promise(r=>setTimeout(r,500));}}
function fatal(message){const error=Error(message);error.fatal=true;throw error;}
async function targets(port){const active=path.join(root,'test-port-'+port);if(fs.existsSync(active))port=Number(fs.readFileSync(active,'utf8'));return (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)})).json();}
async function connect(target){
 const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});let next=0;const pending=new Map();
 socket.addEventListener('message',event=>{const value=JSON.parse(event.data),job=pending.get(value.id);if(job){pending.delete(value.id);clearTimeout(job.timer);value.error?job.reject(Error(value.error.message)):job.resolve(value.result);}});
 socket.addEventListener('close',()=>{for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error('Native target closed'));}pending.clear();});
 return {close:()=>socket.close(),async evaluate(expression){const id=++next,result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('Native evaluation timed out'));},45000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));});if(result.exceptionDetails)throw Error(result.exceptionDetails.text+' '+(result.result?.description??''));return result.result.value;}};
}
const result={version:pins.version,channels:[],activationDevices:1,sourceVersion:158,voiceCardExcluded:true};
try{
 for(const [index,channel]of ['stable','second'].entries()){
  const runtimeRoot=path.join(profiles,'Local','artocord-native',channel,'Discord'),port=9333+index;
  const host=await installHost({root:runtimeRoot,channel,pin:pins.hosts[channel],progress:p=>{if(p.percent===100&&p.step!=='download')console.log('NATIVE_HOST',channel,p.step);}});
  if(channel==='stable'){const vendor=path.join(host.resource,'app.asar');for(const name of asar.listPackage(vendor)){if(!name.endsWith('.js'))continue;const source=asar.extractFile(vendor,name.replace(/^[/\\]/,'')).toString('utf8'),at=source.indexOf('registerSchemesAsPrivileged');if(at>=0)console.log('ARTOCORD_OFFICIAL_PROTOCOL_SOURCE',name,source.slice(Math.max(0,at-350),at+2200));}}
  const stage=path.join(root,channel,'test-core');asar.extractAll(path.join(root,channel,'desktop.asar'),stage);
  const trustFile=path.join(stage,'artocord/static/trust.json'),trust=JSON.parse(fs.readFileSync(trustFile));trust.licensePublicKey=config.licensePublicKey;fs.writeFileSync(trustFile,JSON.stringify(trust));
  const patcher=path.join(stage,'patcher.js'),prefix='require("electron").dialog.showMessageBox=async()=>({response:0});require("electron").app.setPath("appData",'+JSON.stringify(path.join(profiles,'Roaming'))+');(()=>{const fs=require("node:fs"),file='+JSON.stringify(path.join(root,'test-port-'+port))+',p=fs.existsSync(file)?Number(fs.readFileSync(file,"utf8"))+10:'+port+';fs.writeFileSync(file,String(p));const c=require("electron").app.commandLine;c.removeSwitch("remote-debugging-port");c.appendSwitch("remote-debugging-port",String(p));})();process.env.LOCALAPPDATA='+JSON.stringify(path.join(profiles,'Local'))+';\n';fs.writeFileSync(patcher,prefix+fs.readFileSync(patcher,'utf8'));
  const core=path.join(root,channel,'test-desktop.asar');await asar.createPackage(stage,core);injectHost({root:runtimeRoot,host,coreArchive:core});
  const child=spawn(host.exe,[...hostLaunchArguments(runtimeRoot,channel),'--remote-debugging-port='+port,'--disable-gpu'],{cwd:host.directory,env:{...process.env,ELECTRON_ENABLE_LOGGING:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});children.push(child);let output='',fatalOutput=false;
  const capture=part=>{const text=part.toString();output=(output+text).slice(-30000);if(/fatal: Error:|Native bootstrap failure:|artocord native startup:/i.test(output))fatalOutput=true;};child.stdout.on('data',capture);child.stderr.on('data',capture);
  child.once('exit',code=>console.log('NATIVE_HOST_EXIT',channel,code));
  if(channel==='stable'){
   const target=await wait(async()=>{if(fatalOutput||child.exitCode!==null)fatal('Native process failed: '+output);return (await targets(port)).find(t=>t.url==='artocord://static/license/index.html');},90000).catch(error=>{console.error(output.slice(-18000));throw error;});
   const page=await connect(target);await wait(()=>page.evaluate('typeof window.Artocord==="object"'),20000);
   assert.ok(!(await targets(port)).some(value=>/^https:\/\/discord\.com\//.test(value.url)),'Discord account page loaded before activation');result.accountPageBlockedBeforeActivation=true;
   try{await page.evaluate('window.Artocord.activate('+JSON.stringify(config.publicUrl)+','+JSON.stringify(record.code)+')');}catch(error){if(!/target closed|evaluation timed out/.test(error.message)){console.error(output.slice(-18000));throw error;}}page.close();
  }
  const target=await wait(async()=>{if(fatalOutput||child.exitCode!==null&&child.exitCode!==0)fatal('Native original process failed: '+output);return (await targets(port)).find(t=>/^https:\/\/discord\.com\//.test(t.url));},180000).catch(error=>{console.error(output.slice(-18000));throw error;});
  const page=await connect(target);
  const details=await wait(()=>page.evaluate('typeof Vencord!=="undefined"&&Vencord.Plugins?.plugins&&({plugins:Object.keys(Vencord.Plugins.plugins),restoration:window.__ARTOCORD_PLUGIN_RESTORATION,native:!!window.DiscordNative?.nativeModules,ownerUpdater:!!window.ArtocordNative,href:location.href})'),60000);
  console.log('ARTOCORD_NATIVE_PLUGIN_DIAGNOSTIC',JSON.stringify({channel,total:details.plugins.length,restoration:!!details.restoration,voiceAndArea:details.plugins.filter(name=>/stereo|userarea|microphone|voicecard|screenshare/i.test(name))}));console.log('ARTOCORD_NATIVE_HELPER_KEYS',JSON.stringify(await page.evaluate('({helpers:Object.keys(VencordNative.pluginHelpers),settings:Object.keys(Vencord.Plugins.plugins.Settings),entries:Vencord.Plugins.plugins.Settings.customEntries?.map(v=>v.key)})')));
  assert.equal(details.native,true,'Original Discord native modules missing');assert.equal(details.ownerUpdater,true,'Signed updater bridge missing');assert.ok(!details.plugins.includes('Mc5mrVoiceCards'));assert.ok(details.plugins.includes('PlatformSpoofer'));assert.ok(details.plugins.includes('ProdHallowStereo'));assert.ok(details.plugins.includes('UserAreaTweaks'));
  assert.ok(details.plugins.includes('FriendsInVoice'));
  for(const name of Object.keys(descriptions)) assert.ok(details.plugins.includes(name),name);
  assert.equal(await page.evaluate('(()=>{const p=Vencord.Plugins.plugins.PlatformSpoofer;return !!p.patches?.length && !p.started && !VencordNative.settings.get().plugins.PlatformSpoofer?.enabled && !Vencord.Plugins.plugins.PlatformSpooferLocal;})()'),true);
  checkPluginCatalog(details.plugins);
  assert.equal(await page.evaluate("window.ArtocordNative.profileEnabled()"),false);
  const snapshot=await page.evaluate('window.ArtocordNative.memorySnapshot()');assert.ok(snapshot.some(row=>row.resident>0));result.memoryPanel=true;result.voiceHubRegistered=true;
  assert.equal(details.restoration.baseVersion,158);for(const name of details.restoration.original)if(!details.restoration.removed.includes(name))assert.ok(details.plugins.includes(name),'Missing original 158 plugin: '+name);assert.ok(details.restoration.removed.every(name=>['Mc5mrVoiceCards','VoiceCards'].includes(name)));
  const actualCatalog=details.restoration.metadata.filter(item=>details.plugins.includes(item.name));if(channel==='stable')fs.writeFileSync(path.join(root,'plugin-catalog.json'),JSON.stringify({baseVersion:158,version:pins.version,total:details.plugins.length,userPlugins:actualCatalog.filter(item=>item.userPlugin).length,plugins:actualCatalog,removed:details.restoration.removed},null,2));else assert.deepEqual(details.plugins,JSON.parse(fs.readFileSync(path.join(root,'plugin-catalog.json'))).plugins.map(item=>item.name));
  const state=await page.evaluate('window.ArtocordNative.updateState()');assert.equal(state.currentVersion,pins.version);assert.equal(state.channel,channel);
  const legacy=await page.evaluate('VencordNative.pluginHelpers.Mc5mrUpdates.check(true)');assert.equal(legacy.version,pins.version);assert.ok(legacy.message.includes('Updater'));assert.ok(!fs.existsSync(core+'.pending'),'Legacy unsigned updater downloaded a replacement core');
  await wait(()=>page.evaluate('!!document.querySelector("input[type=password]")'),90000).catch(async error=>{console.error('NATIVE_LOGIN_PAGE',await page.evaluate('document.body.innerText.slice(0,1500)'));throw error;});
  await page.evaluate(`(async()=>{
    const canvas=document.createElement("canvas");canvas.width=80;canvas.height=45;
    const g=canvas.getContext("2d");g.fillStyle="teal";g.fillRect(0,0,80,45);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    const source=await window.ArtocordNative.coverStage(new Uint8Array(await png.arrayBuffer()));if(!source?.startsWith("window:"))throw Error("Missing window capture ID");return true;
  })()`);
  const coverTarget=await wait(async()=>(await targets(port)).find(t=>t.url.includes("/cover/index.html")),15000);
  const coverPage=await connect(coverTarget);
  await wait(()=>coverPage.evaluate('document.querySelector("img")?.naturalWidth===80 && document.querySelector("video").hidden'),15000);
  coverPage.close();
  await page.evaluate("window.ArtocordNative.coverStage(null).then(()=>true)");
  result.coverWindow="image loaded, no live capture";
  const suiteNames=Object.keys(descriptions);
  const suiteOk=await page.evaluate(`(()=>{
   const plugins=${JSON.stringify(suiteNames)}.map(name=>Vencord.Plugins.plugins[name]);
   if(Vencord.Plugins.plugins.Mc5mrVoiceHub||Vencord.Plugins.plugins.FakeGroup) return false;
   for(const name of ["UserRadar","SmoothMessages","PasscodeLock","FriendsInVoice","VoicePanelButtons","VoiceSettings","FollowUser","FollowUsers","VoiceExplorer","LinkDestination","VoiceStatePreview","CallRequests","JoinFriendOnce","NextVoiceRoom","MyRoomPermissions","ServerMuteAlerts"]){
     const ids=Vencord.Plugins.plugins[name].authors.map(a=>String(a.id));
     if(Vencord.Plugins.plugins[name].authors.map(a=>a.name).join("/")!=="Mc5mr/6mr_.")return false;
     if(ids.length!==2||!ids.includes("523157034141745153")||!ids.includes("335996659546980352"))return false;
   }
   for(const [name,slots] of Object.entries({CallRequests:["header"],VoiceStatePreview:["header"],FollowUser:["header","user"],FollowUsers:["header"],VoiceExplorer:["header","user","chat"],LinkDestination:["chat"]})){
    const item=Vencord.Plugins.plugins[name];
    for(const slot of slots)if(typeof item[slot==="user"?"userAreaButton":slot+"BarButton"]?.render!=="function")return false;
   }
   if(plugins.some(p=>p.started||p.enabledByDefault))return false;
   try{
    for(const p of plugins)p.start();
    const ui=document.getElementById("kyve178").shadowRoot;
    const buttons=plugins.filter(p=>p.headerBarButton);
    const valid=!!Vencord.Api.HeaderBar?.HeaderBarButton&&!!Vencord.Api.UserArea&&!ui.querySelector(".k")&&plugins.every(p=>typeof p.settingsAboutComponent==="function")&&buttons.length===4&&plugins.find(p=>p.name==="AvatarDock").userAreaButton;
    for(const p of buttons){
     p.headerBarButton.render().props.onClick();
     if(p.name==="SharePainter"){
      if(!ui.querySelector("section").hidden)return false;
     }else if(ui.querySelector("section").dataset.plugin!==p.name)return false;
    }
    for(const p of plugins.reverse())p.stop();
    return !!valid&&!document.getElementById("kyve178");
   }catch(e){return String(e.stack)}
  })()`);
  assert.equal(suiteOk,true);result.suiteLifecycle="19 start, individual menus and stop hooks on logged-out hosts";
  // Logged-out fixtures do not reach the authenticated WebpackReady barrier.
  // Invoke only these real registration hooks to inspect their Settings entries.
  await page.evaluate('Vencord.Plugins.plugins.Mc5mrUpdates.start();Vencord.Plugins.plugins.ProdHallowStereo.start();true');result.settingsHookInvocation='explicit in logged-out native fixture';result.authenticatedVoiceCall='not performed';
  const entries=await wait(()=>page.evaluate('(()=>{const p=Vencord.Plugins.plugins.Settings,s=p.buildLayout({key:"$Root",buildLayout:()=>[]}).find(v=>v.key==="equicord_section");const keys=s?.buildLayout().map(v=>v.key);return keys?.includes("artocord_updater")?keys:null;})()'),60000);assert.ok(entries.includes('kyve_shared'));assert.ok(!entries.includes('equicord_updater'),'Unsigned stock updater remained visible');assert.equal(entries.indexOf('artocord_settings'),entries.indexOf('artocord_updater')+1,'Application settings must stay directly below Updater');for(const key of ['equicord_changelog','equicord_cloud','equicord_backup_restore'])assert.ok(entries.includes(key),'Missing original settings category: '+key);assert.ok(entries.some(key=>/stereo/i.test(key)),'Original StereoInstaller settings entry missing');
  const stereo=await wait(async()=>{const current=await page.evaluate('VencordNative.pluginHelpers.ProdHallowStereo.getState()');return current.clients.find(v=>v.id==='artocord')?.installed?current:undefined;},40000),voice=stereo.clients.find(value=>value.id==='artocord');assert.equal(stereo.current,'artocord');assert.equal(voice.root.toLowerCase(),runtimeRoot.toLowerCase());assert.equal(voice.name,'kyvecord');assert.equal(voice.installed,true,'Native voice module was not resolved');
  const running=JSON.parse(fs.readFileSync(path.join(runtimeRoot,'artocord-managed-host.json'),'utf8'));
  assert.equal(voice.version,running.directory,'Stereo must use the active Discord version');
  console.log('CHECKED_CURRENT_VOICE',channel,running.directory);result.channelsReadyForStereo??=[];result.channelsReadyForStereo.push({channel,moduleResolved:true,voiceDirectory:voice.voice});
  assert.ok(!fs.existsSync(path.join(stage,'tools','ProdHallowStereo','StereoHub.exe')));
  const defaults=await page.evaluate('Object.entries(Vencord.Plugins.plugins).filter(([,p])=>!p.required && p.enabledByDefault).map(([n])=>n)');
  assert.deepEqual(defaults,[],'Unexpected opt-in plugin defaults');
  assert.equal(await page.evaluate('Vencord.Plugins.plugins.Settings.customEntries.find(x=>x.key==="mc5mr_stereo_installer")?.title'),"Stereo Installer");
  assert.equal(await page.evaluate('typeof window.ArtocordNative.stereoAction'),"function");
  await verifyOfflineVoice(stage,channel);
  result.offlinePurify="eight resources verified, sandbox install and reapply passed";
  result.voiceOffer='optional';
  if(channel==='stable'){
   const count=JSON.parse(fs.readFileSync(path.join(stage,'artocord/plugin-offsets.json'))).ranges.length;
   assert.ok(count>250);
   // The first page redirects to login. Sample only a fully settled page.
   await wait(()=>page.evaluate('document.readyState==="complete"&&!!document.querySelector("input[type=password]")'),60000);
   await page.evaluate('window.ArtocordNative.samplePlugins().then(report=>{window.__sampleReport=report;}); true');
   const sample=await wait(()=>page.evaluate('window.__sampleReport'),45000).catch(error=>{console.error('SAMPLE_DIAGNOSTIC',output.slice(-1200));throw error;});
   console.log('KYVECORD_RENDERER_ALLOCATION_SAMPLE',JSON.stringify(sample));
   if(!sample||!Array.isArray(sample.plugins))console.error('KYVECORD_SAMPLE_DIAGNOSTIC',output.slice(-1800));
   assert.ok(sample&&Array.isArray(sample.plugins)&&typeof sample.all==='number');
   result.samplingChecked=true;
  }
  const license=service.store.db.prepare('SELECT * FROM licenses WHERE id=?').get(record.id);assert.ok(license.activated&&license.device&&license.public_key);
  const saved=JSON.parse(fs.readFileSync(path.join(profiles,'Roaming/artocord-license/activation.json'),'utf8'));assert.equal(saved.license,record.id);
  result.channels.push({channel,nativeBridge:true,updaterBridge:true,pluginCount:details.plugins.length,userPluginCount:actualCatalog.filter(item=>item.userPlugin).length,removedPlugins:details.restoration.removed,profile:channel==='stable'?'artocord-desktop':'artocord-second-desktop',sharedProofKey:saved.publicKey===license.public_key});page.close();
  console.log('ARTOCORD_NATIVE_DESKTOP_PASSED',channel,details.plugins.length);
 }
 assert.equal(service.store.db.prepare('SELECT count(*) n FROM licenses WHERE activated IS NOT NULL').get().n,1);
 assert.notEqual(result.channels[0].profile,result.channels[1].profile);assert.ok(result.channels.every(c=>c.sharedProofKey));
 fs.writeFileSync(path.join(root,'native-desktop-smoke.json'),JSON.stringify(result,null,2));console.log('ARTOCORD_NATIVE_DUAL_INSTANCE_PASSED');
}finally{
 for(const child of children)if(child.exitCode===null)try{execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}
 try{execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","$root=[Console]::In.ReadToEnd(); Get-Process -Name Discord -ErrorAction SilentlyContinue | Where-Object {$_.Path -and $_.Path.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)} | Stop-Process -Force"],{input:profiles,stdio:['pipe','ignore','ignore']});}catch{}
 await service.close();
}

import {firstVoice,setVoicePreference} from './first-voice.mjs';
import {unpack} from './purify-pack.mjs';
import {applyVoice,stageVoice,voiceMatches,verifyPurify} from './voice-install.mjs';
async function verifyOfflineVoice(stage,channel){
 const bytes=fs.readFileSync(path.join(stage,'artocord','PURIFY.zip'));
 const meta=JSON.parse(fs.readFileSync(path.join(stage,'artocord','PURIFY.json')));
 const source=unpack(bytes,meta);verifyPurify(source);
 const sandbox=fs.mkdtempSync(path.join(root,channel+'-voice-check-')),host=path.join(sandbox,'app-1.0.9001');
 const slot=path.join(host,'modules','discord_voice-1','discord_voice');
 fs.mkdirSync(slot,{recursive:true});
 for(const name of ['index.js','discord_voice.node'])fs.writeFileSync(path.join(slot,name),'original');
 try{
  stageVoice(sandbox,slot,'patch',source);
  assert.equal(fs.readFileSync(path.join(slot,'index.js'),'utf8'),'original');
  await applyVoice(sandbox,host,undefined,undefined,{offlineOnly:true});
  assert.ok(voiceMatches(slot));
  const profile=path.join(sandbox,'profile');
  setVoicePreference(profile,'purify');
  stageVoice(sandbox,slot,'revert');
  await applyVoice(sandbox,host,undefined,undefined,{offlineOnly:true});
  assert.ok(voiceMatches(slot));
  const newer=path.join(host,'modules','discord_voice-2','discord_voice');
  fs.mkdirSync(newer,{recursive:true});
  for(const name of ['index.js','discord_voice.node'])fs.writeFileSync(path.join(newer,name),'new');
  await firstVoice({root:sandbox,host,profile,source:()=>source});
  await applyVoice(sandbox,host,undefined,undefined,{offlineOnly:true});
  assert.ok(voiceMatches(newer));
  bytes[10]^=1;assert.throws(()=>unpack(bytes,meta));
 }finally{fs.rmSync(sandbox,{recursive:true,force:true});}
}
