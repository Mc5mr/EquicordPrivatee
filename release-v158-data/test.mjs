import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire('/tmp/mc5mr-tools/package.json'),{transformSync}=require('esbuild');
function load(file,globals={}){const module={exports:{}};const code=transformSync(fs.readFileSync('release-v158-data/'+file,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code;vm.compileFunction(code,['module','exports',...Object.keys(globals)])(module,module.exports,...Object.values(globals));return module.exports;}
const {Tracker}=load('Detector/tracker.ts');
const t=new Tracker();t.sync('room',[{id:'a',muted:true,deafened:false}],1000);
assert.equal(t.packet('a',1,'default',1100),false);assert.equal(t.get('a'),undefined);
assert.equal(t.packet('a',0,'default',2000),false);assert.equal(t.packet('a',1,'stream',2000),false);
assert.equal(t.packet('a',1,'default',2000,'other-room'),false);assert.equal(t.packet('a',NaN,'default',2000),false);
assert.equal(t.packet('a',1,'default',2000),true);assert.equal(t.get('a').kind,'mute');
assert.equal(t.packet('a',1,'default',2200),false,'No duplicate renders');
assert.ok(t.sync('room',[{id:'a',muted:false,deafened:false}],2300).has('a'));assert.equal(t.get('a'),undefined);
assert.equal(t.packet('a',1,'default',4000),false,'Unmuted speech never flags');
t.sync('room',[{id:'a',muted:true,deafened:true}],5000);assert.equal(t.packet('a',1,'default',5800),false);assert.equal(t.get('a'),undefined);
t.sync('room',[{id:'a',muted:false,deafened:true}],5900);assert.equal(t.packet('a',1,'default',6800),false);assert.equal(t.get('a'),undefined);
assert.ok(t.sync('new-room',[],6000).has('a'));assert.equal(t.peers.size,0,'Room leave clears evidence');
t.sync('room',Array.from({length:2000},(_,i)=>({id:String(i),muted:true,deafened:false})),7000);assert.equal(t.peers.size,500);
console.log('PASS detector: transition grace, no stale speaking bit, contextual scope, current state reset, bounded memory, no polling');
const source=fs.readFileSync('release-v158-data/VoiceCards/runtime.ts','utf8');assert.ok(!source.includes('audioWasmBase64'));assert.ok(!source.includes('setInterval'));
const wasmSource=fs.readFileSync('release-v155-data/VoiceCards/wasm.ts','utf8');const bytes=Buffer.from(wasmSource.match(/audioWasmBase64\s*=\s*["']([^"']+)["']/)[1],'base64');
const deny=()=>{throw Error('Unexpected WASM host call');};const {instance}=await WebAssembly.instantiate(bytes,{env:{abort:deny},wasi_snapshot_preview1:{proc_exit:deny,fd_write:deny,fd_close:deny,fd_seek:deny}});
const api=instance.exports;api._initialize?.();assert.equal(api.audio_create(48000),1);assert.equal(api.memory.buffer.byteLength,16777216);assert.equal(api.audio_process(128),1);api.audio_dispose();
console.log('PASS unchanged DSP runs with fixed 16 MiB memory; zero DSP allocation until explicit start');

