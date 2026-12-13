/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync}from 'node:crypto';
import {createShareGateway}from '../server/share-gateway.mjs';import {createService}from '../server/main.mjs';import {createConfig}from '../server/setup.mjs';import {LicenseClient}from '../common/license-client.mjs';import {sha256}from '../common/protocol.mjs';
test('Friend gateway allows license proof, device binding and revocation, and denies all admin paths',async()=>{
 const {config}=createConfig();config.publicUrl='http://127.0.0.1:17860';
 const service=createService(config,':memory:');await new Promise(resolve=>service.server.listen(0,'127.0.0.1',resolve));
 const gateway=createShareGateway('http://127.0.0.1:'+service.server.address().port);await new Promise(resolve=>gateway.server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+gateway.server.address().port;
 const make=device=>{const pair=generateKeyPairSync('ed25519');let saved={};return new LicenseClient({identity:{device:sha256(device),publicKey:pair.publicKey.export({type:'spki',format:'der'}).toString('base64'),privateKey:pair.privateKey.export({type:'pkcs8',format:'pem'})},publicKey:config.licensePublicKey,storage:{read:()=>saved,write:value=>saved=value}});};
 try{
  const health=await(await fetch(url+'/health')).json();assert.equal(health.app,'artocord');
  for(const method of ['GET','POST'])for(const path of ['/admin/','/admin/api/login','/admin/api/licenses','/admin%2Fapi/login','/v1/refresh?x=/admin','/v1/../admin/'])assert.equal((await fetch(url+path,{method,headers:{Cookie:'artocord-admin=fake','Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})})).status,404);
  assert.equal((await fetch(url+'/v1/challenge',{method:'POST',headers:{Origin:'https://untrusted.example','Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(url+'/v1/challenge',{method:'POST',headers:{'Content-Type':'text/plain'},body:'{}'})).status,415);
  const [record]=service.store.create(1,'friend');const first=make('friend-pc');await first.activate(url,record.code);assert.ok(first.valid());await first.refresh();assert.ok(first.valid());
  await assert.rejects(()=>make('different-pc').activate(url,record.code));service.store.change(record.id,'revoke');await assert.rejects(()=>first.refresh());assert.equal(first.valid(),false);
 }finally{await gateway.close();await service.close();}
});
test('Friend gateway cannot proxy a public origin or arbitrary endpoint base',()=>{
 for(const url of ['https://public.example','http://example.com','http://127.0.0.1/admin','http://user:password@127.0.0.1','http://127.0.0.1/?q=x'])assert.throws(()=>createShareGateway(url));
});
