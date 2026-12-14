/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {generateKeyPairSync}from 'node:crypto';
import {discoverService}from '../common/service-discovery.mjs';import {APP_ID,DAY,signedEnvelope}from '../common/protocol.mjs';
test('signed bundled discovery survives blocked GitHub and still rejects tampered or expired fallback',async()=>{
 const keys=generateKeyPairSync('ed25519'),publicKey=keys.publicKey.export({type:'spki',format:'pem'}),now=Date.now(),value={app:APP_ID,v:1,purpose:'service-discovery',origin:'https://license.example.com',issuedAt:now,validUntil:now+180*DAY},bundled=signedEnvelope(value,keys.privateKey);
 const options={fetch:async()=>{throw Error('GitHub unavailable');},publicKey,bundled,now};assert.equal((await discoverService(options)).origin,value.origin);assert.equal(await discoverService({...options,now:now+181*DAY}),undefined);assert.equal(await discoverService({...options,bundled:{...bundled,signature:'a'.repeat(86)}}),undefined);
});
test('saved activation hides code entry during a setup error and retries without transmitting a code',async()=>{
 const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,disabled:false,listeners:{},addEventListener(k,v){this.listeners[k]=v;}});return nodes.get(id);};let retried=0,activated=0;
 const info={server:'https://license.example.com',licensed:true,savedActivation:true,error:'setup failed'},api={info:async()=>info,onNotice(){},retry:async()=>{retried++;},activate:async()=>{activated++;},openUpdater:async()=>{}};
 vm.runInNewContext(fs.readFileSync(new URL('../assets/license/app.js',import.meta.url),'utf8'),{document:{getElementById:node,querySelectorAll:()=>[...nodes.values()]},window:{Artocord:api}});await new Promise(setImmediate);
 assert.equal(node('activation').hidden,true);assert.equal(node('change-code').hidden,true);assert.equal(node('server').value,info.server);node('retry').listeners.click();await new Promise(setImmediate);assert.equal(retried,1);assert.equal(activated,0);
});
test('an expired saved subscription can explicitly enter a replacement code',async()=>{
 const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,listeners:{},addEventListener(k,v){this.listeners[k]=v;}});return nodes.get(id);};
 vm.runInNewContext(fs.readFileSync(new URL('../assets/license/app.js',import.meta.url),'utf8'),{document:{getElementById:node,querySelectorAll:()=>[...nodes.values()]},window:{Artocord:{info:async()=>({server:'https://license.example.com',licensed:false,savedActivation:true,error:'expired'}),onNotice(){}}}});await new Promise(setImmediate);assert.equal(node('activation').hidden,true);assert.equal(node('change-code').hidden,false);node('change-code').listeners.click();assert.equal(node('activation').hidden,false);
});
