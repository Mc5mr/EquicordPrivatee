/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {createHash,createPublicKey}from 'node:crypto';import {signedEnvelope,verifyUpdate,APP_ID}from '../common/protocol.mjs';
const [exe,keyFile,notesFile,out,repository='Mc5mr/EquicordPrivate']=process.argv.slice(2);
if(!exe||!keyFile||!notesFile||!out)throw Error('Usage: node scripts/sign-update.mjs INSTALLER PRIVATE_KEY NOTES_FILE OUTPUT_JSON');
if(!['Mc5mr/EquicordPrivate','Mc5mr/EquicordPrivatee'].includes(repository))throw Error('Untrusted release repository');
const version=path.basename(exe).match(/^artocord-Setup-(\d+)\.(\d+)\.(\d+)\.exe$/)?.slice(1).join('.');
if(!version)throw Error('Installer filename must be artocord-Setup-X.Y.Z.exe');
const stat=fs.statSync(exe);if(!stat.isFile()||stat.size<1024||stat.size>512*1024*1024)throw Error('Invalid installer size');
const hash=createHash('sha256');for await(const chunk of fs.createReadStream(exe))hash.update(chunk);
const key=fs.readFileSync(keyFile,'utf8'),trust=JSON.parse(fs.readFileSync(new URL('../assets/trust.json',import.meta.url),'utf8'));
if(createPublicKey(key).export({format:'pem',type:'spki'})!==trust.updatePublicKey)throw Error('Wrong update signing key: the application will reject it');
const manifest={app:APP_ID,v:1,version,notes:fs.readFileSync(notesFile,'utf8'),asset:{url:'https://github.com/'+repository+'/releases/download/artocord-v'+version.split('.')[0]+'/'+path.basename(exe),sha256:hash.digest('hex'),size:stat.size}};
const envelope=signedEnvelope(manifest,key);verifyUpdate(envelope,trust.updatePublicKey,'0.0.0');fs.writeFileSync(out,JSON.stringify(envelope,null,2)+'\n',{flag:'wx'});console.log('Signed update',version,manifest.asset.sha256,manifest.asset.size);
