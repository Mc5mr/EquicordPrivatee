import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import vm from 'node:vm';
const root=path.resolve(process.env.VOICE_CARDS_FOLDER || 'private-pilot/voice146');
const deps=process.env.VOICE_UI_DEPS || path.resolve('work/fix145');
const require=createRequire(path.join(deps,'package.json')),puppeteer=require('puppeteer-core'),ts=require('typescript');
function ownModule(file){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.compileFunction(code,['module','exports'])(module,module.exports);return module.exports;}
const {CARDS}=ownModule('presets.ts');
const wasm=ownModule('wasm.ts').audioWasmBase64,worklet=ownModule('worklet.ts').WORKLET_SOURCE;assert.ok(wasm.length>100);
const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-eval' blob:; worker-src blob:"});res.end('<html><body>Isolated offline DSP test</body></html>');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const executablePath=[process.env.CHROME_PATH,'/usr/bin/google-chrome','/opt/google/chrome/chrome','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(p=>fs.existsSync(p));assert.ok(executablePath);
let browser;
try{
 browser=await puppeteer.launch({executablePath,headless:true,args:['--no-sandbox','--disable-gpu']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const results=await page.evaluate(async({wasm,worklet})=>{
  const bytes=Uint8Array.from(atob(wasm),c=>c.charCodeAt(0)),module=await WebAssembly.compile(bytes),results=[];
  for(const amount of [0,20,50,100]){
   const context=new OfflineAudioContext(2,48000*3,48000),url=URL.createObjectURL(new Blob([worklet],{type:'application/javascript'}));await context.audioWorklet.addModule(url);URL.revokeObjectURL(url);
   const processor=new AudioWorkletNode(context,'mc5mr-voice-cards',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module,config:{room:8,amount,eq:[0,0,0,0,0,0,0],level:1}}});
   const ready=new Promise((resolve,reject)=>{processor.port.onmessage=({data})=>data.type==='ready'?resolve(data):data.type==='error'?reject(new Error(data.message)):undefined;processor.onprocessorerror=()=>reject(new Error('Worklet processor failed'));});
   const buffer=context.createBuffer(1,48000*3,48000);buffer.getChannelData(0)[0]=.4;
   const source=context.createBufferSource();source.buffer=buffer;source.connect(processor);processor.connect(context.destination);source.start();
   const [rendered,info]=await Promise.all([context.startRendering(),ready]);
   const l=rendered.getChannelData(0),r=rendered.getChannelData(1);let tail=0,max=0,invalid=0;
   for(let i=0;i<l.length;i++){if(!Number.isFinite(l[i])||!Number.isFinite(r[i]))invalid++;max=Math.max(max,Math.abs(l[i]),Math.abs(r[i]));if(i>4800)tail+=Math.abs(l[i])+Math.abs(r[i]);}
   results.push({amount,first:l[0],tail,max,invalid,memoryBytes:info.memoryBytes});processor.port.postMessage({type:'stop'});processor.disconnect();processor.port.close();
  }return results;
 },{wasm,worklet});
 assert.equal(results[0].invalid,0);assert.ok(Math.abs(results[0].first-.4)<1e-5);assert.ok(results[0].tail<1e-6,'Dry route adds no echo');assert.ok(results[1].tail>1e-6,'Silver-card effect generates a real rendered tail');
 assert.ok(results[3].tail>results[2].tail*1.05,'100 percent silver echo is measurably stronger than 50 percent');
 for(const r of results){assert.equal(r.invalid,0);assert.ok(r.max<=1);assert.equal(r.memoryBytes,16777216);}assert.deepEqual(errors,[]);

 const matrix=await page.evaluate(async({wasm,worklet,cards})=>{
  const module=await WebAssembly.compile(Uint8Array.from(atob(wasm),c=>c.charCodeAt(0)));
  async function render(config){
   const context=new OfflineAudioContext(2,96000,48000),url=URL.createObjectURL(new Blob([worklet],{type:'application/javascript'}));
   await context.audioWorklet.addModule(url);URL.revokeObjectURL(url);
   const processor=new AudioWorkletNode(context,'mc5mr-voice-cards',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module,config}});
   const ready=new Promise((resolve,reject)=>{processor.port.onmessage=({data})=>data.type==='ready'?resolve(data):data.type==='error'?reject(Error(data.message)):undefined;processor.onprocessorerror=()=>reject(Error('Processor failed'));});
   const buffer=context.createBuffer(1,96000,48000),input=buffer.getChannelData(0);
   for(let i=0;i<12000;i++)input[i]=.04*Math.sin(2*Math.PI*125*i/48000)+.03*Math.sin(2*Math.PI*1000*i/48000)+.02*Math.sin(2*Math.PI*4000*i/48000);
   const source=context.createBufferSource();source.buffer=buffer;source.connect(processor);processor.connect(context.destination);source.start();
   const [output]=await Promise.all([context.startRendering(),ready]);const samples=output.getChannelData(0);let energy=0,tail=0,max=0,invalid=0;
   for(let i=0;i<samples.length;i++){if(!Number.isFinite(samples[i]))invalid++;max=Math.max(max,Math.abs(samples[i]));if(i<12000)energy+=samples[i]**2;if(i>24000)tail+=Math.abs(samples[i]);}
   processor.port.postMessage({type:'stop'});processor.disconnect();processor.port.close();
   return{samples:Array.from(samples.slice(0,12000)),rms:Math.sqrt(energy/12000),tail,max,invalid};
  }
  const rendered=[];
  for(const card of cards)rendered.push({id:card.id,...await render({...card,level:.85})});
  const flat=rendered.find(x=>x.id==='flat');
  const cardResults=rendered.map(r=>({id:r.id,rms:r.rms,tail:r.tail,max:r.max,invalid:r.invalid,differenceFromFlat:Math.sqrt(r.samples.reduce((sum,v,i)=>sum+(v-flat.samples[i])**2,0)/12000)}));
  const outputGainResults=[];for(const level of [1,2]){const r=await render({room:13,amount:0,eq:[0,0,0,0,0,0,0],level});outputGainResults.push({level,rms:r.rms,max:r.max,invalid:r.invalid});}
  return{cardResults,outputGainResults};
 },{wasm,worklet,cards:CARDS});
 assert.equal(matrix.cardResults.length,6);
 for(const card of matrix.cardResults){assert.equal(card.invalid,0,card.id+' invalid samples');assert.ok(card.max<=1);assert.ok(card.rms>1e-6,card.id+' is silent');if(card.id!=='flat')assert.ok(card.differenceFromFlat>1e-5,card.id+' must change the dry sound');}
 assert.ok(matrix.cardResults.find(x=>x.id==='silver').tail>matrix.cardResults.find(x=>x.id==='silver-soft').tail);
 assert.ok(matrix.cardResults.find(x=>x.id==='studio').tail>1e-6);
 assert.ok(Math.abs(matrix.outputGainResults[1].rms/matrix.outputGainResults[0].rms-2)<.001,'200 percent must double quiet dry audio');

 fs.writeFileSync(path.join(root,'BROWSER-AUDIO-REPORT.json'),JSON.stringify({status:'passed',results,...matrix,maximumOutputGain:2,allSixCardsVerified:true,scope:'Actual Chromium AudioWorklet and WebAssembly offline audio rendering. No physical microphone, virtual audio driver, or live Discord call was used.'},null,2)+'\n');
 console.log('PASS VoiceCards real Chromium audio: neutral route preserved; silver echo produces a rendered tail; finite limited output; 16MiB DSP memory',JSON.stringify(results));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}


