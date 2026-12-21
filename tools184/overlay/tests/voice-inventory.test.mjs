/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {checkPluginCatalog} from '../native/check-plugin-catalog.mjs';
import {inspectVoiceFiles} from '../native/voice-inventory.mjs';

function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'kyve-check-'));
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const host=join(root,'app-1.2.3'),folder=join(host,'modules','discord_voice-8','discord_voice');
 mkdirSync(folder,{recursive:true});
 const files=['a','b'].map(name=>({name,size:1,sha256:createHash('sha256').update(name).digest('hex')}));
 return {root,host,folder,files,check:()=>inspectVoiceFiles(root,host,files)};
}

test('read-only inspection differentiates missing files from changed bytes',async t=>{
 const {folder,check}=fixture(t);
 writeFileSync(join(folder,'a'),'x');
 assert.deepEqual(await check(),{state:'different',missing:1,changed:1,total:2});
 assert.equal(readFileSync(join(folder,'a'),'utf8'),'x');
 writeFileSync(join(folder,'a'),'a');writeFileSync(join(folder,'b'),'b');
 assert.deepEqual(await check(),{state:'match',missing:0,changed:0,total:2});
});
test('a new module slot cannot inherit an old slot result',async t=>{
 const {host,folder,check}=fixture(t);
 for(const n of ['a','b'])writeFileSync(join(folder,n),n);
 assert.equal((await check()).state,'match');
 mkdirSync(join(host,'modules','discord_voice-12'));
 assert.deepEqual(await check(),{state:'missing'});
});
test('no lookup outside managed host and no result for an ambiguous file',async t=>{
 const {root,folder,check}=fixture(t);
 assert.deepEqual(await inspectVoiceFiles(root,join(root,'elsewhere','app-1.2.3')),{state:'unavailable'});
 mkdirSync(join(folder,'a'));assert.deepEqual(await check(),{state:'unavailable'});
});
test('reject retired plugins, duplicate names and stale packaged count',()=>{
 const names=Array.from({length:782},(_,i)=>'fixture'+i);
 assert.equal(checkPluginCatalog(names),782);
 assert.throws(()=>checkPluginCatalog([...names,'extra']));
 assert.equal(checkPluginCatalog(['PlatformSpoofer',...names.slice(1)]),782);
 assert.throws(()=>checkPluginCatalog(['VoiceCards',...names.slice(1)]));
 assert.throws(()=>checkPluginCatalog([names[1],...names.slice(1)]));
});
