/* SPDX-License-Identifier: GPL-3.0-or-later */
import {checkPluginCatalog} from './check-plugin-catalog.mjs';
// CI-only throwaway builds use the unchanged gateway with test public trust,
// isolated Windows profiles and the verified official Setup bytes. Test keys
// and hooks are never written to the production installers.
import {createServer}from 'node:net';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash,randomUUID}from 'node:crypto';import {createRequire}from 'node:module';import {spawn,execFileSync}from 'node:child_process';
import {createConfig}from '../server/setup.mjs';import {createService}from '../server/main.mjs';import {LicenseClient}from '../common/license-client.mjs';import {APP_ID,sha256,signedEnvelope}from '../common/protocol.mjs';import {initializeSharedIdentity}from './shared-activation.mjs';import {proofStorage}from './secure-storage.mjs';import {channelInfo}from './channels.mjs';import {verifyWindowsArchiveIntegrity}from '../common/pe-integrity.mjs';
const require=createRequire(path.resolve('native-tools/package.json')),asar=require('@electron/asar'),esbuild=require('esbuild'),{build,Platform,Arch}=require('electron-builder');
const root=path.resolve('native-build/packaged-runtime-test'),profiles=path.join(root,'profiles'),pins=JSON.parse(fs.readFileSync('artocord/native/runtime-pins.json'));fs.mkdirSync(root,{recursive:true});fs.mkdirSync('native-release',{recursive:true});
const {config}=createConfig();config.publicUrl='http://127.0.0.1:17861';const service=createService(config,path.join(root,'licenses.db'));await new Promise(r=>service.server.listen(17861,'127.0.0.1',r));
const record=service.store.create(1,'packaged-update-test')[0],identityDirectory=path.join(profiles,'Roaming/artocord-license');
const machine=execFileSync('reg.exe',['query','HKLM\\SOFTWARE\\Microsoft\\Cryptography','/v','MachineGuid'],{encoding:'utf8'}).match(/MachineGuid\s+REG_SZ\s+([a-f0-9-]{32,40})/i)[1];
const device=createHash('sha256').update('artocord-device-v1:'+machine.toLowerCase()).digest('hex'),secureStorage=proofStorage(),initialized=await initializeSharedIdentity({directory:identityDirectory,secureStorage,device}),client=new LicenseClient({identity:initialized.identity,storage:initialized.store,publicKey:config.licensePublicKey});
async function wait(fn,timeout=180000){const start=Date.now();let last;for(;;){try{const value=await fn();if(value)return value;}catch(e){if(e.fatal)throw e;last=e.message;}if(Date.now()-start>timeout)throw Error(last??'Packaged runtime did not open');await new Promise(r=>setTimeout(r,300));}}
// Allocate unused loopback ports independently for every launch, including
// the post-update process. Windows can retain a fixed port after process exit.
const portsPath=path.join(root,'fixture-ports.json'),reserved=new Set();
let gatewayPort,hostPort;
async function available(){
 for(;;){
  const socket=createServer();
  await new Promise((ok,fail)=>{socket.once('error',fail);socket.listen(0,'127.0.0.1',ok);});
  const port=socket.address().port;
  await new Promise(ok=>socket.close(ok));
  if(!reserved.has(port)){reserved.add(port);return port;}
 }
}
async function freshPorts(){
 gatewayPort=await available();hostPort=await available();
 fs.writeFileSync(portsPath,JSON.stringify({gatewayPort,hostPort,spares:[await available(),await available(),await available()]}));
}
function debugging(key){return '(()=>{const fs=require("node:fs"),f='+JSON.stringify(portsPath)+',info=JSON.parse(fs.readFileSync(f,"utf8")),key='+JSON.stringify(key)+';if(key==="hostPort"){if(info.opened)info.hostPort=info.spares.shift();info.opened=true;fs.writeFileSync(f,JSON.stringify(info));}e.app.commandLine.removeSwitch("remote-debugging-port");e.app.commandLine.appendSwitch("remote-debugging-port",String(info[key]));})();';}
async function targets(port){if(port===hostPort)port=JSON.parse(fs.readFileSync(portsPath)).hostPort;return(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json();}
async function evaluate(target,expression){const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Packaged runtime evaluation timed out')),12000);socket.addEventListener('message',event=>{const data=JSON.parse(event.data);if(data.id!==1)return;clearTimeout(timer);if(data.error)reject(Error('Evaluation: '+data.error.message));else if(data.result?.exceptionDetails)reject(Error(data.result.exceptionDetails.text));else resolve(data.result?.result?.value);});socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});}finally{socket.close();}}
// Anonymous fixture only. A reload can detach CDP between transaction
// commit and the result event. A new nonce distinguishes this exact write
// from a different channel or a previously persisted browser profile.
const nonces=new Map();
async function verifyStore(target,channel,create) {
 if(create)nonces.set(channel,channel+'-'+randomUUID());
 const marker=nonces.get(channel);assert.ok(marker);
 const expression=`new Promise((resolve,reject)=>{
    const marker=${JSON.stringify(marker)}, create=${create};
    if(location.origin!=='https://discord.com'||document.readyState==='loading'||!window.ArtocordNative)return resolve(null);
    const open=indexedDB.open("kyve-fixture-storage",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("sentinels");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
       const db=open.result, tx=db.transaction("sentinels",create?"readwrite":"readonly"), store=tx.objectStore("sentinels");
       const prior=store.get("channel");
       let conflict=false;
       prior.onsuccess=()=>{
          if(create && prior.result===undefined)store.add(marker,"channel");
          else if(prior.result!==marker)conflict=true;
       };
       tx.oncomplete=()=>{
          const check=db.transaction("sentinels","readonly"), read=check.objectStore("sentinels").get("channel");
          check.oncomplete=()=>{db.close();resolve({conflict,verified:read.result===marker});};
          check.onabort=()=>reject(check.error);
       };
       tx.onabort=()=>reject(tx.error);
    };
 })`;
 const result=await wait(async()=>{
   const pages=await targets(hostPort);
   const live=pages.find(x=>x.id===target.id&&/^https:\/\/discord\.com\//.test(x.url))??pages.find(x=>/^https:\/\/discord\.com\//.test(x.url));
   if(!live)return;
   return await evaluate(live,expression);
 },45000);
 assert.deepEqual(result,{conflict:false,verified:true},channel+' fixture must survive relaunch and stay isolated');
}
function stopHosts(){const script="$root=[Console]::In.ReadToEnd();Get-Process -Name Discord -ErrorAction SilentlyContinue|Where-Object { $_.Path -and $_.Path.StartsWith($root,[StringComparison]::OrdinalIgnoreCase) }|Stop-Process -Force";try{execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{input:profiles,stdio:['pipe','ignore','ignore'],windowsHide:true});}catch{}}
const report={version:pins.version,savedActivationReused:true,codeEntryCount:0,channels:[]};
const nextVersion=(Number(pins.version.split('.')[0])+1)+'.0.0',nextName='artocord-Setup-'+nextVersion+'.exe',nextInstaller=path.join(root,nextName),feed=path.join(root,'fixture-feed.json');let installedFixture;
function register(channel,directory,version){for(const [key,value]of [['InstallDir',directory],['Version',version]])execFileSync('reg.exe',['add','HKCU\\Software\\artocord\\Channels\\'+channel,'/v',key,'/t','REG_SZ','/d',value,'/f'],{stdio:'ignore'});}
function windowIdentity(channel){return JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',path.resolve('artocord/native/test-window-identity.ps1'),'-RuntimeRoot',path.join(profiles,'Local/artocord-native',channel)],{encoding:'utf8',windowsHide:true}));}
try{
 await client.activate(config.publicUrl,record.code);const original=initialized.store.read();assert.equal(original.license,record.id);
 const setup=path.join(root,'official-setup.exe'),download=await fetch(pins.hosts.stable.url,{signal:AbortSignal.timeout(240000)});assert.equal(download.status,200);fs.writeFileSync(setup,Buffer.from(await download.arrayBuffer()));assert.equal(fs.statSync(setup).size,pins.hosts.stable.size);assert.equal(createHash('sha256').update(fs.readFileSync(setup)).digest('hex'),pins.hosts.stable.sha256);
 for(const[index,channel]of ['stable','second'].entries()){
  const info=channelInfo(channel),stage=path.join(root,channel,'core'),project=path.join(root,channel,'launcher'),coreResources=path.join(root,channel,'core-resources');fs.mkdirSync(project,{recursive:true});fs.mkdirSync(coreResources,{recursive:true});asar.extractAll(path.resolve('native-build',channel,'desktop.asar'),stage);
  const trustFile=path.join(stage,'artocord/static/trust.json'),trust=JSON.parse(fs.readFileSync(trustFile));trust.licensePublicKey=config.licensePublicKey;trust.updatePublicKey=config.updatePublicKey;fs.writeFileSync(trustFile,JSON.stringify(trust));
  const profilePrefix='const e=require("electron");e.app.setPath("appData",'+JSON.stringify(path.join(profiles,'Roaming'))+');process.env.LOCALAPPDATA='+JSON.stringify(path.join(profiles,'Local'))+';';
  const updateURL='https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v'+nextVersion.split('.')[0]+'/'+nextName;
  const networkPrefix='const nf=e.net.fetch.bind(e.net),ff=require("node:fs");e.net.fetch=(u,o)=>{const url=String(u);if(url==='+JSON.stringify(pins.hosts[channel].url)+')return Promise.resolve(new Response(ff.readFileSync('+JSON.stringify(setup)+')));if('+JSON.stringify(channel)+'==="stable"&&url.endsWith("/artocord-updates/stable.json")&&ff.existsSync('+JSON.stringify(feed)+'))return Promise.resolve(new Response(ff.readFileSync('+JSON.stringify(feed)+')));if(url==='+JSON.stringify(updateURL)+'&&ff.existsSync('+JSON.stringify(nextInstaller)+'))return Promise.resolve(new Response(ff.readFileSync('+JSON.stringify(nextInstaller)+')));return url.startsWith("https://raw.githubusercontent.com/")?Promise.resolve(new Response("",{status:404})):nf(u,o);};\n';
  const diagnostics='const dl='+JSON.stringify(path.join(root,'native-startup.log'))+';process.on("uncaughtExceptionMonitor",error=>ff.appendFileSync(dl,String(error.stack)+"\\n"));const ce=console.error;console.error=(...args)=>{ff.appendFileSync(dl,args.join(" ")+"\\n");ce(...args);};e.app.on("before-quit",()=>ff.appendFileSync(dl,"before-quit "+process.pid+"\\n"));';
  const corePrefix=profilePrefix+debugging('hostPort')+networkPrefix+diagnostics;
  const patcher=path.join(stage,'patcher.js');fs.writeFileSync(patcher,corePrefix+fs.readFileSync(patcher));const core=path.join(coreResources,'artocord.asar');await asar.createPackage(stage,core);
  const gatewayDiagnostics='e.dialog.showErrorBox=(title,msg)=>console.error("launcher error",title,msg);e.app.on("web-contents-created",(_ev,contents)=>contents.on("did-finish-load",()=>console.error("launcher loaded",contents.getURL().split("?")[0])));';
  const prefix=profilePrefix+debugging('gatewayPort')+networkPrefix+diagnostics;
  await esbuild.build({stdin:{contents:prefix+gatewayDiagnostics+'require("./artocord/native/gateway.mjs");',resolveDir:process.cwd()},outfile:path.join(project,'main.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',external:['electron']});
  fs.writeFileSync(path.join(project,'package.json'),JSON.stringify({name:'artocord-runtime-fixture-'+channel,version:pins.version,main:'main.cjs',description:'CI-only packaged setup regression',author:'Mc5mr',license:'GPL-3.0-or-later'}));fs.writeFileSync(path.join(project,'channel.json'),JSON.stringify({channel,version:pins.version}));
  const include=path.join(project,'channels.nsh');
  async function packageFixture(version,dist,target){
   const pkg=JSON.parse(fs.readFileSync(path.join(project,'package.json')));pkg.version=version;fs.writeFileSync(path.join(project,'package.json'),JSON.stringify(pkg));fs.writeFileSync(path.join(project,'channel.json'),JSON.stringify({channel,version,startupUpdates:true}));
   fs.writeFileSync(include,'!macro customInstall\n WriteRegStr HKCU "Software\\artocord\\Channels\\'+channel+'" "InstallDir" "$INSTDIR"\n WriteRegStr HKCU "Software\\artocord\\Channels\\'+channel+'" "Version" "'+version+'"\n!macroend\n!macro customUnInstall\n DeleteRegKey HKCU "Software\\artocord\\Channels\\'+channel+'"\n!macroend\n');
   await build({targets:Platform.WINDOWS.createTarget([target],Arch.x64),projectDir:project,publish:'never',config:{compression:'store',appId:info.appId,productName:'artocord fixture '+channel,executableName:info.executable.replace(/\.exe$/,''),electronVersion:'45.6.1',directories:{output:dist},files:['main.cjs','package.json'],extraResources:[{from:coreResources,to:'.',filter:['artocord.asar']},{from:path.join(project,'channel.json'),to:'channel.json'},{from:path.resolve('artocord/native/runtime-pins.json'),to:'runtime-pins.json'},{from:path.resolve('artocord/native/icons/'+channel+'.ico'),to:'icon.ico'},{from:path.resolve('artocord/native/setup.html'),to:'setup/index.html'}],asar:true,npmRebuild:false,artifactName:channel==='stable'?'artocord-Setup-'+version+'.exe':'artocord-Second-Setup-'+version+'.exe',win:{signAndEditExecutable:true,icon:path.resolve('artocord/native/icons/'+channel+'.ico')},nsis:{oneClick:false,perMachine:false,allowToChangeInstallationDirectory:true,deleteAppDataOnUninstall:false,runAfterFinish:version===nextVersion,include},electronFuses:{runAsNode:false,enableNodeOptionsEnvironmentVariable:false,enableNodeCliInspectArguments:false,enableEmbeddedAsarIntegrityValidation:true,onlyLoadAppFromAsar:true}}});
  }
  const dist=path.join(root,channel,'dist');await packageFixture(pins.version,dist,channel==='stable'?'nsis':'dir');let exe=path.join(dist,'win-unpacked',info.executable);verifyWindowsArchiveIntegrity(exe,[{path:'resources/app.asar',file:path.join(dist,'win-unpacked/resources/app.asar')},{path:'resources/artocord.asar',file:path.join(dist,'win-unpacked/resources/artocord.asar')}]);
  if(channel==='stable'){installedFixture=path.join(root,'installed-stable');execFileSync(path.join(dist,'artocord-Setup-'+pins.version+'.exe'),['/S','/D='+installedFixture],{stdio:'ignore',timeout:180000});exe=path.join(installedFixture,info.executable);}else register(channel,path.join(dist,'win-unpacked'),pins.version);
  let identity,pluginCount;
  for(let pass=0;pass<2;pass++){
   await freshPorts();
   const child=spawn(exe,['--disable-gpu'],{stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,ELECTRON_ENABLE_LOGGING:'1'}});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',b=>output=(output+b.toString()).slice(-15000));
   try{
    const target=await wait(async()=>{
       try{const diagnostic=fs.readFileSync(path.join(root,'native-startup.log'),'utf8');if(diagnostic.includes('InconsistentInstallerState'))throw Object.assign(Error('Discord host installer conflict'),{fatal:true});}catch(e){if(e.fatal)throw e;}
       try{const pages=await targets(gatewayPort);assert.ok(!pages.some(p=>p.url==='artocord://static/license/index.html'),'Saved activation unexpectedly opened the code form');}catch(error){if(/code form/.test(error.message)){error.fatal=true;throw error;}}const pages=await targets(hostPort);assert.ok(!pages.some(p=>p.url==='artocord://static/license/index.html'),'Native saved activation opened the code form');return pages.find(p=>/^https:\/\/discord\.com\//.test(p.url));},360000).catch(error=>{
       const log=path.join(root,'native-startup.log'),runtime=path.join(profiles,'Local','artocord-native',channel,'Discord');
       console.log('LAUNCH_DIAGNOSTIC',channel,pass,child.exitCode,fs.existsSync(runtime)?fs.readdirSync(runtime):'no host',fs.existsSync(log)?fs.readFileSync(log,'utf8').slice(-2500):'no log');
       throw Error(error.message+' '+output);
    });
    const data=await wait(()=>evaluate(target,'typeof Vencord!=="undefined"&&({plugins:Object.keys(Vencord.Plugins.plugins),voiceCard:!!Vencord.Plugins.plugins.Mc5mrVoiceCards,version:window.ArtocordNative?true:false})'));pluginCount=checkPluginCatalog(data.plugins);assert.equal(data.voiceCard,false);assert.equal(data.version,true);
    identity=await wait(()=>{const value=windowIdentity(channel);return value.appId===info.appId&&value.icon&&value.relaunch?value:undefined;});assert.equal(identity.appId,info.appId);assert.ok(identity.icon.includes('icon-'+pins.version+'.ico'));assert.ok(identity.relaunch.includes(info.executable));assert.ok(identity.title.startsWith(info.name));const iconPath=(identity.icon.match(/^(.*),-?\d+$/)?.[1]??identity.icon).replace(/^\"|\"$/g,'');assert.equal(sha256(fs.readFileSync(iconPath)),sha256(fs.readFileSync('artocord/native/icons/'+channel+'.ico')));
    if(channel==='stable' && pass===1)await evaluate(target,'window.ArtocordNative.setDesktopSettings({staticTitle:true})');
    const seen=path.join(profiles,'Local','artocord-native',channel,'Discord','kyve-started.json');
    await wait(()=>fs.existsSync(seen)&&fs.statSync(seen).size===36&&child.exitCode===0,40000);
    fs.unlinkSync(seen);console.log('KYVE_VISIBLE_RECEIPT_AND_EXIT',channel,pass);
    await verifyStore(target,channel,pass===0);
    const history=await evaluate(target,'({active:window.ArtocordNative.nativeHistory(),hooks:[...(Vencord.Plugins.plugins.BetterBackreading.patches||[]),...(Vencord.Plugins.plugins.MessageLoggerEnhanced.patches||[])].filter(p=>String(p.find).includes("MessageManager.initialFetch")||String(p.find).includes("_tryFetchMessagesCached")).length})');
    assert.equal(history.active,true);assert.equal(history.hooks,0);
    console.log('NATIVE_HISTORY_PASSED',channel,pass);
    const saved=initialized.store.read();assert.equal(saved.publicKey,original.publicKey);assert.equal(saved.license,original.license);assert.equal(saved.server,config.publicUrl);console.log('ARTOCORD_PACKAGED_RUNTIME_SAVED_ACTIVATION_PASSED',channel,pass===0?'fresh-extraction':'restart');
   }finally{if(child.exitCode===null)try{execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}stopHosts();await wait(async()=>{try{await targets(hostPort);return false;}catch{return true;}},15000);}
  }
  if(channel==='stable'){
   fs.writeFileSync(path.join(stage,'artocord/channel.json'),JSON.stringify({channel,version:nextVersion}));await asar.createPackage(stage,core);const nextDist=path.join(root,channel,'next-dist');await packageFixture(nextVersion,nextDist,'nsis');fs.copyFileSync(path.join(nextDist,nextName),nextInstaller);const bytes=fs.readFileSync(nextInstaller);
   fs.writeFileSync(feed,JSON.stringify(signedEnvelope({app:APP_ID,v:1,version:nextVersion,channel,notes:'CI-only real silent update',asset:{url:updateURL,size:bytes.length,sha256:sha256(bytes)}},config.updatePrivateKey)));
   await freshPorts();
   execFileSync('reg.exe',['delete','HKCU\\Software\\artocord\\Channels\\stable','/f']);
   const child=spawn(exe,['--disable-gpu'],{stdio:'ignore',windowsHide:true});
   try{
    await wait(async()=>{const pages=await targets(hostPort);assert.ok(!pages.some(p=>p.url==='artocord://static/license/index.html'));const target=pages.find(p=>/^https:\/\/discord\.com\//.test(p.url));if(!target)return;const state=await evaluate(target,'window.ArtocordNative.updateState()');if(state.currentVersion!==nextVersion)return;await verifyStore(target,channel,false);const prefs=await evaluate(target,'window.ArtocordNative.desktopSettings()');assert.equal(prefs.values.staticTitle,true);return true;},240000).catch(error=>{const status=path.join(profiles,'Roaming/artocord-desktop/updates/install-status.json');let detail='';for(const file of [status,path.join(profiles,'Roaming/artocord-desktop/updates/installer-handoff.log'),path.join(root,'native-startup.log'),path.join(installedFixture,'resources/channel.json')]){try{detail+='\n'+path.basename(file)+': '+fs.readFileSync(file,'utf8').slice(-12000);}catch{}}throw Error(error.message+' Installer status: '+detail);});
    assert.equal(initialized.store.read().publicKey,original.publicKey);assert.equal(initialized.store.read().license,original.license);report.onStartup=true;report.silentUpdateRestart='passed';report.updateWithoutRegistry=true;console.log('ARTOCORD_REAL_SILENT_UPDATE_RESTART_PASSED',pins.version,nextVersion);
   }finally{if(child.exitCode===null)try{execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}stopHosts();}
  }
  report.channels.push({channel,freshExtraction:'passed',restartWithoutCode:'passed',browserStorage:'isolated-and-persistent',sharedProofKey:true,pluginCount,windowsIdentity:identity});
 }
 assert.notEqual(report.channels[0].windowsIdentity.appId,report.channels[1].windowsIdentity.appId);assert.equal(report.silentUpdateRestart,'passed');
 assert.equal(service.store.db.prepare('SELECT count(*) n FROM licenses WHERE activated IS NOT NULL').get().n,1);fs.writeFileSync('native-release/artocord-packaged-runtime-smoke.json',JSON.stringify(report,null,2));
}finally{stopHosts();if(installedFixture&&fs.existsSync(installedFixture)){const uninstaller=fs.readdirSync(installedFixture).find(name=>/^Uninstall.*\.exe$/i.test(name));if(uninstaller)try{execFileSync(path.join(installedFixture,uninstaller),['/S'],{stdio:'ignore',timeout:120000});await wait(()=>!fs.existsSync(path.join(installedFixture,'artocord.exe')),30000);}catch{}}await service.close();}
