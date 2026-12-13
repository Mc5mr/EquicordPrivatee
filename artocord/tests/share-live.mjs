/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {createHash,generateKeyPairSync}from 'node:crypto';import {spawn}from 'node:child_process';import assert from 'node:assert/strict';
import {createService}from '../server/main.mjs';import {createConfig}from '../server/setup.mjs';import {createShareGateway}from '../server/share-gateway.mjs';import {LicenseClient}from '../common/license-client.mjs';import {sha256}from '../common/protocol.mjs';
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-share-live-'));let service,gateway,child;
try{
 const {config}=createConfig();config.publicUrl='http://127.0.0.1:17860';service=createService(config,':memory:');
 await new Promise(resolve=>service.server.listen(0,'127.0.0.1',resolve));
 gateway=createShareGateway('http://127.0.0.1:'+service.server.address().port);await new Promise(resolve=>gateway.server.listen(0,'127.0.0.1',resolve));
 const response=await fetch('https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe',{signal:AbortSignal.timeout(120000)});assert.ok(response.ok);
 const binary=Buffer.from(await response.arrayBuffer());assert.equal(binary.length,55584112);assert.equal(createHash('sha256').update(binary).digest('hex'),'d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba');
 const executable=path.join(directory,'cloudflared.exe'),cfConfig=path.join(directory,'share-tunnel.yml');fs.writeFileSync(executable,binary);fs.writeFileSync(cfConfig,'no-autoupdate: true\n');
 child=spawn(executable,['tunnel','--no-autoupdate','--config',cfConfig,'--url','http://127.0.0.1:'+gateway.server.address().port,'--protocol','http2','--metrics','127.0.0.1:0'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 let logs='';const origin=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Cloudflare URL unavailable: '+logs.slice(-1800))),60000);const output=chunk=>{logs=(logs+chunk.toString()).slice(-10000);const match=logs.match(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com/);if(match){clearTimeout(timer);resolve(match[0]);}};child.stdout.on('data',output);child.stderr.on('data',output);child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(Error('Cloudflare exited '+code+': '+logs.slice(-1800)));});});
 let connected=false;
 for(let attempt=0;attempt<30;attempt++){try{const health=await(await fetch(origin+'/health',{signal:AbortSignal.timeout(4000)})).json();if(health.licenseKeyFingerprint===sha256(config.licensePublicKey)){connected=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,1000));}
 assert.ok(connected,'Public HTTPS tunnel did not reach the isolated license fixture: '+logs.slice(-1800));
 for(const route of ['/admin/','/admin/api/login','/admin/api/licenses'])assert.equal((await fetch(origin+route)).status,404);
 const pair=generateKeyPairSync('ed25519');let saved={};const client=new LicenseClient({identity:{device:sha256('isolated-friend-fixture'),publicKey:pair.publicKey.export({type:'spki',format:'der'}).toString('base64'),privateKey:pair.privateKey.export({type:'pkcs8',format:'pem'})},publicKey:config.licensePublicKey,storage:{read:()=>saved,write:value=>saved=value}});
 const [record]=service.store.create(1,'isolated-network-test');await client.activate(origin,record.code);assert.ok(client.valid());await client.refresh();service.store.change(record.id,'revoke');await assert.rejects(()=>client.refresh());assert.equal(client.valid(),false);
 console.log('ARTOCORD_FRIEND_HTTPS_PASSED: real HTTPS tunnel, activation, refresh, revocation and administrative route isolation; temporary test keys only');
}finally{
 child?.kill();if(gateway)await gateway.close();if(service)await service.close();
 // Temporary executable may still be locked until the child process finishes.
 await new Promise(resolve=>setTimeout(resolve,500));try{fs.rmSync(directory,{recursive:true,force:true});}catch{}
}
