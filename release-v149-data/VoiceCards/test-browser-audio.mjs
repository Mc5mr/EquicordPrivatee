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
 fs.writeFileSync(path.join(root,'BROWSER-AUDIO-REPORT.json'),JSON.stringify({status:'passed',results,scope:'Actual Chromium AudioWorklet and WebAssembly offline audio rendering. No physical microphone, virtual audio driver, or live Discord call was used.'},null,2)+'\n');
 console.log('PASS VoiceCards real Chromium audio: neutral route preserved; silver echo produces a rendered tail; finite limited output; 16MiB DSP memory',JSON.stringify(results));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}

