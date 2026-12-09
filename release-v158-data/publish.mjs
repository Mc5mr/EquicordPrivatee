import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const repo='Mc5mr/EquicordPrivatee',tag='equicord-v25-158',dir='release-v158';
const report=JSON.parse(fs.readFileSync(dir+'/verification.json','utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(report.version,158);assert.equal(report.pluginMetadataVerified,true);assert.equal(report.startupDependenciesDeferred,true);assert.equal(report.renderErrorsContained,true);assert.equal(report.sourceCommit,process.env.GITHUB_SHA);assert.equal(report.remoteAudioVerified,false);
const names=['desktop.asar','desktop.sha256','Mc5mr-Equicord-Installer.exe','Mc5mr-Equicord-Installer.exe.sha256'];
assert.deepEqual(report.assets.map(a=>a.name),names);
for(const asset of report.assets){const b=fs.readFileSync(dir+'/'+asset.name);assert.equal(b.length,asset.size);assert.equal(digest(b),asset.sha256);}
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const get=()=>JSON.parse(gh('api','repos/'+repo+'/releases?per_page=100')).find(r=>r.tag_name===tag);
let release=get();
if(!release){gh('release','create',tag,...names.map(n=>dir+'/'+n),'--repo',repo,'--target',process.env.GITHUB_SHA,'--title','Mc5mr Equicord 158','--notes-file','release-v158-data/notes.md','--draft');release=get();}
function verify(r){assert.equal(r.tag_name,tag);assert.equal(r.target_commitish,process.env.GITHUB_SHA);assert.equal(r.assets.length,names.length);for(const asset of report.assets){const actual=r.assets.find(a=>a.name===asset.name);assert.ok(actual);assert.equal(actual.size,asset.size);assert.equal(actual.digest,'sha256:'+asset.sha256);}}
verify(release);
if(release.draft)gh('release','edit',tag,'--repo',repo,'--draft=false','--latest');
release=get();verify(release);assert.equal(release.draft,false);
for(const asset of report.assets){const r=await fetch('https://github.com/'+repo+'/releases/download/'+tag+'/'+asset.name,{signal:AbortSignal.timeout(120000)});assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.equal(b.length,asset.size);assert.equal(digest(b),asset.sha256);}
console.log('PASS Published 158; all four anonymous downloads match the tested package.');


// Update the same modern feed read by the installer, only after all public downloads pass.
const feed={tag_name:tag,draft:false,prerelease:false,assets:report.assets};
const current=JSON.parse(gh('api','repos/'+repo+'/contents/modern.json?ref=main'));
const previous=JSON.parse(Buffer.from(current.content,'base64').toString('utf8'));
assert.ok(['equicord-v25-155','equicord-v25-157',tag].includes(previous.tag_name),'Unexpected concurrent feed publication');
fs.writeFileSync(dir+'/feed-update.json',JSON.stringify({message:'Publish verified 158 app and GUI update feed',branch:'main',sha:current.sha,content:Buffer.from(JSON.stringify(feed,null,2)).toString('base64')}));
gh('api','repos/'+repo+'/contents/modern.json','--method','PUT','--input',dir+'/feed-update.json');
const saved=JSON.parse(gh('api','repos/'+repo+'/contents/modern.json?ref=main'));
assert.deepEqual(JSON.parse(Buffer.from(saved.content,'base64').toString('utf8')),feed);
console.log('PASS modern app/GUI feed points to 158');
