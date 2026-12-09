import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(path.resolve(process.env.VOICE_TEST_DEPS || 'package.json')),ts=require('typescript');
const folder=process.env.VOICE_CARDS_FOLDER || 'private-pilot/voice146';
function compile(file,deps,globals={}){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(folder+'/'+file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.compileFunction(code,['require','module','exports',...Object.keys(globals)])(id=>{assert.ok(id in deps,'Dependency '+id);return deps[id];},module,module.exports,...Object.values(globals));return module.exports;}
const presets=compile('presets.ts',{});
assert.equal(presets.normalizeConfig({amount:999,eq:[NaN,999,-999],level:Infinity}).amount,100);assert.deepEqual(presets.normalizeConfig({eq:[NaN,999,-999]}).eq,[0,12,-12,0,0,0,0]);
for(const label of ['Voicemeeter Out B1','CABLE-A','CABLE-D Output','SteelSeries Sonar - Microphone'])assert.equal(presets.isVirtualInput(label),true,'Virtual capture cannot be treated as a physical mic: '+label);
for(const label of ['Voicemeeter In 5','CABLE-D Input','CABLE Input (VB-Audio Virtual Cable)'])assert.equal(presets.isVirtualOutput(label),true);
assert.equal(presets.normalizeConfig({level:999}).level,2);
assert.equal(presets.isFeedbackRoute('CABLE-D Output','CABLE-D Input'),true);
assert.equal(presets.isFeedbackRoute('CABLE-D Output','CABLE-A Input'),false);
assert.equal(presets.isFeedbackRoute('SteelSeries Sonar - Microphone','CABLE Input'),false);
function fixture(){
 let owner='self',muted=false,channel='room',delayMic,failResume=false;
 const audioListeners=new Set();let fetches=0;
 const captures=[],contexts=[],nodes=[],userListeners=new Set(),deviceListeners=new Set(),timers=new Map();let timer=0;
 let devices=[{kind:'audioinput',deviceId:'physical',label:'FIFINE K688'},{kind:'audioinput',deviceId:'virtual-in',label:'CABLE Output (VB-Audio Virtual Cable)'},{kind:'audioinput',deviceId:'sonar',label:'SteelSeries Sonar - Microphone'},{kind:'audioinput',deviceId:'other-cable',label:'CABLE-D Output'},{kind:'audiooutput',deviceId:'virtual-out',label:'CABLE Input (VB-Audio Virtual Cable)'},{kind:'audiooutput',deviceId:'speaker',label:'Headphones'}];
 const makeStream=()=>{const track={stops:0,stop(){this.stops++;},addEventListener(){}};const stream={track,getTracks:()=>[track],getAudioTracks:()=>[track]};captures.push(stream);return stream;};
 const media={enumerateDevices:async()=>devices,getUserMedia:async()=>delayMic?await delayMic:makeStream(),addEventListener:(_,fn)=>deviceListeners.add(fn),removeEventListener:(_,fn)=>deviceListeners.delete(fn)};
 class Context{constructor(){this.state='suspended';this.sink='';this.closed=0;this.destination={};this.audioWorklet={addModule:async()=>{}};contexts.push(this);}async setSinkId(id){assert.equal(id,'virtual-out');this.sink=id;}async resume(){if(failResume)throw Error('resume denied');this.state='running';}async suspend(){this.state='suspended';}async close(){this.closed++;this.state='closed';}createMediaStreamSource(){return{connect(){},disconnect(){}};}}
 class Processor{constructor(){this.messages=[];this.disconnects=0;this.port={onmessage:null,postMessage:value=>this.messages.push(value),close:()=>{this.portClosed=true;}};nodes.push(this);queueMicrotask(()=>this.port.onmessage?.({data:{type:'ready',memoryBytes:16777216}}));}connect(){}disconnect(){this.disconnects++;}}
 const common={UserStore:{getCurrentUser:()=>({id:owner}),addChangeListener:fn=>userListeners.add(fn),removeChangeListener:fn=>userListeners.delete(fn)},VoiceStateStore:{getVoiceStateForUser:()=>channel?{channelId:channel}:undefined},MediaEngineStore:{isMute:()=>muted,isDeaf:()=>false,addChangeListener:fn=>audioListeners.add(fn),removeChangeListener:fn=>audioListeners.delete(fn)}};
 const runtime=compile('runtime.ts',{'@api/DataStore':{get:async()=>undefined,set:async()=>{}},'@webpack/common':common,'./presets':presets,'./wasm':{audioWasmBase64:'dGVzdA=='},'./worklet':{WORKLET_SOURCE:'/* trusted test fixture */'}},{window:{Mc5mrVoiceCardNative:{load:async()=>{fetches++;return new Uint8Array(8);}}},navigator:{mediaDevices:media},AudioContext:Context,AudioWorkletNode:Processor,Blob,URL:{createObjectURL:()=> 'blob:voice-test',revokeObjectURL(){}},WebAssembly:{compile:async()=>({})},atob,queueMicrotask,setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:id=>timers.delete(id)});
 return {runtime,audioListeners,getFetches:()=>fetches,captures,contexts,nodes,userListeners,deviceListeners,timers,makeStream,setOwner:value=>{owner=value;for(const fn of userListeners)void fn();},setMuted:value=>{muted=value;for(const fn of audioListeners)fn();},setChannel:value=>channel=value,setDelay:value=>delayMic=value,setResumeFailure:value=>failResume=value,setDevices:value=>devices=value};
}
{
 const f=fixture();await f.runtime.enableVoiceCards();assert.equal(f.captures.length,0,'Enabling never opens a microphone');assert.equal(f.getFetches(),0,'No idle WASM load');assert.equal(f.contexts.length,0,'No idle AudioContext');await f.runtime.refreshVoiceDevices();assert.equal(f.captures.length,0);
 f.runtime.updateVoiceConfig({output:'speaker'});await f.runtime.startVoiceCards();assert.equal(f.captures.length,0,'No physical-speaker feedback route');
 f.runtime.updateVoiceConfig({microphone:'virtual-in',output:'virtual-out'});await f.runtime.startVoiceCards();assert.equal(f.captures.length,0,'No virtual microphone feedback loop');
 f.runtime.updateVoiceConfig({microphone:'physical'});await f.runtime.startVoiceCards();assert.equal(f.runtime.getVoiceCardState().status,'active');assert.equal(f.contexts.length,1);assert.equal(f.captures.length,1);
 for(let i=0;i<30;i++)f.runtime.updateVoiceConfig({amount:i%101});assert.equal(f.contexts.length,1);assert.equal(f.nodes.length,1,'Preset edits reuse one processor');
 f.setMuted(true);f.runtime.voiceConnectionChanged();assert.equal(f.contexts[0].state,'suspended');f.setMuted(false);f.runtime.voiceConnectionChanged();assert.equal(f.contexts[0].state,'running');
 f.setChannel(undefined);f.runtime.voiceConnectionChanged();await Promise.resolve();assert.equal(f.captures[0].track.stops,1);assert.equal(f.contexts[0].closed,1);assert.equal(f.runtime.getVoiceCardState().memoryBytes,0);
 await f.runtime.disableVoiceCards();assert.equal(f.userListeners.size,0);assert.equal(f.audioListeners.size,0,'No audio listeners after stop');assert.equal(f.deviceListeners.size,0);assert.equal(f.timers.size,0);
}
{
 const f=fixture();await f.runtime.enableVoiceCards();await f.runtime.refreshVoiceDevices();let resolve;f.setDelay(new Promise(r=>resolve=r));const pending=f.runtime.startVoiceCards();await Promise.resolve();await Promise.resolve();await f.runtime.stopVoiceCards();const late=f.makeStream();resolve(late);await pending;assert.equal(late.track.stops,1,'Cancelled async capture releases the late microphone');assert.ok(f.contexts.every(c=>c.closed===1));await f.runtime.disableVoiceCards();
}
{
 const f=fixture();await f.runtime.enableVoiceCards();await f.runtime.refreshVoiceDevices();f.setResumeFailure(true);await f.runtime.startVoiceCards();assert.equal(f.runtime.getVoiceCardState().status,'error');assert.equal(f.captures.length,0);assert.equal(f.contexts[0].closed,1,'Failed audio resume releases its context');await f.runtime.disableVoiceCards();
}
{
 const f=fixture();await f.runtime.enableVoiceCards();await f.runtime.refreshVoiceDevices();await f.runtime.startVoiceCards();f.setOwner('other');await Promise.resolve();await Promise.resolve();assert.equal(f.captures[0].track.stops,1,'Switching account releases old mic');assert.equal(f.contexts[0].closed,1);await f.runtime.disableVoiceCards();
}
console.log('PASS VoiceCards lifecycle: zero idle capture, physical/virtual feedback prevention, single reusable processor, mute suspend/resume, disconnect/account cleanup, late capture cancellation, failed start cleanup and no leaked listeners/timers');


for(const input of ['sonar','other-cable']){
 const f=fixture();await f.runtime.enableVoiceCards();await f.runtime.refreshVoiceDevices();
 f.runtime.updateVoiceConfig({microphone:input,output:'virtual-out',level:2});await f.runtime.startVoiceCards();
 assert.equal(f.runtime.getVoiceCardState().status,'active','Distinct virtual sources must work: '+input);
 await f.runtime.disableVoiceCards();
}



