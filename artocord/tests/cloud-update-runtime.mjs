/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createRequire}from 'node:module';import path from 'node:path';import assert from 'node:assert/strict';
import {createConfig}from '../server/setup.mjs';import {APP_ID,sha256,signedEnvelope}from '../common/protocol.mjs';
const require=createRequire(path.resolve('cloud-runtime/package.json')),{Miniflare,convertV4MiniflareOptions}=require('miniflare'),esbuild=require('esbuild');
const{config}=createConfig(),token='github_pat_'+'f'.repeat(60),payload=Buffer.alloc(2048,65),assets=[],responses=new Map();
for(const [index,channel]of ['stable','second'].entries()){
 const suffix=channel==='stable'?'artocord':'artocord-second',name=channel==='stable'?'artocord-Setup-162.0.0.exe':'artocord-Second-Setup-162.0.0.exe',id=index*3+1;
 const report={version:'162.0.0',installer:name,bytes:payload.length,sha256:sha256(payload),packageInspection:'passed',embeddedArchiveIntegrity:'passed'};
 assets.push({id,name,size:payload.length,digest:'sha256:'+report.sha256},{id:id+1,name:suffix+'-verification.json'},{id:id+2,name:suffix+'-update.json'});
 responses.set('/repos/Mc5mr/EquicordPrivate/releases/assets/'+id,payload);
 responses.set('/repos/Mc5mr/EquicordPrivate/releases/assets/'+(id+1),JSON.stringify(report));
 responses.set('/repos/Mc5mr/EquicordPrivate/releases/assets/'+(id+2),JSON.stringify(signedEnvelope({app:APP_ID,v:1,version:'162.0.0',channel,notes:'workerd receiver regression',asset:{url:'https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v162/'+name,size:payload.length,sha256:report.sha256}},config.updatePrivateKey)));
}
responses.set('/repos/Mc5mr/EquicordPrivate',JSON.stringify({private:true}));
responses.set('/repos/Mc5mr/EquicordPrivate/releases?per_page=50',JSON.stringify([{tag_name:'artocord-v162',draft:false,prerelease:false,assets}]));
const outboundService=async request=>{
 const url=new URL(request.url);assert.equal(url.origin,'https://api.github.com');assert.equal(request.headers.get('Authorization'),'Bearer '+token);
 const route=url.pathname+url.search;assert.ok(responses.has(route),'Unexpected GitHub route: '+route);return new Response(responses.get(route),{status:200});
};
const bundle=await esbuild.build({entryPoints:['artocord/tests/cloud-update-runtime-worker.mjs'],bundle:true,write:false,platform:'neutral',format:'esm',target:'es2022',external:['node:*']});
const options={modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-12-14',compatibilityFlags:['nodejs_compat'],cf:false,outboundService,bindings:{TEST_CONFIG:JSON.stringify(config),TEST_TOKEN:token}};
const mf=new Miniflare(typeof convertV4MiniflareOptions==='function'?convertV4MiniflareOptions(options):options);
try{
 const response=await mf.dispatchFetch('https://fixture.invalid/'),data=await response.json();assert.equal(response.status,200,JSON.stringify(data));
 assert.equal(data.oldReceiverRejected,true,'Original code must reproduce Cloudflare Illegal invocation');assert.equal(data.connected,true);assert.deepEqual(data.channels,['stable','second']);assert.equal(data.download,payload.toString());assert.equal(data.encrypted,true);
 console.log('ARTOCORD_CLOUDFLARE_UPDATE_RUNTIME_PASSED: original receiver failure reproduced; corrected global fetch linked the source, verified both signed feeds, and streamed the friend download in workerd; only test keys and mocked GitHub responses used.');
}finally{await mf.dispose();}
