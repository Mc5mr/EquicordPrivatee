/* SPDX-License-Identifier: GPL-3.0-or-later */
import {app,BrowserWindow,net,protocol,dialog}from 'electron';import fs from 'node:fs';import path from 'node:path';import {spawn}from 'node:child_process';import {pathToFileURL}from 'node:url';
import {randomUUID}from 'node:crypto';
import {activeHost}from './startup-update.mjs';
import {visibleMarker,watchStart,rebuildEngine}from './launch-recovery.mjs';
import {repairBootFiles} from './recover-engine.mjs';
import {prepareProfile} from './session-lifecycle.mjs';
import {firstVoice,setVoicePreference,selectEdition}from './first-voice.mjs';
import {bundledPurify}from './bundled-purify.mjs';
import {applyVoice,requestRecovery}from './voice-install.mjs';
import {channelInfo,channelPaths}from './channels.mjs';import {installHost,injectHost,desktopLaunchArguments}from './host-manager.mjs';
const resources=process.resourcesPath,config=JSON.parse(fs.readFileSync(path.join(resources,'channel.json'),'utf8')),pins=JSON.parse(fs.readFileSync(path.join(resources,'runtime-pins.json'),'utf8')),selected=channelInfo(config.channel);
const appData=app.getPath('appData'),paths=channelPaths({appData,localAppData:process.env.LOCALAPPDATA??path.join(appData,'..','Local'),channel:selected.id}),core=path.join(resources,'artocord.asar'),staticRoot=path.resolve(core,'artocord/static');
// Draw the gateway even if the renderer GPU cache is unusable.
app.disableHardwareAcceleration();
const gatewayData=path.join(appData,'artocord-launcher',selected.id);
try{fs.mkdirSync(gatewayData,{recursive:true});app.setPath('userData',gatewayData);}
catch{dialog.showErrorBox(selected.name,'تعذّر فتح مجلد المشغّل. تأكد إن قرص البيانات متصل وفيه مساحة. [K01]');app.exit(1);throw Error('K01');}
app.setName(selected.name);app.setAppUserModelId(selected.appId);app.on('browser-window-created',(_event,win)=>{win.setAppDetails({appId:selected.appId,appIconPath:path.join(resources,'icon.ico'),appIconIndex:0,relaunchCommand:'\"'+process.execPath+'\"',relaunchDisplayName:selected.name});});
globalThis.__ARTOCORD_NATIVE={channel:selected.id,version:config.version,profileDirectory:paths.profile,licenseDirectory:paths.license,runtimeRoot:paths.runtime,legacyActivation:selected.id==='stable'?path.join(appData,'artocord/activation.json'):undefined};
protocol.registerSchemesAsPrivileged([{scheme:'artocord',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
if(!app.requestSingleInstanceLock()){
 if(!process.argv.includes('--start-minimized'))dialog.showErrorBox('kyvecord','المشغّل مفتوح مسبقًا. إذا ما ظهرت نافذته، أعد تشغيل الجهاز وجرّب قبل فتح الاختصارات القديمة. [K06]');
 app.quit();
}else{
 const minimized=process.argv.includes('--start-minimized');
 let window,loading,lastProgress='',launching=false,runtime;
 const show=()=>{if(window?.isDestroyed())window=undefined;window??=new BrowserWindow({width:540,height:240,resizable:false,autoHideMenuBar:true,title:selected.name,icon:path.join(resources,'icon.ico'),backgroundColor:'#17171a',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});return window;};
 const render=async progress=>{
  const key=progress.step+':'+progress.percent;if(key===lastProgress)return;lastProgress=key;
  if(!window||window.isDestroyed()){show();loading=window.loadFile(path.join(resources,'setup/index.html'));}
  await loading;if(window.isDestroyed())return;
  const detail=progress.step==='verify'?'نتأكد من التفعيل والتحديثات…':progress.step==='engine'?'نراجع ملفات التشغيل…':progress.step==='open'?'ننتظر نافذة التطبيق…':progress.step==='update'?'نحدّث kyvecord والبلوقنات…':progress.step==='install'?'اكتمل التحميل. بنعيد تشغيل التطبيق…':progress.step==='download'?'تحميل ملفات التطبيق…':progress.step==='extract'?'تجهيز ملفات التطبيق…':'جاهز للتشغيل';
  await window.webContents.executeJavaScript('document.getElementById("title").textContent='+JSON.stringify(selected.name+(selected.id==='stable'?'  ·  الرئيسية':'  ·  الثانية'))+';document.getElementById("detail").textContent='+JSON.stringify(detail)+';document.getElementById("progress").value='+Number(progress.percent||0));
 };
 async function launchNative(repair=false){
  if(!minimized)await render({step:'engine',percent:25});
  const running=()=>activeHost(paths.runtime);
  if(repair&&running())throw Error('اقفل النسخة من جنب الساعة أولاً.');
  try{prepareProfile(paths,selected.id);}catch{throw Error('مجلد حسابك المعتاد غير متاح. تأكد إن قرص البيانات متصل وفيه مساحة. ما أنشأنا حساب جديد.');}
  const options={root:paths.runtime,channel:selected.id,pin:pins.hosts[selected.id],fetch:net.fetch,progress:value=>void render(value).catch(()=>{})};
  const host=repair?await rebuildEngine(options,running):await installHost(options);
  const already=running();
  if(!already){
  repairBootFiles(paths.runtime,host);
  try{
   if(process.argv.includes('--restore-voice')&&!fs.existsSync(path.join(paths.runtime,'artocord-voice-pending.json'))){
    const answer=await dialog.showMessageBox({type:'question',message:'استعادة ملفات الصوت الاحتياطية الخاصة بـ '+selected.name+'؟',buttons:['إلغاء','استعادة'],cancelId:0,defaultId:0});
    if(answer.response===1){setVoicePreference(paths.profile,'stock');requestRecovery(paths.runtime,host.directory);}
   }
   if(['remembered','purify'].includes(config.voiceOffer)&&!process.argv.includes('--restore-voice')){
    selectEdition(paths.profile,config.voiceOffer);
    await firstVoice({root:paths.runtime,host:host.directory,profile:paths.profile,source:()=>bundledPurify(core),explicit:process.argv.includes('--use-purify')});
   }
   await applyVoice(paths.runtime,host.directory);
  }catch(error){
   dialog.showErrorBox(selected.name+' · StereoInstaller',error.message);
   if(fs.existsSync(path.join(paths.runtime,'artocord-voice-pending.json')))throw error;
  }
  }
  injectHost({root:paths.runtime,host,coreArchive:core});
  const id=randomUUID(),exe=host.exe;
  if(!minimized)await render({step:'open',percent:90});
  const child=spawn(exe,desktopLaunchArguments(paths.runtime,selected.id,process.argv.includes('--start-minimized'),paths.profile),{cwd:host.directory,detached:true,stdio:'ignore',windowsHide:false,env:{...process.env,KYVE_START_ID:id,EQUICORD_USER_DATA_DIR:paths.profile,DISCORD_USER_DATA_DIR:paths.profile}});
  await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
  if(!minimized&&!already){
   const state=await watchStart({opened:()=>visibleMarker(paths.runtime,id),exited:()=>child.exitCode??child.signalCode});
   if(state!=='opened')throw Error(state==='timeout'?'تأخرت نافذة التطبيق. إذا ما ظهرت، اقفله من جنب الساعة وجرّب الإصلاح. [K04]':'توقف المحرك قبل فتح النافذة. [K03 · '+state+']');
  }
  app.quit();
 }
 async function startSafely(){
  let repair=process.argv.includes('--repair-start');
  for(;;){
   try{return await launchNative(repair);}
   catch(error){
    const busy=activeHost(paths.runtime);
    const reason=error?.code==='ENOSPC'?'مساحة القرص غير كافية. [K02]':String(error?.message||'K05').slice(0,360);
    const answer=await dialog.showMessageBox({type:'warning',title:'kyvecord',message:reason,
     detail:busy?'المحرك شغّال بالخلفية. اقفله من جنب الساعة، أو أعد تشغيل ويندوز إذا ما ظهر.':'الإصلاح ينزّل محرك Discord من جديد ويحتفظ بالقديم على نفس القرص. يبقى حسابك والاشتراك في مكانهما.',
     buttons:busy?['إعادة المحاولة','إغلاق']:['إصلاح التشغيل','إعادة المحاولة','إغلاق'],cancelId:busy?1:2,defaultId:busy?0:1});
    if(answer.response===(busy?1:2)){app.quit();return;}
    repair=!busy&&answer.response===0;
   }
  }
 }
 app.on('second-instance',()=>{if(window&&!window.isDestroyed()){window.show();window.focus();}else runtime?.showActivation();});
 app.on('window-all-closed',()=>{if(!launching)app.quit();});
 app.whenReady().then(async()=>{
  protocol.handle('artocord',request=>{const u=new URL(request.url);if(u.hostname!=='static')return new Response(null,{status:404});let file;try{file=path.resolve(staticRoot,'.'+decodeURIComponent(u.pathname));}catch{return new Response(null,{status:400});}if(!file.startsWith(staticRoot+path.sep)||!fs.existsSync(file))return new Response(null,{status:404});return net.fetch(pathToFileURL(file).href);});
  if(!minimized)await render({step:'verify',percent:8});
  runtime=require(path.join(core,'artocord/runtime.cjs'));
  await runtime.startArtocord({startupRender:config.startupUpdates===true&&!process.argv.includes('--restore-voice')?value=>void render(value).catch(()=>{}):undefined,onReady:async()=>{if(launching)return;launching=true;void startSafely().catch(error=>{dialog.showErrorBox(selected.name,error.message);app.quit();});}});
  if(!launching&&!runtime.isLicensed()&&window&&!window.isDestroyed()){window.destroy();window=undefined;loading=undefined;lastProgress='';}
 }).catch(error=>{dialog.showErrorBox(selected.name,'تعذر تجهيز التطبيق: '+error.message);app.exit(1);});
}
