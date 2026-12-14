/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL}from 'node:url';import {inflateRawSync}from 'node:zlib';import {createHash,createPublicKey}from 'node:crypto';import {spawn}from 'node:child_process';
import {signedEnvelope,verifyUpdate,APP_ID}from '../common/protocol.mjs';
export function updateKeyFromZip(zip,expectedPublicKey){
 if(!Buffer.isBuffer(zip)||zip.length>1024*1024)throw Error('Invalid owner key archive');
 let end=-1;for(let i=zip.length-22;i>=Math.max(0,zip.length-65557);i--)if(zip.readUInt32LE(i)===0x06054b50){end=i;break;}
 if(end<0||zip.readUInt16LE(end+4)||zip.readUInt16LE(end+6))throw Error('Unsupported owner key archive');
 const count=zip.readUInt16LE(end+10),entries=[];let offset=zip.readUInt32LE(end+16);
 for(let i=0;i<count;i++){
  if(offset+46>zip.length||zip.readUInt32LE(offset)!==0x02014b50)throw Error('Invalid owner key archive');
  const flags=zip.readUInt16LE(offset+8),method=zip.readUInt16LE(offset+10),size=zip.readUInt32LE(offset+20),plain=zip.readUInt32LE(offset+24),nameLength=zip.readUInt16LE(offset+28),extraLength=zip.readUInt16LE(offset+30),commentLength=zip.readUInt16LE(offset+32),local=zip.readUInt32LE(offset+42);
  const name=zip.subarray(offset+46,offset+46+nameLength).toString('utf8').replaceAll('\\','/');
  if(name.split('/').pop()==='update-signing-key.pem'){
   if(flags&1||plain>16384||![0,8].includes(method)||local+30>zip.length||zip.readUInt32LE(local)!==0x04034b50)throw Error('Unsupported signing key entry');
   const start=local+30+zip.readUInt16LE(local+26)+zip.readUInt16LE(local+28);if(start+size>zip.length)throw Error('Truncated signing key');
   const bytes=method===8?inflateRawSync(zip.subarray(start,start+size),{maxOutputLength:16384}):zip.subarray(start,start+size);if(bytes.length!==plain)throw Error('Invalid signing key size');entries.push(bytes.toString('utf8'));
  }
  offset+=46+nameLength+extraLength+commentLength;
 }
 if(entries.length!==1||createPublicKey(entries[0]).export({format:'pem',type:'spki'})!==expectedPublicKey)throw Error('This archive does not contain the original update signing key');
 return entries[0];
}
export async function signReviewedInstaller(file,candidate,key,publicKey){
 if(createPublicKey(key).export({format:'pem',type:'spki'})!==publicKey)throw Error('The signing key does not match artocord');
 if(candidate.app!==APP_ID||candidate.v!==1||!Number.isSafeInteger(candidate.asset?.size)||!/^[a-f0-9]{64}$/.test(candidate.asset.sha256)||candidate.review?.packageInspection!=='passed'||candidate.review?.embeddedArchiveIntegrity!=='passed')throw Error('A verified release candidate is required');
 const stat=fs.statSync(file);if(!stat.isFile()||stat.size!==candidate.asset.size)throw Error('The installer size does not match the tested build');
 const hash=createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);if(hash.digest('hex')!==candidate.asset.sha256)throw Error('The installer does not match the reviewed build. Download the correct file first.');
 const {review,...manifest}=candidate,envelope=signedEnvelope(manifest,key);verifyUpdate(envelope,publicKey,'0.0.0');return envelope;
}
async function main(){
 const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),trust=JSON.parse(fs.readFileSync(path.join(home,'assets/trust.json'),'utf8'));
 const response=await fetch('https://raw.githubusercontent.com/Mc5mr/EquicordPrivatee/codex/artocord161-ui/artocord/release-candidate.json',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('The reviewed release candidate is not ready yet');const text=await response.text();if(text.length>100000)throw Error('Invalid release candidate');const candidate=JSON.parse(text);
 const roots=[home,path.dirname(home),process.env.USERPROFILE&&path.join(process.env.USERPROFILE,'Downloads')].filter(Boolean),files=[];
 for(const root of roots)try{for(const name of fs.readdirSync(root))files.push(path.join(root,name));}catch{}
 const archive=files.filter(file=>/^artocord-owner-keys(?: \(\d+\))?\.zip$/.test(path.basename(file))).find(file=>{try{return fs.statSync(file).isFile();}catch{return false;}});
 let key;const direct=path.join(home,'private/update-signing-key.pem');
 if(fs.existsSync(direct))key=fs.readFileSync(direct,'utf8');else if(archive)key=updateKeyFromZip(fs.readFileSync(archive),trust.updatePublicKey);else throw Error('Keep the original artocord-owner-keys.zip beside this service folder. No private key will be uploaded.');
 const pattern=new RegExp('^artocord-Setup-'+candidate.version.replaceAll('.','\\.')+'(?: \\(\\d+\\))?\\.exe$');
 const matches=files.filter(file=>pattern.test(path.basename(file)));if(!matches.length)throw Error('Download the tested artocord installer beside this service folder first.');
 let envelope;for(const file of matches.slice(0,5))try{envelope=await signReviewedInstaller(file,candidate,key,trust.updatePublicKey);break;}catch{}
 if(!envelope)throw Error('No downloaded installer matches the reviewed checksum. No update was signed.');
 const output=path.join(home,'artocord-update.json');fs.writeFileSync(output,JSON.stringify(envelope,null,2),{mode:0o600});
 console.log('Signed update '+candidate.version+'. The original signing key stayed on this computer.');
 console.log('Send this public signature file to finish publishing the verified update:\n'+output);
 if(process.platform==='win32'){
  const clipboard=spawn('powershell.exe',['-NoProfile','-Command','Set-Clipboard -Value ([Console]::In.ReadToEnd())'],{windowsHide:true,stdio:['pipe','ignore','ignore']});clipboard.stdin.end(JSON.stringify(envelope));clipboard.on('error',()=>{});
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
