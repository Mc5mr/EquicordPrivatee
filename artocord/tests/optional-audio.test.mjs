/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import fs from 'node:fs';
import {APP_ID,signedEnvelope,sha256} from '../common/protocol.mjs';
import {downloadOptionalAudio} from '../native/optional-audio.mjs';
function fixture(t){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const root=fs.mkdtempSync(join(tmpdir(),'kyve-download-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=join(root,'test.zip'),bytes=Buffer.from([0x50,0x4b,3,4,10,0]);
 const meta={app:APP_ID,v:1,kind:'optional-audio',product:'PURIFY',clientVersion:'171.0.0',expiresAt:Date.now()+60000,size:bytes.length,sha256:sha256(bytes)};
 const calls=[];
 const input={origin:'https://updates.example',version:'171.0.0',publicKey,choose:async()=>file,fetch:async(url,opts)=>{
  assert.equal(opts.redirect,'error');calls.push(url);
  return url.endsWith('purify.json')?Response.json(signedEnvelope(meta,privateKey)):new Response(bytes);
 }};
 return {input,calls,meta,file,bytes};
}
test('cancel or missing listing does not download a package',async t=>{
 const {input,calls,file}=fixture(t);
 assert.equal(await downloadOptionalAudio({...input,choose:async()=>null}),'cancelled');
 assert.equal(calls.length,1);assert.equal(fs.existsSync(file),false);
 assert.equal(await downloadOptionalAudio({...input,fetch:async()=>new Response(null,{status:404})}),'unavailable');
});
test('wrong signer, stale version and changed content cannot be saved',async t=>{
 const {input,meta,file}=fixture(t);
 await assert.rejects(downloadOptionalAudio({...input,publicKey:generateKeyPairSync('ed25519').publicKey}));
 meta.clientVersion='170.0.0';await assert.rejects(downloadOptionalAudio(input));
 meta.clientVersion='171.0.0';meta.sha256='0'.repeat(64);await assert.rejects(downloadOptionalAudio(input));
 assert.equal(fs.existsSync(file),false);
});
test('explicit download saves just the approved archive and never overwrites files',async t=>{
 const {input,calls,file,bytes}=fixture(t);
 assert.equal(await downloadOptionalAudio(input),'saved');assert.equal(calls.length,2);
 assert.deepEqual(fs.readFileSync(file),bytes);
 fs.writeFileSync(file,'existing');await assert.rejects(downloadOptionalAudio(input),{code:'EEXIST'});
 assert.equal(fs.readFileSync(file,'utf8'),'existing');
});
for(const mode of ['short','extra','complete']){
 test('chunked PURIFY download with '+mode+' content',async t=>{
  const {input,file,bytes}=fixture(t);
  const fetch=async(url,opts)=>{
   if(url.endsWith('purify.json'))return input.fetch(url,opts);
   return new Response(new ReadableStream({start(controller){
    controller.enqueue(bytes.subarray(0,2));
    controller.enqueue(bytes.subarray(2,mode==='short'?bytes.length-1:bytes.length));
    if(mode==='extra')controller.enqueue(Uint8Array.of(1));
    controller.close();
   }}));
  };
  const download=downloadOptionalAudio({...input,fetch});
  if(mode==='complete'){
   assert.equal(await download,'saved');
   assert.deepEqual(fs.readFileSync(file),bytes);
  }else{
   await assert.rejects(download,/audio download/i);
   assert.equal(fs.existsSync(file),false);
  }
 });
}
test('a manifest expiring while the save dialog is open cannot authorize a save',async t=>{
 const {input,file,meta}=fixture(t);
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 await assert.rejects(downloadOptionalAudio({...input,choose:async()=>{
  t.mock.timers.setTime(meta.expiresAt);
  return file;
 }}),/Invalid audio download/);
 assert.equal(fs.existsSync(file),false);
});
