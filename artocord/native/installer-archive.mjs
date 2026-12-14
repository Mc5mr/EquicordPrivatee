/* SPDX-License-Identifier: GPL-3.0-or-later */
import {inflateRawSync}from 'node:zlib';import fs from './runtime-fs.mjs';import path from 'node:path';
function bounds(bytes,at,size){if(!Number.isSafeInteger(at)||!Number.isSafeInteger(size)||at<0||size<0||at+size>bytes.length)throw Error('Truncated runtime package');}
const table=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0;});
export function crc32(bytes){let value=0xffffffff;for(const byte of bytes)value=table[(value^byte)&255]^(value>>>8);return (value^0xffffffff)>>>0;}
export function embeddedSetupZip(bytes){
 bounds(bytes,0x3c,4);if(bytes.readUInt16LE(0)!==0x5a4d)throw Error('Invalid official installer');
 const pe=bytes.readUInt32LE(0x3c);bounds(bytes,pe,24);if(bytes.readUInt32LE(pe)!==0x4550)throw Error('Invalid PE header');
 const count=bytes.readUInt16LE(pe+6),size=bytes.readUInt16LE(pe+20),optional=pe+24,magic=bytes.readUInt16LE(optional);if(count<1||count>96||![0x10b,0x20b].includes(magic))throw Error('Unsupported PE installer');
 const directory=optional+(magic===0x20b?112:96)+16;bounds(bytes,directory,8);
 const rootRva=bytes.readUInt32LE(directory),sections=optional+size;bounds(bytes,sections,count*40);
 function offset(rva){for(let i=0;i<count;i++){const at=sections+i*40,virtual=bytes.readUInt32LE(at+12),raw=bytes.readUInt32LE(at+20),span=bytes.readUInt32LE(at+16);if(rva>=virtual&&rva<virtual+span){const result=raw+rva-virtual;bounds(bytes,result,1);return result;}}throw Error('Invalid PE resource address');}
 const root=offset(rootRva);const candidates=[];
 function walk(relative,keys,depth){
  if(depth>4)throw Error('Invalid PE resource depth');const at=root+relative;bounds(bytes,at,16);const n=bytes.readUInt16LE(at+12)+bytes.readUInt16LE(at+14);if(n>1024)throw Error('Too many PE resources');bounds(bytes,at+16,n*8);
  for(let i=0;i<n;i++){
   const entry=at+16+i*8,name=bytes.readUInt32LE(entry),next=bytes.readUInt32LE(entry+4);let key=name;
   if(name>>>31){const text=root+(name&0x7fffffff);bounds(bytes,text,2);const length=bytes.readUInt16LE(text);bounds(bytes,text+2,length*2);key=bytes.subarray(text+2,text+2+length*2).toString('utf16le');}
   const trail=[...keys,key];if(next>>>31){walk(next&0x7fffffff,trail,depth+1);continue;}
   const data=root+next;bounds(bytes,data,16);const address=offset(bytes.readUInt32LE(data)),length=bytes.readUInt32LE(data+4);bounds(bytes,address,length);
   if(trail[0]==='DATA'&&length>1000000&&bytes.readUInt32LE(address)===0x04034b50)candidates.push(bytes.subarray(address,address+length));
  }
 }
 walk(0,[],0);if(candidates.length!==1)throw Error('Expected one official Squirrel package');return candidates[0];
}
export function zipEntries(bytes,{maxBytes=1200*1024*1024,maxEntries=10000}={}){
 let end=-1;for(let at=bytes.length-22;at>=Math.max(0,bytes.length-65557);at--)if(bytes.readUInt32LE(at)===0x06054b50&&at+22+bytes.readUInt16LE(at+20)===bytes.length){end=at;break;}
 if(end<0)throw Error('ZIP directory missing');const count=bytes.readUInt16LE(end+10),size=bytes.readUInt32LE(end+12),start=bytes.readUInt32LE(end+16);if(bytes.readUInt16LE(end+4)!==0||bytes.readUInt16LE(end+6)!==0||count>maxEntries||count===65535)throw Error('Unsupported ZIP package');bounds(bytes,start,size);
 const output=[];let at=start,total=0;
 for(let i=0;i<count;i++){
  bounds(bytes,at,46);if(bytes.readUInt32LE(at)!==0x02014b50)throw Error('Invalid ZIP directory');
  const flags=bytes.readUInt16LE(at+8),method=bytes.readUInt16LE(at+10),packed=bytes.readUInt32LE(at+20),length=bytes.readUInt32LE(at+24),nameLength=bytes.readUInt16LE(at+28),extra=bytes.readUInt16LE(at+30),comment=bytes.readUInt16LE(at+32),attributes=bytes.readUInt32LE(at+38),local=bytes.readUInt32LE(at+42);
  bounds(bytes,at+46,nameLength+extra+comment);const name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(at+46,at+46+nameLength)).replaceAll('\\','/');
  if(flags&1||![0,8].includes(method)||name.startsWith('/')||name.split('/').some(p=>p==='..'||p==='.'||/[:\x00-\x1f<>"|?*]/.test(p))||((attributes>>>16)&0xf000)===0xa000)throw Error('Unsafe ZIP entry');
  total+=length;if(total>maxBytes||length===0xffffffff||packed===0xffffffff)throw Error('Runtime package too large');
  bounds(bytes,local,30);if(bytes.readUInt32LE(local)!==0x04034b50)throw Error('Invalid ZIP entry header');const data=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28);bounds(bytes,data,packed);
  const checksum=bytes.readUInt32LE(at+16);
  output.push({name,length,read(){const input=bytes.subarray(data,data+packed),value=method===0?input:inflateRawSync(input,{maxOutputLength:length||1});if(value.length!==length||crc32(value)!==checksum)throw Error('Runtime ZIP checksum mismatch');return value;}});
  at+=46+nameLength+extra+comment;
 }
 if(at!==start+size)throw Error('Unexpected ZIP directory size');return output;
}
export function extractZipPrefix(bytes,destination,prefix){
 const root=path.resolve(destination);fs.mkdirSync(root,{recursive:true});let files=0;
 for(const entry of zipEntries(bytes)){if(!entry.name.startsWith(prefix)||entry.name.endsWith('/'))continue;const relative=entry.name.slice(prefix.length);if(!relative)continue;const output=path.resolve(root,relative);if(!output.startsWith(root+path.sep))throw Error('Runtime file escaped its directory');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,entry.read(),{flag:'wx'});files++;}
 if(!files)throw Error('Official desktop files were missing');return files;
}
