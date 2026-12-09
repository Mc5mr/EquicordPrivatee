import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const repo='Mc5mr/EquicordPrivatee',tag='equicord-v25-157',dir='release-v157';
const report=JSON.parse(fs.readFileSync(dir+'/verification.json','utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(report.version,157);assert.equal(report.pluginMetadataVerified,true);assert.equal(report.sourceCommit,process.env.GITHUB_SHA);assert.equal(report.remoteAudioVerified,false);
const names=['desktop.asar','desktop.sha256','Mc5mr-Equicord-Installer.exe','Mc5mr-Equicord-Installer.exe.sha256'];
assert.deepEqual(report.assets.map(a=>a.name),names);
for(const asset of report.assets){const b=fs.readFileSync(dir+'/'+asset.name);assert.equal(b.length,asset.size);assert.equal(digest(b),asset.sha256);}
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const get=()=>JSON.parse(gh('api','repos/'+repo+'/releases?per_page=100')).find(r=>r.tag_name===tag);
let release=get();
if(!release){gh('release','create',tag,...names.map(n=>dir+'/'+n),'--repo',repo,'--target',process.env.GITHUB_SHA,'--title','Mc5mr Equicord 157','--notes-file','release-v157-data/notes.md','--draft');release=get();}
function verify(r){assert.equal(r.tag_name,tag);assert.equal(r.target_commitish,process.env.GITHUB_SHA);assert.equal(r.assets.length,names.length);for(const asset of report.assets){const actual=r.assets.find(a=>a.name===asset.name);assert.ok(actual);assert.equal(actual.size,asset.size);assert.equal(actual.digest,'sha256:'+asset.sha256);}}
verify(release);
if(release.draft)gh('release','edit',tag,'--repo',repo,'--draft=false','--latest');
release=get();verify(release);assert.equal(release.draft,false);
for(const asset of report.assets){const r=await fetch('https://github.com/'+repo+'/releases/download/'+tag+'/'+asset.name,{signal:AbortSignal.timeout(120000)});assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.equal(b.length,asset.size);assert.equal(digest(b),asset.sha256);}
console.log('PASS Published 157; all four anonymous downloads match the tested package.');
