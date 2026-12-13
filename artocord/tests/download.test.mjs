/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,readFile,rm,readdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {sha256} from '../common/protocol.mjs';import {downloadVerified} from '../common/download.mjs';
test('streamed update download validates size/hash and rejects malicious redirects or changed bytes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'artocord-update-')),bytes=Buffer.alloc(4096,42),asset={url:'https://github.com/Mc5mr/EquicordPrivatee/releases/download/artocord-v161/artocord-Setup-161.0.0.exe',size:bytes.length,sha256:sha256(bytes)};
 try{let calls=0,progress=[];const file=await downloadVerified(asset,dir,{fetch:async()=>++calls===1?new Response(null,{status:302,headers:{location:'https://release-assets.githubusercontent.com/path?token=public-download'}}):new Response(bytes),progress:n=>progress.push(n)});assert.deepEqual(await readFile(file),bytes);assert.equal(progress.at(-1),100);
 await assert.rejects(()=>downloadVerified(asset,dir,{fetch:async()=>new Response(null,{status:302,headers:{location:'http://127.0.0.1/private'}})}),/Untrusted/);
 await assert.rejects(()=>downloadVerified(asset,dir,{fetch:async()=>new Response(Buffer.alloc(4096,9))}),/سلامة/);
 await assert.rejects(()=>downloadVerified(asset,dir,{fetch:async()=>new Response(Buffer.alloc(4097))}),/حجم/);
 assert.equal((await readdir(dir)).filter(n=>n.endsWith('.part')).length,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});
