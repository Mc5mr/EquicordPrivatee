/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {randomUUID}from 'node:crypto';
import {createIdentity}from '../common/license-client.mjs';
const readRegular=file=>{try{const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>20000)return undefined;const value=JSON.parse(fs.readFileSync(file,'utf8'));return value&&typeof value==='object'&&!Array.isArray(value)?value:undefined;}catch{return undefined;}};
export function sharedActivationStore(directory,{fileSystem=fs}={}){
 const fs=fileSystem;
 const root=path.resolve(directory),file=path.join(root,'activation.json');fs.mkdirSync(root,{recursive:true,mode:0o700});
 return {file,read:()=>readRegular(file),write(value){
  if(!value||typeof value.device!=='string'||typeof value.publicKey!=='string'||typeof value.privateKey!=='string')throw Error('Invalid activation storage');
  const existing=readRegular(file);if(existing&&(existing.device!==value.device||existing.publicKey!==value.publicKey))throw Error('The other artocord application uses a different saved identity');
  if(existing&&JSON.stringify(existing)===JSON.stringify(value))return;
  const temp=file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(value),{flag:'wx',mode:0o600});fs.renameSync(temp,file);}catch(error){try{fs.unlinkSync(temp);}catch{}throw error;}
 }};
}
export async function initializeSharedIdentity({directory,secureStorage,device,legacyFile,delay=ms=>new Promise(r=>setTimeout(r,ms))}){
 const store=sharedActivationStore(directory),lock=path.join(directory,'identity.lock');let handle;
 for(let attempt=0;attempt<200;attempt++){
  try{handle=fs.openSync(lock,'wx',0o600);fs.writeFileSync(handle,JSON.stringify({pid:process.pid,created:Date.now()}));break;}
  catch(error){if(handle!==undefined){try{fs.closeSync(handle);}catch{}try{fs.unlinkSync(lock);}catch{}handle=undefined;}if(error.code!=='EEXIST')throw error;
   try{const current=readRegular(lock);if(current?.pid&&Date.now()-current.created>30000){let alive=true;try{process.kill(current.pid,0);}catch(e){if(e.code==='ESRCH')alive=false;}if(!alive)fs.unlinkSync(lock);}}catch{}
   await delay(25);
  }
 }
 if(handle===undefined)throw Error('Close the other artocord setup and retry activation');
 try{
  if(!store.read()&&legacyFile){const old=readRegular(legacyFile);if(old?.privateKey&&old.device===device){try{secureStorage.decryptString(Buffer.from(old.privateKey,'base64'));store.write(old);}catch{}}}
  return {store,identity:createIdentity(store,secureStorage,device)};
 }finally{fs.closeSync(handle);try{fs.unlinkSync(lock);}catch{}}
}
