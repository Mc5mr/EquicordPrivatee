/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {spawn}from 'node:child_process';import {fileURLToPath}from 'node:url';import assert from 'node:assert/strict';import {generateKeyPairSync,randomBytes}from 'node:crypto';
import {createConfig}from '../server/setup.mjs';import {LicenseStore}from '../server/store.mjs';import {LicenseClient}from '../common/license-client.mjs';import {sha256,openEnvelope}from '../common/protocol.mjs';
await import('../cloud/prepare.mjs');
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),cloud=path.join(home,'cloud'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-worker-'));
const configFile=path.join(cloud,'.dev.vars'),{config,password}=createConfig(),token=randomBytes(32).toString('hex');
const hostedConfig={...config};delete hostedConfig.updatePrivateKey;
fs.writeFileSync(configFile,"ARTOCORD_CONFIG='"+JSON.stringify(hostedConfig)+"'\nARTOCORD_MIGRATION_TOKEN="+token+"\n");
const old=new LicenseStore(':memory:',config),[record]=old.create(1,'existing-owner');
const originalExtra=old.create(3,'اشتراك قديم');
old.db.prepare('UPDATE licenses SET activated=?,expires=?,device=?,public_key=?,epoch=3 WHERE id=?').run(Date.now()-60*86400000,Date.now()-86400000,sha256('old-device'),'old-public-key',originalExtra[0].id);
old.db.prepare('UPDATE licenses SET revoked=1,epoch=2 WHERE id=?').run(originalExtra[1].id);
const cli=path.join(cloud,'node_modules/wrangler/bin/wrangler.js'),url='http://127.0.0.1:17870';let child,output='';
try{
 child=spawn(process.execPath,[cli,'dev','--config',path.join(cloud,'wrangler.jsonc'),'--local','--ip','127.0.0.1','--port','17870','--persist-to',path.join(tmp,'state')],{env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 child.stdout.on('data',chunk=>{output=(output+chunk.toString()).slice(-20000);});child.stderr.on('data',chunk=>{output=(output+chunk.toString()).slice(-20000);});
 let ready=false;for(let i=0;i<90;i++){try{const value=await(await fetch(url+'/health',{signal:AbortSignal.timeout(1000)})).json();if(value.ok&&value.licenseKeyFingerprint===sha256(config.licensePublicKey)){ready=true;break;}}catch{}if(child.exitCode!==null)break;await new Promise(resolve=>setTimeout(resolve,500));}
 assert.ok(ready,'Hosted worker did not initialize: '+output);
 assert.equal((await fetch(url+'/_setup/ready')).status,403);
 assert.equal((await fetch(url+'/_setup/ready',{headers:{Authorization:'Bearer '+String.fromCharCode(233).repeat(64)}})).status,403);
 const setupReady=await fetch(url+'/_setup/ready',{headers:{Authorization:'Bearer '+token}});assert.equal(setupReady.status,200);assert.equal((await setupReady.json()).licenseKeyFingerprint,sha256(config.licensePublicKey));
 const discovery=await(await fetch(url+'/v1/discovery')).json();assert.equal(openEnvelope(discovery,config.licensePublicKey).origin,url);
 assert.equal((await fetch(url+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
 const snapshot={v:1,fingerprint:sha256(config.licensePublicKey),licenses:old.db.prepare('SELECT * FROM licenses').all()};
 const broken=structuredClone(snapshot);broken.licenses[1].encrypted_code='AAAA';
 const rejected=await fetch(url+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(broken)});assert.equal(rejected.status,400);assert.equal((await rejected.json()).error,'encryption_key_mismatch');
 let imported=await fetch(url+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(snapshot)});assert.equal(imported.status,200,await imported.text());
 assert.equal((await fetch(url+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(snapshot)})).status,409);
 const html=await fetch(url+'/admin/');assert.match(await html.text(),/login-form/);assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const login=await fetch(url+'/admin/api/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:url},body:JSON.stringify({password})});assert.equal(login.status,200,await login.clone().text());const csrf=(await login.json()).csrf,cookie=login.headers.get('set-cookie').split(';')[0];
 const page=await(await fetch(url+'/admin/api/licenses',{headers:{Cookie:cookie}})).json();assert.equal(page.total,4);assert.ok(page.licenses.some(row=>row.id===record.id));for(const original of snapshot.licenses){const found=page.licenses.find(row=>row.id===original.id);for(const key of ['label','activated','expires','device','epoch','revoked'])assert.equal(found[key],original[key]);}
 const pair=generateKeyPairSync('ed25519');let saved={};const client=new LicenseClient({identity:{device:sha256('worker-fixture'),publicKey:pair.publicKey.export({type:'spki',format:'der'}).toString('base64'),privateKey:pair.privateKey.export({type:'pkcs8',format:'pem'})},publicKey:config.licensePublicKey,storage:{read:()=>saved,write:value=>saved=value}});
 await client.activate(url,record.code);assert.ok(client.valid());await client.refresh();assert.ok(client.valid());
 const revoke=await fetch(url+'/admin/api/licenses/'+record.id+'/revoke',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,Origin:url,'X-Artocord-CSRF':csrf},body:'{}'});assert.equal(revoke.status,200);await assert.rejects(()=>client.refresh());assert.equal(client.valid(),false);
 console.log('ARTOCORD_CLOUD_SERVICE_PASSED: same original keys and licenses imported once, persistent SQLite, admin login/CSRF, device proof, lease refresh and revocation');
}catch(error){console.error(output.slice(-16000));throw error;}finally{
 if(child&&child.exitCode===null){if(process.platform==='win32'){const killer=spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});await new Promise(resolve=>killer.once('exit',resolve));}else child.kill();}
 old.close();try{fs.unlinkSync(configFile);}catch{}const state=path.join(cloud,'.wrangler');if(fs.existsSync(state)&&!fs.lstatSync(state).isSymbolicLink())fs.rmSync(state,{recursive:true,force:true});try{fs.rmSync(tmp,{recursive:true,force:true});}catch{}
}
