/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {channelPaths,channelInfo,installerName}from '../native/channels.mjs';import {initializeSharedIdentity}from '../native/shared-activation.mjs';
import {findHost}from '../native/host-manager.mjs';
test('both branded apps use the same Stable host and prefer a managed installation over its bootstrap',()=>{
 const pins=JSON.parse(fs.readFileSync(new URL('../native/runtime-pins.json',import.meta.url)));assert.deepEqual(pins.hosts.stable,pins.hosts.second);assert.ok(!JSON.stringify(pins.hosts).includes('canary'));
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-host-layout-'));try{for(const name of ['bootstrap-1.0.9273','app-1.0.9273']){fs.mkdirSync(path.join(root,name,'resources'),{recursive:true});fs.writeFileSync(path.join(root,name,'Discord.exe'),'fixture');fs.writeFileSync(path.join(root,name,'resources/app.asar'),'fixture');}assert.equal(findHost(root,'second').directory,path.join(root,'app-1.0.9273'));}finally{fs.rmSync(root,{recursive:true,force:true});}
});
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
import {fromCore} from '../native/companion.mjs';
test('each installed launcher is discovered without registration, never via a sibling or stale package',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-مسار مختلف-'));
 try{
  for(const id of ['stable','second']){
   const info=channelInfo(id),folder=path.join(root,id),res=path.join(folder,'resources'),core=path.join(res,'artocord.asar');
   fs.mkdirSync(res,{recursive:true});
   fs.writeFileSync(path.join(res,'channel.json'),JSON.stringify({version:'166.0.0',channel:id}));
   for(const filename of [core,path.join(res,'app.asar'),path.join(folder,info.executable)])fs.writeFileSync(filename,'fixture');
   assert.equal(fromCore(id,core,'166.0.0').exe,path.join(folder,info.executable));
   assert.equal(fromCore(info.sibling,core,'166.0.0'),undefined);
   assert.equal(fromCore(id,core,'164.0.0'),undefined);
   fs.unlinkSync(path.join(folder,info.executable));assert.equal(fromCore(id,core,'166.0.0'),undefined);
  }
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
import {rememberRunningHost,keepManagedLaunchers}from '../native/host-manager.mjs';
test('Discord host upgrade and rollback keep one channel without choosing a stale higher version',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-native-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const v of ['1.0.9274','1.0.9275']){
  const target=path.join(root,'app-'+v);
  fs.mkdirSync(path.join(target,'resources'),{recursive:true});
  fs.writeFileSync(path.join(target,'Discord.exe'),'fixture');
  fs.writeFileSync(path.join(target,'resources/app.asar'),'fixture');
 }
 assert.equal(keepManagedLaunchers(root,'stable',path.join(root,'resources/artocord.asar')).length,2);
 for(const v of ['1.0.9274','1.0.9275','1.0.9274']){
  rememberRunningHost(root,'stable',path.join(root,'app-'+v,'Discord.exe'));
  const host=findHost(root,'stable');
  assert.equal(host.version,v);assert.equal(fs.readFileSync(path.join(host.resource,'_app.asar'),'utf8'),'fixture');
  assert.ok(fs.existsSync(path.join(host.resource,'app/index.js')));
 }
 assert.equal(findHost(root,'second').version,'1.0.9275');
 fs.rmSync(path.join(root,'app-1.0.9274'),{recursive:true,force:true});
 assert.equal(findHost(root,'stable').version,'1.0.9275');
});
