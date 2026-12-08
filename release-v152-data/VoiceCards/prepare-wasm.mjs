import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const folder=process.env.VOICE_CARDS_FOLDER || 'private-pilot/voice146';
const bytes=fs.readFileSync(folder+'/dsp.wasm');
const module=new WebAssembly.Module(bytes);
const allowed=new Set(['env.abort','wasi_snapshot_preview1.proc_exit','wasi_snapshot_preview1.fd_write','wasi_snapshot_preview1.fd_close','wasi_snapshot_preview1.fd_seek']);
const imports=WebAssembly.Module.imports(module);
for(const item of imports)assert.ok(allowed.has(item.module+'.'+item.name),'Unexpected host capability '+item.module+'.'+item.name);
const deny=()=>{throw Error('DSP attempted an unavailable host capability');};
const {exports:api}=new WebAssembly.Instance(module,{env:{abort:deny},wasi_snapshot_preview1:{proc_exit:deny,fd_write:deny,fd_close:deny,fd_seek:deny}});
api._initialize?.();
assert.equal(api.memory.buffer.byteLength,16*1024*1024);assert.throws(()=>api.memory.grow(1));
assert.equal(api.audio_create(48000),1);assert.equal(api.audio_create(0),0);
const input=new Float32Array(api.memory.buffer,api.audio_input_ptr(),128),left=new Float32Array(api.memory.buffer,api.audio_left_ptr(),128),right=new Float32Array(api.memory.buffer,api.audio_right_ptr(),128),eq=new Int32Array(api.memory.buffer,api.audio_eq_ptr(),7);
assert.equal(api.audio_set_preset(-1,20),0);assert.equal(api.audio_set_preset(15,20),0);assert.equal(api.audio_process(129),0);
eq.fill(0);api.audio_set_eq(1);api.audio_set_preset(13,0);input.fill(.125);assert.equal(api.audio_process(128),1);for(const sample of left)assert.ok(Math.abs(sample-.125)<1e-5,'Dry EQ-neutral voice is preserved');
api.audio_create(48000);api.audio_set_preset(13,0);eq.fill(0);input.fill(.1);api.audio_set_eq(1);api.audio_process(128);const unity=left[0];
api.audio_set_eq(2);input.fill(.1);api.audio_process(128);assert.ok(Math.abs(left[0]-unity*2)<1e-5,'200 percent must double a quiet dry input');
const rooms=[],start=performance.now();let audioFrames=0;
for(let room=0;room<15;room++){
 api.audio_set_preset(room,20);input.fill(0);input[0]=.5;let tail=0;
 for(let frame=0;frame<48000*2;frame+=128){
  api.audio_process(128);audioFrames+=128;
  for(let i=0;i<128;i++){assert.ok(Number.isFinite(left[i])&&Number.isFinite(right[i]));assert.ok(Math.abs(left[i])<=1&&Math.abs(right[i])<=1);if(frame>12000)tail+=Math.abs(left[i])+Math.abs(right[i]);}
  input.fill(0);
 }
 assert.ok(tail>1e-9,'Room must produce an audible tail '+room);rooms.push({room,tailEnergy:tail});
}
for(let cycle=0;cycle<8;cycle++)for(let room=0;room<15;room++){api.audio_set_preset(room,100);input.fill(1);api.audio_process(128);for(const sample of left)assert.ok(Number.isFinite(sample)&&Math.abs(sample)<=1);}
const silverLevels=[];
for(const amount of [50,100]){
 assert.equal(api.audio_create(48000),1);api.audio_set_eq(.85);api.audio_set_preset(8,amount);
 input.fill(0);input[0]=.1;let tail=0;
 for(let frame=0;frame<48000*3;frame+=128){api.audio_process(128);for(let i=0;i<128;i++){assert.ok(Number.isFinite(left[i])&&Math.abs(left[i])<=1);if(frame>4800)tail+=Math.abs(left[i])+Math.abs(right[i]);}input.fill(0);}
 silverLevels.push({amount,tailEnergy:tail});
}
assert.ok(silverLevels[1].tailEnergy>silverLevels[0].tailEnergy*1.05,'100 percent must produce a stronger silver echo than 50 percent');
eq.fill(12);api.audio_set_eq(1);input.fill(1);api.audio_process(128);for(const sample of left)assert.ok(Number.isFinite(sample)&&Math.abs(sample)<=1);
input[0]=NaN;input[1]=Infinity;api.audio_process(128);for(const sample of left)assert.ok(Number.isFinite(sample));
const milliseconds=performance.now()-start,realtimeRatio=milliseconds/(audioFrames/48000*1000);
assert.ok(realtimeRatio<.35,'DSP CPU budget exceeded on build runner '+realtimeRatio);
api.audio_dispose();assert.equal(api.memory.buffer.byteLength,16*1024*1024);
const report={maximumOutputGain:2,maximumEchoAmount:100,silverLevels,dspSourceSHA256:createHash('sha256').update(fs.readFileSync(folder+'/dsp.cpp','utf8').replaceAll('\r\n','\n')).digest('hex'),sourceRepository:'ALMASONYH/OctopusEAX',sourceCommit:'ba67b419905a15b87f532c35fab1707ad4d0124c',toolchain:'emscripten 4.0.23',wasmSHA256:createHash('sha256').update(bytes).digest('hex'),wasmBytes:bytes.length,wasmMemoryBytes:api.memory.buffer.byteLength,memoryGrowthAllowed:false,imports,roomsTested:rooms.length,syntheticAudioSeconds:audioFrames/48000,testMilliseconds:milliseconds,runnerRealtimeRatio:realtimeRatio,limitation:'Synthetic build-runner DSP measurements; Discord total RAM/CPU and live microphone routing require device testing.',externalExecutableIncluded:false};
fs.writeFileSync(folder+'/DSP-REPORT.json',JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(folder+'/wasm.ts','/* Built from audited DSP source; see DSP-REPORT.json and vendor/LICENSE. */\nexport const audioWasmBase64 = '+JSON.stringify(bytes.toString('base64'))+';\n');
console.log('PASS VoiceCards DSP: all 15 rooms, dry preservation, output limits, malformed input, repeated preset switches; 16MiB fixed memory; synthetic realtime ratio',realtimeRatio.toFixed(4));


