import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const dependencyRoot=process.env.VOICE_UI_DEPS;
assert.ok(dependencyRoot,'VOICE_UI_DEPS is required');
const require=createRequire(path.join(dependencyRoot,'package.json'));
const {build}=require('esbuild'),puppeteer=require('puppeteer-core');
const folder=path.resolve(process.env.VOICE_CARDS_FOLDER || 'private-pilot/voice146');
// Model Discord's Flux contract rather than silently accepting an incomplete store.
const common=`import * as React from 'react';import * as ReactDOM from 'react-dom';export{React,ReactDOM};export const FluxDispatcher={wait:fn=>fn()};export function useStateFromStores(stores,snapshot){for(const store of stores){if(typeof store.addReactChangeListener!=='function'||typeof store.removeReactChangeListener!=='function')throw Error('Not a Discord Flux store');}return React.useSyncExternalStore(callback=>{for(const store of stores)store.addReactChangeListener(callback);return()=>{for(const store of stores)store.removeReactChangeListener(callback);};},snapshot);}`;
const runtime=`const listeners=new Set();const state={revision:0,config:{card:'silver',room:8,amount:20,eq:[0,0,0,0,0,0,0],level:.85,microphone:'',output:''},devices:[],status:'stopped',message:'Stopped',memoryBytes:0};const emit=()=>{state.revision++;for(const callback of listeners)callback();};export const VoiceCardStore={addChangeListener:fn=>listeners.add(fn),removeChangeListener:fn=>listeners.delete(fn)};export const getVoiceCardState=()=>state;export function updateVoiceConfig(patch){Object.assign(state.config,patch);emit();}export const refreshVoiceDevices=async()=>{state.devices=[{kind:'audioinput',deviceId:'physical',label:'FIFINE K688'},{kind:'audioinput',deviceId:'sonar',label:'SteelSeries Sonar - Microphone'},{kind:'audioinput',deviceId:'vm',label:'VoiceMeeter Output'},{kind:'audiooutput',deviceId:'virtual',label:'CABLE Input (VB-Audio Virtual Cable)'}];emit();};export const startVoiceCards=async()=>{state.status='active';state.memoryBytes=16777216;state.message='Active';emit();};export const stopVoiceCards=async()=>{state.status='stopped';state.memoryBytes=0;emit();};export const enableVoiceCards=async()=>{};export const disableVoiceCards=async()=>{};export const voiceConnectionChanged=()=>{};window.cardFixture={state,listeners};`;
const virtual={'@webpack/common':common,'@api/Settings':'export const definePluginSettings=x=>({def:x});','@utils/types':'export const OptionType={COMPONENT:1};export default value=>value;'};
const componentHost=path.resolve('src/components/settings/tabs/plugins/components/ComponentSetting.tsx');
assert.ok(fs.existsSync(componentHost),'Test must use the client settings component host');
const bundle=await build({stdin:{contents:`import * as React from 'react';import {createRoot} from 'react-dom/client';import plugin from ${JSON.stringify(path.join(folder,'index.tsx'))};import {ComponentSetting} from ${JSON.stringify(componentHost)};const Button=plugin.headerBarButton.render;function SettingsHost(){return React.createElement(ComponentSetting,{setting:plugin.settings.def.cards,onChange:()=>{},closePluginSettings:()=>{}});}const root=createRoot(document.getElementById('button'));root.render(React.createElement(location.hash==='#settings'?SettingsHost:Button));window.unmountCards=()=>root.unmount();`,resolveDir:folder},platform:'browser',format:'esm',bundle:true,write:false,nodePaths:[path.join(dependencyRoot,'node_modules')],plugins:[{name:'settings-and-header-fixture',setup(b){b.onResolve({filter:/^@/},args=>args.path in virtual?{path:args.path,namespace:'fixture'}:undefined);b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:virtual[args.path],resolveDir:dependencyRoot}));b.onResolve({filter:/^\.\/runtime$/},()=>({path:'runtime',namespace:'fixture-runtime'}));b.onLoad({filter:/.*/,namespace:'fixture-runtime'},()=>({contents:runtime,resolveDir:dependencyRoot}));b.onLoad({filter:/style\.css$/},()=>({contents:'',loader:'js'}));}}]});
const executablePath=[process.env.CHROME_PATH,'/usr/bin/google-chrome','/opt/google/chrome/chrome','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(p=>fs.existsSync(p));
assert.ok(executablePath);
const browser=await puppeteer.launch({executablePath,headless:true,args:['--no-sandbox','--disable-gpu']});
try{
 for(const mode of ['settings','header']){
  const page=await browser.newPage();await page.setViewport({width:1200,height:1000});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.setContent('<html><head><style>'+fs.readFileSync(path.join(folder,'style.css'),'utf8')+'body{background:#0e0e13;color:#eee;font-family:Arial}#header{height:28px;overflow:hidden;transform:translateZ(0)}#settings{width:640px;max-width:calc(100vw - 48px);margin:24px auto}</style></head><body><div id="'+(mode==='header'?'header':'settings')+'"><div id="button"></div></div></body></html>');
  if(mode==='settings')await page.evaluate(()=>{location.hash='settings';});
  await page.addScriptTag({content:bundle.outputFiles[0].text,type:'module'});
  if(mode==='header'){await page.waitForSelector('button[aria-label="كروت الصوت"]');await page.click('button[aria-label="كروت الصوت"]');}
  await page.waitForSelector('.mc5mr-voice-panel');
  assert.equal(await page.$$eval('.mc5mr-voice-card',n=>n.length),6,mode+' must display all voice cards');
  if(mode==='header')assert.equal(await page.$eval('.mc5mr-voice-backdrop',n=>n.parentElement===document.body),true);
  for(const id of ['silver','silver-soft','studio','warm','broadcast','flat']){
   await page.click('[data-voice-card="'+id+'"]');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.card),id,'Every card button updates its preset');
  }
  await page.click('[data-voice-card="warm"]');
  assert.equal(await page.evaluate(()=>window.cardFixture.state.config.card),'warm');
  await page.click('.mc5mr-voice-secondary');await page.waitForSelector('option[value="physical"]');
  await page.select('[aria-label="المايك الحقيقي"]','sonar');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.microphone),'sonar');await page.select('[aria-label="المايك الحقيقي"]','vm');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.microphone),'vm');await page.select('[aria-label="المايك الحقيقي"]','physical');await page.select('[aria-label="إخراج المؤثرات"]','virtual');
  await page.select('[aria-label="غرفة الصدى"]','2');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.room),2);
  await page.focus('[aria-label="كمية الصدى"]');await page.keyboard.press('End');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.amount),100);
  await page.focus('[aria-label="مستوى الإخراج"]');await page.keyboard.press('End');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.level),2);
  await page.click('.mc5mr-voice-eq summary');await page.focus('[aria-label="EQ 125"]');await page.keyboard.press('End');assert.equal(await page.evaluate(()=>window.cardFixture.state.config.eq[0]),12);
  await page.click('.mc5mr-voice-start');assert.equal(await page.$eval('[role="status"]',n=>n.dataset.status),'active');
  assert.ok((await page.$eval('.mc5mr-voice-footer',n=>n.textContent)).includes('16 MB'));
  await page.click('.mc5mr-voice-start');assert.equal(await page.$eval('[role="status"]',n=>n.dataset.status),'stopped');
  await page.setViewport({width:500,height:850});const size=await page.$eval('.mc5mr-voice-panel',n=>n.getBoundingClientRect().width);assert.ok(size<=452);
  if(mode==='header'){await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'كروت الصوت');}
  await page.evaluate(()=>window.unmountCards());assert.equal(await page.evaluate(()=>window.cardFixture.listeners.size),0,'Subscriptions must be released');
  assert.deepEqual(errors,[]);await page.close();
 }
 const report={version:150,status:'passed',settingsModal:true,headerButton:true,strictDiscordFluxContract:true,echoLevelEQControls:true,subscriptionCleanup:true};
 fs.writeFileSync(path.join(folder,'UI-REPORT.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS VoiceCards 150: real settings component host and header, strict Flux contract, six cards, routing, echo/level/EQ controls, start/stop, responsive layout and listener cleanup');
}finally{await browser.close();}



