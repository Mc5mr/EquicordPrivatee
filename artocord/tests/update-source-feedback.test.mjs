/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {PrivateUpdateSource}from '../server/private-updates.mjs';
const token='github_pat_'+'x'.repeat(60);
function store({saveFails=false}={}){let stored;return{db:{exec(){},prepare(sql){return{get:()=>stored?{value:stored}:undefined,run:value=>{if(saveFails)throw Error('storage failure');stored=value;}};}},seal:value=>'encrypted:'+value};}
test('Cloudflare fetch receives a valid global receiver during connect and later private requests',async()=>{
 let calls=0;const fixture=store();fixture.unseal=value=>value.slice('encrypted:'.length);
 async function strictFetch(){if(this!==undefined&&this!==globalThis)throw TypeError('Illegal invocation');calls++;return Response.json([]);}
 const source=new PrivateUpdateSource(fixture,{},{fetch:strictFetch});
 assert.equal((await source.connect(token)).connected,true);assert.deepEqual(await(await source.request('/releases?per_page=50')).json(),[]);assert.equal(calls,2);
});
test('connecting distinguishes invalid tokens, GitHub HTTP errors, network and storage failures without echoing secrets',async()=>{
 for(const [status,code]of [[401,'github_token_rejected'],[403,'github_api_denied'],[404,'github_repository_denied'],[500,'github_unavailable']]){
  const source=new PrivateUpdateSource(store(),{},{fetch:async()=>new Response('',{status})});
  await assert.rejects(()=>source.connect(token),e=>e.code===code&&!e.message.includes(token));assert.equal(source.status().connected,false);
 }
 const offline=new PrivateUpdateSource(store(),{},{fetch:async()=>{throw Error(token);}});await assert.rejects(()=>offline.connect(token),e=>e.code==='github_unavailable'&&!e.message.includes(token));
 await assert.rejects(()=>offline.connect('partial'),e=>e.code==='github_token_invalid');
 const broken=new PrivateUpdateSource(store({saveFails:true}),{},{fetch:async()=>Response.json({private:true})});await assert.rejects(()=>broken.connect(token),e=>e.code==='update_source_save_failed');
 const valid=new PrivateUpdateSource(store(),{},{fetch:async()=>Response.json({private:true})});assert.equal((await valid.connect(token)).connected,true);
});
function fixture(post){
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,disabled:false,dataset:{},listeners:{},setAttribute(k,v){this[k]=v;},addEventListener(k,v){this.listeners[k]=v;},replaceChildren(){},append(){},focus(){},select(){},querySelector(){return node('connect-button');}});return nodes.get(id);};
 const fetches=[];const context=vm.createContext({document:{getElementById:node,querySelectorAll:()=>[...nodes.values()],createElement:()=>node('unused')},URLSearchParams,AbortSignal,navigator:{clipboard:{writeText:async()=>{}}},fetch:async(url,options)=>{
  fetches.push({url,options});if(options.method==='POST')return post(url,options);
  if(url.endsWith('/session'))return Response.json({csrf:'fixture-csrf'});
  if(url.endsWith('/status'))return Response.json({publicUrl:'https://service.example',localOnly:false});
  if(url.endsWith('/update-source'))return Response.json({available:true,connected:false});
  return Response.json({licenses:[],total:0,summary:{active:0,unused:0,ended:0}});
 }});
 vm.runInContext(fs.readFileSync(new URL('../server/public/app.js',import.meta.url),'utf8'),context);return{node,fetches};
}
async function settle(){for(let i=0;i<8;i++)await new Promise(setImmediate);}
test('failed form submission keeps the error beside the button and clears the credential',async()=>{
 const f=fixture(async()=>Response.json({error:'github_repository_denied'},{status:403}));await settle();f.node('github-release-token').value=token;let prevented=false;
 f.node('update-source-form').listeners.submit({preventDefault(){prevented=true;}});assert.match(f.node('update-source-status').textContent,/جارٍ/);await settle();
 assert.equal(prevented,true);assert.match(f.node('update-source-status').textContent,/404/);assert.equal(f.node('update-source-status').dataset.error,'true');assert.equal(f.node('github-release-token').value,'');assert.ok(!f.node('update-source-status').textContent.includes(token));
 assert.equal(JSON.parse(f.fetches.find(x=>x.options.method==='POST').options.body).token,token);
});
test('successful save renders confirmed connection without stale GET state and blocks duplicate submits',async()=>{
 let release;const f=fixture(async()=>new Promise(resolve=>release=()=>resolve(Response.json({available:true,connected:true}))));await settle();f.node('github-release-token').value=token;
 const submit=()=>f.node('update-source-form').listeners.submit({preventDefault(){}});submit();submit();assert.equal(f.fetches.filter(x=>x.options.method==='POST').length,1);release();await settle();
 assert.match(f.node('update-source-status').textContent,/تم ربط مصدر التحديثات بنجاح/);assert.equal(f.node('github-release-token').value,'');assert.equal(f.node('connect-button').disabled,false);
});
