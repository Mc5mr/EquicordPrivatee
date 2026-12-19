/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {stageVoice,applyVoice,requestRecovery,voiceStatus} from '../native/voice-install.mjs';
import originals from '../native/purify.json' with {type:'json'};
function fixture(t){
 const root=fs.mkdtempSync(join(tmpdir(),'artocord audio ')),host=join(root,'app-1.0.9273'),voice=join(host,'modules','discord_voice-1','discord_voice'),source=join(root,'source');
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.mkdirSync(voice,{recursive:true});fs.mkdirSync(source);
 fs.mkdirSync(join(voice,'node_modules','audio'),{recursive:true});
 fs.writeFileSync(join(voice,'node_modules','audio','index.js'),'nested original');
 const files=originals.map(({name})=>{const bytes=Buffer.from('replacement '+name);fs.writeFileSync(join(source,name),bytes);fs.writeFileSync(join(voice,name),'original');return {name,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};});
 const read=()=>fs.readFileSync(join(voice,'discord_voice.node'),'utf8');
 return {root,host,voice,source,files,read,stage:()=>stageVoice(root,voice,'patch',source,files)};
}
test('eight-file opt-in swap only happens on next launch and reverts byte-for-byte',async t=>{
 const x=fixture(t);x.stage();assert.equal(x.read(),'original');await applyVoice(x.root,x.host,x.files);
 assert.equal(x.read(),'replacement discord_voice.node');assert.equal(voiceStatus(x.root,x.voice).backup,true);
 for(const f of x.files)assert.deepEqual(fs.readFileSync(join(x.source,f.name)),fs.readFileSync(join(x.voice,f.name)));
 requestRecovery(x.root,x.host);await applyVoice(x.root,x.host,x.files);assert.equal(x.read(),'original');assert.equal(voiceStatus(x.root,x.voice).backup,false);assert.equal(fs.readFileSync(join(x.voice,'node_modules','audio','index.js'),'utf8'),'nested original');
});
test('wrong package and modified stage are rejected before touching live voice',async t=>{
 const x=fixture(t);assert.throws(()=>stageVoice(x.root,x.voice,'patch',x.source));x.stage();
 fs.writeFileSync(join(x.voice,'..','.artocord-purify','new.dll'),'tampered');
 await assert.rejects(applyVoice(x.root,x.host,x.files));assert.equal(x.read(),'original');
});
test('access denied between renames restores original immediately',async t=>{
 const x=fixture(t);x.stage();let count=0;
 await assert.rejects(applyVoice(x.root,x.host,x.files,async(a,b)=>{if(++count===2)throw Error('locked');fs.renameSync(a,b);}),/locked/);
 assert.equal(x.read(),'original');assert.equal(voiceStatus(x.root,x.voice).result.status,'failed');
});
test('never apply old patch to a new host or a different channel',async t=>{
 const x=fixture(t),y=fixture(t);x.stage();await applyVoice(y.root,y.host,x.files);
 await assert.rejects(applyVoice(x.root,join(x.root,'app-1.0.9999'),x.files));assert.equal(x.read(),'original');assert.equal(y.read(),'original');
});

test('nested backup tampering prevents restore',async t=>{
 const x=fixture(t);x.stage();await applyVoice(x.root,x.host,x.files);
 fs.writeFileSync(join(x.voice,'..','.artocord-original','node_modules','audio','index.js'),'changed');
 assert.throws(()=>requestRecovery(x.root,x.host));assert.equal(x.read(),'replacement discord_voice.node');
});

import {bundledPurify} from '../native/bundled-purify.mjs';
test('reject a substituted bundled installer before touching the current voice directory',()=>{
 assert.throws(()=>bundledPurify('test',()=>Buffer.alloc(26557613)),/المدمجة/);
 assert.throws(()=>bundledPurify('test',()=>Buffer.alloc(4)),/المدمجة/);
});
test('no directory picker is needed for in-memory members and each hash is checked',async t=>{
 const x=fixture(t),read=name=>fs.readFileSync(join(x.source,name));
 assert.throws(()=>stageVoice(x.root,x.voice,'patch',name=>name==='manifest.json'?Buffer.alloc(read(name).length):read(name),x.files),/بصمة/);
 assert.equal(x.read(),'original');assert.ok(!fs.existsSync(join(x.root,'artocord-voice-pending.json')));
 assert.ok(!fs.existsSync(join(x.voice,'..','.artocord-purify')));
 stageVoice(x.root,x.voice,'patch',read,x.files);await applyVoice(x.root,x.host,x.files);
 assert.equal(x.read(),'replacement discord_voice.node');
 requestRecovery(x.root,x.host);await applyVoice(x.root,x.host,x.files);assert.equal(x.read(),'original');
});
import {firstVoice} from '../native/first-voice.mjs';
test('first-run stock choice is remembered and never unpacks the voice module',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const root=mkdtempSync(join(tmpdir(),'voice-opt-')),host=join(root,'app-1.0.9273'),voice=join(host,'modules','discord_voice-1','discord_voice');
 try{
  mkdirSync(voice,{recursive:true});for(const file of ['index.js','discord_voice.node'])writeFileSync(join(voice,file),'sample');
  let asks=0;
  const input={root,host,profile:root,ask:async()=>{asks++;return false;},source:()=>{throw Error('unexpected unpack');}};
  await firstVoice(input);await firstVoice(input);assert.equal(asks,1);
 }finally{rmSync(root,{force:true,recursive:true});}
});
import {selectEdition,setVoicePreference,voicePreference} from '../native/first-voice.mjs';
import {desktopPreferences} from '../native/desktop-preferences.mjs';
test('PURIFY edition remembers automatic setup, repairs an update and respects Restore',async t=>{
 const x=fixture(t), profile=join(x.root,'profile');
 const params={...x,voice:undefined,profile,source:()=>name=>fs.readFileSync(join(x.source,name))};
 const prefs=()=>desktopPreferences({profile,appData:x.root,channel:'stable'});
 prefs().set({rawMicrophone:false,tray:false});
 selectEdition(profile,'remembered');assert.equal(voicePreference(profile),undefined);
 selectEdition(profile,'purify');assert.equal(voicePreference(profile),'purify');
 assert.equal(prefs().read().rawMicrophone,false);assert.equal(prefs().read().tray,false);
 const apply=async()=>{await firstVoice(params);await applyVoice(x.root,x.host,x.files);};
 await apply();assert.equal(x.read(),'replacement discord_voice.node');
 await firstVoice({...params,source:()=>{throw Error('unnecessary extraction');}});
 fs.writeFileSync(join(x.voice,'index.js'),'new vendor JS');
 await apply();
 assert.equal(fs.readFileSync(join(x.voice,'index.js'),'utf8'),'replacement index.js');
 assert.equal(fs.readFileSync(join(x.voice,'..','.artocord-original','index.js'),'utf8'),'original');
 requestRecovery(x.root,x.host);setVoicePreference(profile,'stock');
 await applyVoice(x.root,x.host,x.files);
 selectEdition(profile,'purify');await apply();assert.equal(x.read(),'original');
 assert.equal(prefs().read().rawMicrophone,false);assert.equal(voicePreference(profile),'stock');
});
test('a failed refresh keeps both the live voice and original backup recoverable',async t=>{
 const x=fixture(t);x.stage();await applyVoice(x.root,x.host,x.files);
 fs.writeFileSync(join(x.voice,'index.js'),'another version');
 stageVoice(x.root,x.voice,'refresh',x.source,x.files);
 let n=0;await assert.rejects(applyVoice(x.root,x.host,x.files,async(a,b)=>{if(++n===2)throw Error('busy');fs.renameSync(a,b);}),/busy/);
 assert.equal(fs.readFileSync(join(x.voice,'index.js'),'utf8'),'another version');
 stageVoice(x.root,x.voice,'refresh',x.source,x.files);
 await applyVoice(x.root,x.host,x.files);requestRecovery(x.root,x.host);await applyVoice(x.root,x.host,x.files);
 assert.equal(x.read(),'original');
});
test('standard 171 startup cancels a pending legacy patch without changing voice',async t=>{
 const x=fixture(t);x.stage();
 await applyVoice(x.root,x.host,x.files,undefined,{restoreOnly:true});
 assert.equal(x.read(),'original');
 assert.equal(fs.existsSync(join(x.root,'artocord-voice-pending.json')),false);
 assert.equal(voiceStatus(x.root,x.voice).backup,false);
});
test('standard 171 still permits an explicit restore from the local backup',async t=>{
 const x=fixture(t);x.stage();await applyVoice(x.root,x.host,x.files);
 requestRecovery(x.root,x.host);
 await applyVoice(x.root,x.host,x.files,undefined,{restoreOnly:true});
 assert.equal(x.read(),'original');
});
