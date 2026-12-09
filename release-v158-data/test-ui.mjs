import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire('/tmp/mc5mr-tools/package.json'),{build}=require('esbuild'),puppeteer=require('puppeteer-core');
const fixture=`import * as React from 'react';import * as ReactDOM from 'react-dom';import {createRoot} from 'react-dom/client';
const events=new Map(),changes=new Set();let state={channelId:'room',mute:false,deaf:false,selfMute:false,selfDeaf:false};let peer={userId:'peer',channelId:'room',selfMute:true,selfDeaf:false};let writes=[];let noPermission=false;let clock=1000;
Date.now=()=>clock;
const native={userId:'self',context:'default',mediaEngineConnectionId:'main',muted:false,deafened:false,setSelfMute(v){this.muted=v;},setSelfDeaf(v){this.deafened=v;},getSelfMute(){return this.muted;},getSelfDeaf(){return this.deafened;},setLocalMute(){}};
const listen={addChangeListener:f=>changes.add(f),removeChangeListener:f=>changes.delete(f)};
const FluxDispatcher={wait:f=>f(),subscribe:(n,f)=>{if(!events.has(n))events.set(n,new Set());events.get(n).add(f);},unsubscribe:(n,f)=>events.get(n)?.delete(f)};
const emit=(n,e={})=>{for(const f of events.get(n)??[])f(e);};
window.e1n={Plugins:{plugins:{Mc5mrVoiceHub:{},Mc5mrVoiceCards:{},Mc5mrServerVoiceLab:{}}},Api:{HeaderBar:{HeaderBarButton:p=>React.createElement('button',{'aria-label':p['aria-label'],'aria-pressed':p.selected,onClick:p.onClick},'control')},Notifications:{showNotification:async()=>{}},DataStore:{get:async()=>undefined,set:async()=>{}},Settings:{definePluginSettings:def=>({def})}},Webpack:{Common:{React,ReactDOM,FluxDispatcher,
ChannelStore:{getChannel:()=>({id:'room',guild_id:'guild',type:2})},PermissionStore:{...listen,can:()=>!noPermission},PermissionsBits:{MUTE_MEMBERS:1,DEAFEN_MEMBERS:2,VIEW_CHANNEL:4},RelationshipStore:{...listen,isBlocked:()=>false},UserStore:{...listen,getCurrentUser:()=>({id:'self'})},VoiceStateStore:{getVoiceStateForUser:()=>state,getVoiceStatesForChannel:()=>({peer})},RTCConnectionStore:{...listen,getRTCConnection:()=>({_connection:native}),getChannelId:()=> 'room',getGuildId:()=> 'guild',getState:()=> 'RTC_CONNECTED'},MediaEngineStore:{...listen,isMute:()=>false,isDeaf:()=>false,getMode:()=> 'VOICE_ACTIVITY',isLocalMute:()=>false},RestAPI:{patch:async r=>{writes.push(r);state={...state,...r.body};emit('VOICE_STATE_UPDATES');}}}}};
window.fixture={mount(){const p=e1n.Plugins.plugins;for(const n of ['Mc5mrVoiceCards','Mc5mrFakeVoiceDetector','Mc5mrServerVoiceLab'])p[n].start();const root=createRoot(document.getElementById('root'));root.render(React.createElement(React.Fragment,null,React.createElement(p.Mc5mrVoiceCards.headerBarButton.render),React.createElement(p.Mc5mrServerVoiceLab.headerBarButton.render),p.Mc5mrFakeVoiceDetector.renderFlag({id:'peer'})));this.root=root;},speak(){clock+=1000;emit('SPEAKING',{userId:'peer',speakingFlags:1,context:'default'});},unmute(){peer={...peer,selfMute:false};emit('VOICE_STATE_UPDATES');},permissions(value){noPermission=!value;for(const f of changes)f();},writes,native,async stop(){for(const n of ['Mc5mrVoiceCards','Mc5mrFakeVoiceDetector','Mc5mrServerVoiceLab'])await e1n.Plugins.plugins[n].stop();},count(){return [...events.values()].reduce((n,s)=>n+s.size,0)+changes.size;}};
const availableCommon = e1n.Webpack.Common;
e1n.Webpack.Common = {};
let resolveReady;
window.m0 = new Promise(resolve => resolveReady = resolve);
window.fixture.ready = () => { Object.assign(e1n.Webpack.Common, availableCommon); resolveReady(); };
`;
const b=await build({stdin:{contents:fixture,resolveDir:'/tmp/mc5mr-tools'},bundle:true,write:false,format:'iife',nodePaths:['/tmp/mc5mr-tools/node_modules']});
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu']});
try{
const broken=await browser.newPage();
await broken.setContent('<html><body><div id="root"></div></body></html>');
await broken.addScriptTag({content:b.outputFiles[0].text});
await broken.addScriptTag({content:fs.readFileSync('/tmp/addition-snapshot.js','utf8')});
let reproduced=false;
try { await broken.evaluate(async()=>{fixture.ready();await m0;await Promise.resolve();fixture.mount();}); }
catch(error) { reproduced=/undefined|TypeError|addChangeListener|getCurrentUser/.test(String(error)); }
assert.equal(reproduced,true,'Previous eager snapshots must reproduce a delayed-start failure');
await broken.close();
console.log('PASS reproduced previous delayed-start failure before applying the fix');
const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.setContent('<html><body><div id="root"></div></body></html>');
await page.addStyleTag({content:fs.readFileSync('release-v158-data/VoiceCards/style.css','utf8')});
await page.addScriptTag({content:b.outputFiles[0].text});await page.addScriptTag({content:fs.readFileSync('/tmp/addition156.js','utf8')});assert.equal(await page.evaluate(()=>e1n.Plugins.plugins.Mc5mrFakeVoiceDetector.renderFlag({id:'peer'})),null,'Rendering before readiness safely returns null');await page.evaluate(async()=>{fixture.ready();await m0;await Promise.resolve();fixture.mount();});
await page.waitForSelector('button[aria-label="كروت الصوت"]');assert.equal(await page.evaluate(()=>!!e1n.Plugins.plugins.Mc5mrVoiceHub),false);
assert.equal(await page.$('.mc5mr-voice-flag'),null);await page.evaluate(()=>fixture.speak());await page.waitForSelector('.mc5mr-voice-flag');assert.equal(await page.$eval('.mc5mr-voice-flag svg path',n=>n.getAttribute('d')),'M5 2h2v2l13 5-13 5v8H5V2Z');
await page.screenshot({path:'release-v158/flag-preview.png'});
await page.evaluate(()=>fixture.unmute());await page.waitForFunction(()=>!document.querySelector('.mc5mr-voice-flag'));
await page.click('[aria-label="فيك سيرفر ميوت · تجريبي"]');await page.waitForFunction(()=>document.querySelector('[aria-label="فيك سيرفر ميوت · تجريبي"]').getAttribute('aria-pressed')==='true');
await page.evaluate(()=>{Date.now=()=>50000;});await page.focus('[aria-label="فيك سيرفر دفن · تجريبي"]');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('[aria-label="فيك سيرفر دفن · تجريبي"]').getAttribute('aria-pressed')==='true');
assert.equal(await page.evaluate(()=>fixture.writes.length),2);
assert.equal(await page.evaluate(()=>fixture.native.getSelfMute()),false);assert.equal(await page.evaluate(()=>fixture.native.getSelfDeaf()),false);
await page.click('[aria-label="كروت الصوت"]');await page.waitForSelector('.mc5mr-voice-panel');assert.equal(await page.$$eval('[data-voice-card]',x=>x.length),6);
await page.click('[data-voice-card="silver"]');assert.equal(await page.$eval('[data-voice-card="silver"]',n=>n.getAttribute('aria-pressed')),'true');
await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.mc5mr-voice-panel'));
await page.evaluate(()=>fixture.stop());assert.equal(await page.evaluate(()=>fixture.count()),0);assert.deepEqual(errors,[]);
console.log('PASS Chromium delayed startup: red flag appears only on evidence and clears, both experimental server buttons with local audio restored (mouse and keyboard), permission disable, all six cards, overlay close, zero leaked event/store handlers');
}finally{await browser.close();}

