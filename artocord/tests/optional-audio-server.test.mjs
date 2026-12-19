/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {generateKeyPairSync} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PrivateUpdateSource} from '../server/private-updates.mjs';
import {APP_ID,signedEnvelope,sha256} from '../common/protocol.mjs';
import {downloadOptionalAudio} from '../native/optional-audio.mjs';

function audio(t){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const root=fs.mkdtempSync(join(tmpdir(),'kyve-service-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=join(root,'audio.zip'),bytes=Buffer.from([0x50,0x4b,3,4,0,0,0,0]);
 const info={app:APP_ID,v:1,kind:'optional-audio',product:'PURIFY',clientVersion:'171.0.0',expiresAt:Date.now()+900000,size:bytes.length,sha256:sha256(bytes)};
 const calls=[],assets=[{id:1,name:'purify.json',size:600},{id:2,name:'PURIFY-171.0.0.zip',size:bytes.length,digest:'sha256:'+info.sha256}];
 const service=new PrivateUpdateSource({db:{exec(){}}},{updatePublicKey:publicKey});
 service.authorize=req=>assert.equal(req,'licensed');
 service.release=async()=>({version:'171.0.0',assets,asset:{name:'app.exe'}});
 service.request=async path=>{
   calls.push(path);
   return path==='/releases/assets/1'?Response.json(signedEnvelope(info,privateKey)):new Response(bytes);
 };
 const input={origin:'https://example.invalid',version:'171.0.0',publicKey,choose:async()=>file,fetch:async url=>await service.download('licensed',new URL(url).pathname.slice(9))??new Response(null,{status:404})};
 return {input,calls,info,assets,bytes,file,service};
}

test('authorized optional audio round trip checks independently signed content before saving',async t=>{
 const {input,calls,bytes,file}=audio(t);
 assert.equal(await downloadOptionalAudio(input),'saved');
 assert.deepEqual(fs.readFileSync(file),bytes);
 assert.deepEqual(calls,['/releases/assets/1','/releases/assets/1','/releases/assets/2']);
});
test('no audio traffic on unauthorized access, no binary on cancellation or missing package',async t=>{
 const {input,service,calls,assets}=audio(t);
 await assert.rejects(service.download('unlicensed','purify.json'));
 assert.equal(calls.length,0);
 assert.equal(await downloadOptionalAudio({...input,choose:async()=>null}),'cancelled');
 assets.pop();
 assert.equal(await downloadOptionalAudio(input),'unavailable');
 assert.deepEqual(calls,['/releases/assets/1']);
});
test('no cross-version, expired or mismatched audio package can be streamed',async t=>{
 const {service,calls,assets,info}=audio(t);
 const get=()=>service.download('licensed','PURIFY-171.0.0.zip');
 assert.equal(await service.download('licensed','PURIFY-170.0.0.zip'),undefined);
 info.clientVersion='170.0.0';assert.equal(await get(),undefined);
 info.clientVersion='171.0.0';info.expiresAt=1;assert.equal(await get(),undefined);
 info.expiresAt=Date.now()+90000;assets[1].digest='sha256:'+'0'.repeat(64);assert.equal(await get(),undefined);
 assert.ok(!calls.includes('/releases/assets/2'));
});
