// SPDX-License-Identifier: GPL-3.0-or-later
import {crc32,deflateRawSync,inflateRawSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {bundledPurify} from './bundled-purify.mjs';
import {verifyPurify} from './voice-install.mjs';
import manifest from './purify.json' with {type:'json'};

// Only eight pinned resources plus attribution. Never run the upstream installer.
export function pack(base){
 const read=bundledPurify(base);
 verifyPurify(read);
 const files=manifest.map(({name,size})=>[name,read(name,size)]);
 for(const name of ['LICENSE.md','NATIVE_PATCH_LICENSE.txt'])files.push([name,readFileSync(join(base,'tools','ProdHallowStereo',name))]);
 files.push(['CREDITS.txt',Buffer.from('PURIFY by Discord Audio Collective (2026). Free software bundle. Independent KyveCord integration, not an official release. See LICENSE.md and NATIVE_PATCH_LICENSE.txt.')]);
 const local=[],central=[],index={};
 let offset=0;
 for(const [name,data] of files){
  const b=Buffer.from(name),z=deflateRawSync(data),header=Buffer.alloc(30),dir=Buffer.alloc(46);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(8,8);header.writeUInt16LE(33,12);
  header.writeUInt32LE(crc32(data),14);header.writeUInt32LE(z.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(b.length,26);
  dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(20,4);header.copy(dir,6,4);dir.writeUInt32LE(offset,42);
  index[name]=[offset+30+b.length,z.length];
  local.push(header,b,z);central.push(dir,b);offset+=30+b.length+z.length;
 }
 const end=Buffer.alloc(22),table=Buffer.concat(central);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);
 end.writeUInt32LE(table.length,12);end.writeUInt32LE(offset,16);
 const archive=Buffer.concat([...local,table,end]);
 return {archive,meta:{index,sha256:createHash('sha256').update(archive).digest('hex')}};
}
export function unpack(archive,meta){
 if(createHash('sha256').update(archive).digest('hex')!==meta.sha256)throw Error('تعذّر التحقق من الحزمة المدمجة.');
 return (name,size)=>{
  const [offset,length]=meta.index[name];
  return inflateRawSync(archive.subarray(offset,offset+length),{maxOutputLength:size});
 };
}
