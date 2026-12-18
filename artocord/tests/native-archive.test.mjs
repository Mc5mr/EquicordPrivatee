/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {generateKeyPairSync}from 'node:crypto';
import {crc32,zipEntries,embeddedSetupZip,extractZipPrefix}from '../native/installer-archive.mjs';
import {signedEnvelope,verifyUpdate,APP_ID}from '../common/protocol.mjs';
function zip(records){
 const locals=[],central=[];let offset=0;
 for(const[name,data]of records){const file=Buffer.from(name),header=Buffer.alloc(30),entry=Buffer.alloc(46),sum=crc32(data);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt32LE(sum,14);header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(file.length,26);
  entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);entry.writeUInt16LE(20,6);entry.writeUInt16LE(0x800,8);entry.writeUInt32LE(sum,16);entry.writeUInt32LE(data.length,20);entry.writeUInt32LE(data.length,24);entry.writeUInt16LE(file.length,28);entry.writeUInt32LE(offset,42);
  locals.push(header,file,data);central.push(entry,file);offset+=header.length+file.length+data.length;
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(records.length,8);end.writeUInt16LE(records.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,directory,end]);
}
test('runtime extraction validates ZIP checksums and blocks path traversal',()=>{
 const good=zip([['lib/net45/Discord.exe',Buffer.from('MZ fixture')],['lib/net45/resources/child.txt',Buffer.from('child')]]),root=fs.mkdtempSync(path.join(os.tmpdir(),'native-zip-'));
 try{assert.equal(extractZipPrefix(good,root,'lib/net45/'),2);assert.equal(fs.readFileSync(path.join(root,'Discord.exe'),'utf8'),'MZ fixture');
  const corrupt=Buffer.from(good);corrupt[30+Buffer.byteLength('lib/net45/Discord.exe')]^=1;assert.throws(()=>zipEntries(corrupt)[0].read(),/checksum/);
  assert.throws(()=>zipEntries(zip([['lib/net45/../../escape',Buffer.from('x')]])),/Unsafe/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('official Squirrel ZIP resources are read through bounded PE resource directories',()=>{
 const data=zip([['fixture-full.nupkg',Buffer.alloc(1100000,7)]]),pe=Buffer.alloc(0x300+data.length),at=0x80,optional=at+24,section=optional+224,root=0x200;
 pe.writeUInt16LE(0x5a4d);pe.writeUInt32LE(at,0x3c);pe.writeUInt32LE(0x4550,at);pe.writeUInt16LE(1,at+6);pe.writeUInt16LE(224,at+20);pe.writeUInt16LE(0x10b,optional);pe.writeUInt32LE(0x1000,optional+112);pe.writeUInt32LE(data.length+0x100,optional+116);
 pe.writeUInt32LE(data.length+0x100,section+8);pe.writeUInt32LE(0x1000,section+12);pe.writeUInt32LE(data.length+0x100,section+16);pe.writeUInt32LE(root,section+20);
 pe.writeUInt16LE(1,root+12);pe.writeUInt32LE(0x80000030,root+16);pe.writeUInt32LE(0x80000040,root+20);pe.writeUInt16LE(4,root+0x30);Buffer.from('DATA','utf16le').copy(pe,root+0x32);
 pe.writeUInt16LE(1,root+0x40+14);pe.writeUInt32LE(131,root+0x40+16);pe.writeUInt32LE(0x80000060,root+0x40+20);
 pe.writeUInt16LE(1,root+0x60+14);pe.writeUInt32LE(1033,root+0x60+16);pe.writeUInt32LE(0x80,root+0x60+20);pe.writeUInt32LE(0x1100,root+0x80);pe.writeUInt32LE(data.length,root+0x84);data.copy(pe,root+0x100);
 assert.deepEqual(embeddedSetupZip(pe),data);const invalid=Buffer.from(pe);invalid.writeUInt32LE(0xffffffff,root+0x80);assert.throws(()=>embeddedSetupZip(invalid));
});
test('signed update channels cannot install a sibling or renamed executable',()=>{
 const pair=generateKeyPairSync('ed25519'),manifest={app:APP_ID,v:1,channel:'second',version:'162.0.0',notes:'fixture',asset:{url:'https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v162/artocord-Second-Setup-162.0.0.exe',sha256:'a'.repeat(64),size:5000}},signed=signedEnvelope(manifest,pair.privateKey);
 assert.equal(verifyUpdate(signed,pair.publicKey,'161.0.0',{channel:'second'}).version,'162.0.0');assert.throws(()=>verifyUpdate(signed,pair.publicKey,'161.0.0'),/channel/);
 assert.throws(()=>verifyUpdate(signedEnvelope({...manifest,asset:{...manifest.asset,url:manifest.asset.url.replace('Second-','')}},pair.privateKey),pair.publicKey,'161.0.0',{channel:'second'}));
});

import {repairBootFiles} from '../native/recover-engine.mjs';
import {createHash}from 'node:crypto';
test('V8 repair needs an exact engine and archive, preserves a damaged copy, ignores unknown versions', t=>{
 const hash=x=>createHash('sha256').update(x).digest('hex'),root=fs.mkdtempSync(path.join(os.tmpdir(),'compat-'));
 t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
 const host={version:'1.0.1',directory:path.join(root,'app-1.0.1')};
 fs.mkdirSync(host.directory);fs.mkdirSync(path.join(root,'packages'));
 const name='snapshot_blob.bin',dst=path.join(host.directory,name),cache=path.join(root,'packages/Discord-1.0.1-full.nupkg');
 const data=Buffer.from('correct'),archive=zip([['lib/net45/'+name,data]]);
 const pins={'1.0.1':{pkg:hash(archive),files:{[name]:hash(data)},exe:hash('host')}};
 fs.writeFileSync(path.join(host.directory,'Discord.exe'),'host');
 fs.writeFileSync(cache,'bad');assert.throws(()=>repairBootFiles(root,host,pins));assert(!fs.existsSync(dst));
 fs.writeFileSync(cache,archive);assert.deepEqual(repairBootFiles(root,host,pins),[name]);
 assert.deepEqual(fs.readFileSync(dst),data);
 assert.deepEqual(repairBootFiles(root,host,pins),[]);
 fs.writeFileSync(dst,'damaged');
 assert.deepEqual(repairBootFiles(root,host,{}),[]);
 assert.deepEqual(repairBootFiles(root,host,pins),[name]);
 assert.equal(fs.readFileSync(path.join(host.directory,fs.readdirSync(host.directory).find(k=>k.endsWith('.bak'))),'utf8'),'damaged');
});
