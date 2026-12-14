/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {channelPaths,channelInfo,installerName}from '../native/channels.mjs';import {initializeSharedIdentity}from '../native/shared-activation.mjs';
test('main and Second isolate Discord profiles and host folders while sharing only subscription identity',()=>{
 const options={appData:'/profiles',localAppData:'/programs'},main=channelPaths({...options,channel:'stable'}),second=channelPaths({...options,channel:'second'});
 assert.notEqual(main.profile,second.profile);assert.notEqual(main.runtime,second.runtime);assert.equal(main.license,second.license);
 assert.notEqual(channelInfo('stable').appId,channelInfo('second').appId);assert.equal(installerName('second','162.0.0'),'artocord-Second-Setup-162.0.0.exe');assert.throws(()=>channelInfo('../stable'));
});
test('concurrent main/Second initialization preserves one encrypted proof key and activation record',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-identity-'));const secureStorage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from('encrypted:'+s),decryptString:b=>b.toString().replace(/^encrypted:/,'')};
 try{const values=await Promise.all(Array.from({length:4},()=>initializeSharedIdentity({directory,secureStorage,device:'device'})));
  assert.equal(new Set(values.map(v=>v.identity.publicKey)).size,1);assert.equal(new Set(values.map(v=>v.identity.privateKey)).size,1);
  const first=values[0];first.store.write({...first.store.read(),license:'one-license',server:'https://service.example'});
  const next=await initializeSharedIdentity({directory,secureStorage,device:'device'});assert.equal(next.store.read().license,'one-license');assert.equal(next.identity.publicKey,first.identity.publicKey);assert.ok(!next.store.read().privateKey.includes('BEGIN PRIVATE KEY'));
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
