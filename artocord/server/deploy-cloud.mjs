/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from 'node:url';import {spawn}from 'node:child_process';import {randomBytes}from 'node:crypto';import {DatabaseSync}from 'node:sqlite';
import {loadOwnerConfig}from './launcher.mjs';import {sha256}from '../common/protocol.mjs';import {verifyServiceDiscovery}from '../common/service-discovery.mjs';
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),directory=path.join(home,'private'),cloud=path.join(home,'cloud'),cli=path.join(cloud,'node_modules/wrangler/bin/wrangler.js');
function command(args,{interactive=false,outputFile}={}){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[cli,...args],{cwd:cloud,env:{...process.env,WRANGLER_SEND_METRICS:'false',...(interactive?{}:{CI:'1'}),...(outputFile?{WRANGLER_OUTPUT_FILE_PATH:outputFile}:{})},stdio:interactive?'inherit':['ignore','pipe','pipe'],windowsHide:true});let output='';
  if(!interactive){const write=chunk=>{const value=chunk.toString();output+=value;process.stdout.write(value);};child.stdout.on('data',write);child.stderr.on('data',write);}
  child.once('error',reject);child.once('exit',code=>code===0?resolve(output):reject(Error('Cloudflare command failed ('+code+').')));
 });
}
async function health(origin){try{const r=await fetch(origin+'/health',{signal:AbortSignal.timeout(5000)});if(r.ok)return await r.json();}catch{}return undefined;}
let secretFile,deployOutput;
try{
 await import('../cloud/prepare.mjs');
 const config=loadOwnerConfig(directory,path.join(home,'assets/trust.json'));
 if(!fs.existsSync(cli))throw Error('Extract the complete license-service ZIP, including the cloud folder.');
 console.log('Sign in to your own Cloudflare account in the browser window. No domain purchase is needed.');
 await command(['login'],{interactive:true});
 deployOutput=path.join(directory,'.cloud-deploy-'+process.pid+'.ndjson');
 await command(['deploy','--config','wrangler.jsonc'],{interactive:true,outputFile:deployOutput});
 const result=fs.readFileSync(deployOutput,'utf8');fs.unlinkSync(deployOutput);deployOutput=undefined;
 const match=result.match(/https:\/\/artocord-licenses\.[a-z0-9-]+\.workers\.dev/);
 if(!match)throw Error('Cloudflare did not return the worker address. See the deployment output above.');
 const origin=match[0],previous=await health(origin);
 if(previous?.ok&&previous.licenseKeyFingerprint!==sha256(config.licensePublicKey))throw Error('This Cloudflare worker uses different keys. Original keys and subscriptions were preserved; stop and check the account.');
 const migrationToken=randomBytes(32).toString('hex');
 secretFile=path.join(directory,'.cloud-secrets-'+process.pid+'.json');
 const hostedConfig={...config};delete hostedConfig.updatePrivateKey;
 fs.writeFileSync(secretFile,JSON.stringify({ARTOCORD_CONFIG:JSON.stringify(hostedConfig),ARTOCORD_MIGRATION_TOKEN:migrationToken}),{flag:'wx',mode:0o600});
 console.log('Saving the existing signing keys as private Cloudflare secrets...');
 await command(['secret','bulk',secretFile,'--config','wrangler.jsonc']);fs.unlinkSync(secretFile);secretFile=undefined;
 let active=false;for(let i=0;i<30;i++){const value=await health(origin);if(value?.ok&&value.licenseKeyFingerprint===sha256(config.licensePublicKey)){active=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));}
 if(!active)throw Error('The hosted service is not ready. Run this setup again; existing keys were not regenerated.');
 const file=path.join(directory,'licenses.db'),snapshot={v:1,fingerprint:sha256(config.licensePublicKey),licenses:[]};
 if(fs.existsSync(file)){const database=new DatabaseSync(file,{readOnly:true});try{snapshot.licenses=database.prepare('SELECT * FROM licenses').all();}finally{database.close();}}
 const migrated=await fetch(origin+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+migrationToken},body:JSON.stringify(snapshot),signal:AbortSignal.timeout(30000)});
 if(!migrated.ok&&migrated.status!==409)throw Error('The original subscriptions were not imported. Original local files were preserved.');
 console.log(migrated.status===409?'The existing hosted subscription database was preserved.':'Existing codes and subscription dates were imported without resetting their duration.');
 const signed=await(await fetch(origin+'/v1/discovery',{signal:AbortSignal.timeout(10000)})).json();verifyServiceDiscovery(signed,config.licensePublicKey);
 fs.writeFileSync(path.join(home,'artocord-service.json'),JSON.stringify(signed,null,2));
 fs.writeFileSync(path.join(home,'cloud-address.txt'),origin+'\r\n'+origin+'/admin/\r\n');
 const profile=process.env.APPDATA&&path.join(process.env.APPDATA,'artocord','activation.json');
 try{if(profile){const stat=fs.lstatSync(profile);if(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<20000){const saved=JSON.parse(fs.readFileSync(profile,'utf8'));if(saved.device&&saved.publicKey){const temporary=profile+'.cloud-'+process.pid;fs.writeFileSync(temporary,JSON.stringify({...saved,server:origin}),{flag:'wx',mode:0o600});fs.renameSync(temporary,profile);}}}}catch{console.log('Use the new server address in artocord if its saved address still points to localhost.');}
 console.log('\nCloud setup complete:\n'+origin+'\nAdmin panel:\n'+origin+'/admin/');
 console.log('Use the same administrator password. Generate a separate code for each friend.');
 console.log('Public server discovery is saved in artocord-service.json. It contains no private keys.');
}catch(error){console.error(error.message);process.exitCode=1;}finally{if(secretFile)try{fs.unlinkSync(secretFile);}catch{}if(deployOutput)try{fs.unlinkSync(deployOutput);}catch{}}
