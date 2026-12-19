/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync}from 'node:crypto';
import {createConfig}from '../server/setup.mjs';import {LicenseStore}from '../server/store.mjs';import {PrivateUpdateSource}from '../server/private-updates.mjs';import {LicenseClient}from '../common/license-client.mjs';import {APP_ID,DAY,sha256,signedEnvelope,verifyUpdate}from '../common/protocol.mjs';import {verifyServiceDiscovery,discoverService}from '../common/service-discovery.mjs';
test('Private releases remain server-authenticated, signed and restricted to active device leases',async()=>{
 const {config}=createConfig(),store=new LicenseStore(':memory:',config),bytes=Buffer.alloc(2048,9),token='github_pat_'+'x'.repeat(50),origin='https://artocord-licenses.example.workers.dev';
 const report={version:'162.0.0',installer:'artocord-Setup-162.0.0.exe',bytes:bytes.length,sha256:sha256(bytes),packageInspection:'passed',embeddedArchiveIntegrity:'passed'};
 const asset={id:1,name:report.installer,size:bytes.length,digest:'sha256:'+report.sha256},reportAsset={id:2,name:'artocord-verification.json'},seen=[];
 const envelope=signedEnvelope({app:APP_ID,v:1,version:report.version,notes:'Release notes',asset:{url:'https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v162/'+asset.name,size:asset.size,sha256:report.sha256}},config.updatePrivateKey);const hostedConfig={...config};delete hostedConfig.updatePrivateKey;
 const source=new PrivateUpdateSource(store,hostedConfig,{fetch:async(url,options)=>{
  seen.push(options.headers.Authorization);
  if(url.endsWith('/releases?per_page=50'))return Response.json([{tag_name:'artocord-v162',draft:false,prerelease:false,body:'Release notes',assets:[asset,reportAsset,{id:3,name:'artocord-update.json'}]}]);
  if(url.endsWith('/releases/assets/2'))return Response.json(report);
  if(url.endsWith('/releases/assets/1'))return new Response(bytes);
  if(url.endsWith('/releases/assets/3'))return Response.json(envelope);
  return Response.json({private:true});
 }});
 try{
  await source.connect(token);assert.equal(source.status().connected,true);assert.ok(!JSON.stringify(store.db.prepare('SELECT * FROM update_settings').all()).includes(token));
  const manifest=await source.manifest(origin);assert.equal(verifyUpdate(manifest,config.updatePublicKey,'161.0.0').asset.url.includes('/EquicordPrivate/'),true);
  assert.equal(verifyUpdate(manifest,config.updatePublicKey,'161.0.0',{allowedOrigins:[origin]}).version,'162.0.0');
  await assert.rejects(()=>source.download(new Request(origin+'/updates/'+asset.name),asset.name));
  const [record]=store.create();const pair=generateKeyPairSync('ed25519');let saved={};
  const client=new LicenseClient({identity:{device:sha256('update-fixture'),publicKey:pair.publicKey.export({type:'spki',format:'der'}).toString('base64'),privateKey:pair.privateKey.export({type:'pkcs8',format:'pem'})},publicKey:config.licensePublicKey,storage:{read:()=>saved,write:v=>saved=v},fetch:async(url,options)=>{const input=JSON.parse(options.body);return Response.json(url.endsWith('/challenge')?store.challenge(input):store.activate(input,url.endsWith('/refresh')?'refresh':'activate'));}});
  const link=await source.share(record.id,origin),ticket=link.url.split('/').pop();const shared=await source.sharedDownload(ticket);assert.deepEqual(Buffer.from(await shared.arrayBuffer()),bytes);
  await client.activate(origin,record.code);
  const request=new Request(origin+'/updates/'+asset.name,{headers:{Authorization:'Bearer '+Buffer.from(JSON.stringify(client.envelope)).toString('base64url')}});
  const response=await source.download(request,asset.name);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  store.change(record.id,'revoke');await assert.rejects(()=>source.sharedDownload(ticket));await assert.rejects(()=>source.download(request,asset.name));assert.ok(seen.every(value=>value==='Bearer '+token));
 }finally{store.close();}
});
test('Server discovery requires the original signing key, HTTPS and an unexpired lifetime',async()=>{
 const{config}=createConfig(),now=Date.now(),value={app:APP_ID,v:1,purpose:'service-discovery',origin:'https://artocord.example.workers.dev',issuedAt:now,validUntil:now+180*DAY},envelope=signedEnvelope(value,config.licensePrivateKey);
 assert.equal(verifyServiceDiscovery(envelope,config.licensePublicKey,now).origin,value.origin);
 assert.throws(()=>verifyServiceDiscovery(signedEnvelope({...value,origin:'http://127.0.0.1'},config.licensePrivateKey),config.licensePublicKey,now));
 assert.throws(()=>verifyServiceDiscovery(envelope,config.licensePublicKey,now+181*DAY));
 const cached=await discoverService({fetch:async()=>{throw Error('offline');},publicKey:config.licensePublicKey,cached:envelope,now});assert.equal(cached.origin,value.origin);
});

test('Private Stable and Second feeds keep independent signed assets and caches',async()=>{
 const {config}=createConfig(),store=new LicenseStore(':memory:',config),payload=Buffer.alloc(4096,5),digest=sha256(payload),assets=[],responses=new Map();
 for(const [index,channel]of ['stable','second'].entries()){
  const prefix=channel==='stable'?'artocord':'artocord-second',name=channel==='stable'?'artocord-Setup-162.0.0.exe':'artocord-Second-Setup-162.0.0.exe',id=10+index*3;
  assets.push({id,name,size:payload.length,digest:'sha256:'+digest},{id:id+1,name:prefix+'-verification.json'},{id:id+2,name:prefix+'-update.json'});
  responses.set(id,payload);responses.set(id+1,{version:'162.0.0',installer:name,bytes:payload.length,sha256:digest,packageInspection:'passed',embeddedArchiveIntegrity:'passed'});
  responses.set(id+2,signedEnvelope({app:APP_ID,v:1,version:'162.0.0',channel,notes:'native',asset:{url:'https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v162/'+name,size:payload.length,sha256:digest}},config.updatePrivateKey));
 }
 const hosted={...config};delete hosted.updatePrivateKey;
 const source=new PrivateUpdateSource(store,hosted,{fetch:async url=>{
  if(url.endsWith('/releases?per_page=50'))return Response.json([{tag_name:'artocord-v162',draft:false,prerelease:false,assets}]);
  const id=Number(url.match(/assets\/(\d+)$/)?.[1]);if(responses.has(id)){const value=responses.get(id);return Buffer.isBuffer(value)?new Response(value):Response.json(value);}
  return Response.json({private:true});
 }});
 try{
  await source.connect('github_pat_'+'a'.repeat(50));
  const stable=await source.manifest('', 'stable'),second=await source.manifest('', 'second');
  assert.equal(verifyUpdate(stable,config.updatePublicKey,'161.0.0',{channel:'stable'}).channel,'stable');
  assert.equal(verifyUpdate(second,config.updatePublicKey,'161.0.0',{channel:'second'}).channel,'second');
  assert.throws(()=>verifyUpdate(second,config.updatePublicKey,'161.0.0',{channel:'stable'}));
  assert.equal((await source.release('stable')).asset.name,'artocord-Setup-162.0.0.exe');
  assert.equal((await source.release('second')).asset.name,'artocord-Second-Setup-162.0.0.exe');
  assert.equal(source.cached.size,2);
 }finally{store.close();}
});

test('a share issued across a millisecond boundary lasts exactly one day',async t=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const source=new PrivateUpdateSource({db:{exec(){},prepare:()=>({get:()=>({id:'local'})})}},{licensePrivateKey:privateKey,licensePublicKey:publicKey});
 source.release=async()=>({});
 let now=Date.now();
 t.mock.method(Date,'now',()=>now++);
 const {url}=await source.share('local','https://example.invalid');
 const {openEnvelope}=await import('../common/protocol.mjs');
 const ticket=openEnvelope(JSON.parse(Buffer.from(url.split('/').pop(),'base64url')),publicKey);
 assert.equal(ticket.validUntil-ticket.issuedAt,DAY);
});
