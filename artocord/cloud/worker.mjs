/* SPDX-License-Identifier: GPL-3.0-or-later */
import {DurableObject}from 'cloudflare:workers';import {httpServerHandler}from 'cloudflare:node';
import {timingSafeEqual}from 'node:crypto';
import {PrivateUpdateSource}from '../server/private-updates.mjs';
import {LicenseStore}from '../server/store.mjs';
import {createService}from '../server/main.mjs';import {DurableSqlite}from './sqlite.mjs';
import {sha256,normalizeCode,signedEnvelope,APP_ID,DAY}from '../common/protocol.mjs';
import html from './static/index.txt';import js from './static/app.txt';import css from './static/style.txt';
const assets={'index.html':html,'app.js':js,'style.css':css};
function migrationAuthorized(request,expected){
 const actual=request.headers.get('Authorization')?.replace(/^Bearer /,'');
 return typeof expected==='string'&&/^[a-f0-9]{64}$/.test(expected)&&typeof actual==='string'&&/^[a-f0-9]{64}$/.test(actual)&&timingSafeEqual(Buffer.from(expected),Buffer.from(actual));
}
const response=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
export class ArtocordLicenseService extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.database=new DurableSqlite(ctx.storage);}
 initialize(origin){
  if(this.service)return;
  if(!this.env.ARTOCORD_CONFIG)throw Error('Service configuration is missing');
  this.config={...JSON.parse(this.env.ARTOCORD_CONFIG),publicUrl:origin,bind:'127.0.0.1',trustProxy:true};
  this.updateStore=new LicenseStore(':durable:',this.config,Date.now,this.database);this.updates=new PrivateUpdateSource(this.updateStore,this.config);
  this.service=createService(this.config,':durable:',{database:this.database,assets,updates:this.updates});
  this.handler=httpServerHandler(this.service.server);
  this.database.exec('CREATE TABLE IF NOT EXISTS setup_state(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
 }
 async fetch(request){
  try{this.initialize(new URL(request.url).origin);}catch{return response(503,'setup_required');}
  const path=new URL(request.url).pathname;
  if(path.startsWith('/download/')&&request.method==='GET'){const match=path.match(/^\/download\/([A-Za-z0-9_-]+)(\/source)?$/);if(!match)return response(404,'not_found');try{return await this.updates.sharedDownload(match[1],!!match[2])??response(404,'not_found');}catch{return response(403,'download_link_expired');}}
  if(['/updates/stable.json','/updates/canary.json'].includes(path)&&request.method==='GET'){try{const manifest=await this.updates.manifest(this.config.publicUrl,path.includes('/canary.json')?'canary':'stable');return manifest?Response.json(manifest,{headers:{'Cache-Control':'no-store'}}):response(404,'updates_not_connected');}catch{return response(503,'update_source_unavailable');}}
  if(path.startsWith('/updates/')&&request.method==='GET'){try{return await this.updates.download(request,path.slice(9))??response(404,'not_found');}catch{return response(403,'active_license_required');}}
  if(path==='/v1/discovery'&&request.method==='GET')return Response.json(signedEnvelope({app:APP_ID,v:1,purpose:'service-discovery',origin:this.config.publicUrl,issuedAt:Date.now(),validUntil:Date.now()+180*DAY},this.config.licensePrivateKey),{headers:{'Cache-Control':'no-store'}});
  if(path==='/_setup/ready'){
   if(request.method!=='GET')return response(404,'not_found');
   if(!migrationAuthorized(request,this.env.ARTOCORD_MIGRATION_TOKEN))return response(403,'access_denied');
   return Response.json({ok:true,licenseKeyFingerprint:sha256(this.config.licensePublicKey)},{headers:{'Cache-Control':'no-store'}});
  }
  if(path==='/_setup/import'){
   if(request.method!=='POST')return response(404,'not_found');
   if(!migrationAuthorized(request,this.env.ARTOCORD_MIGRATION_TOKEN))return response(403,'access_denied');
   if(Number(request.headers.get('Content-Length')||0)>8*1024*1024)return response(413,'body_too_large');
   let raw='';try{const reader=request.body?.getReader(),decoder=new TextDecoder();if(reader){for(;;){const{value,done}=await reader.read();if(done)break;raw+=decoder.decode(value,{stream:true});if(raw.length>8*1024*1024){await reader.cancel();return response(413,'body_too_large');}}raw+=decoder.decode();}}catch{return response(400,'invalid_snapshot');}
   let failure='invalid_snapshot';
   try{
    const snapshot=JSON.parse(raw);
    if(snapshot.v!==1||snapshot.fingerprint!==sha256(this.config.licensePublicKey)||!Array.isArray(snapshot.licenses)||snapshot.licenses.length>10000)throw Error('snapshot');
    failure='migration_storage_error';
    const columns=['id','code_hash','encrypted_code','label','created','days','activated','expires','device','public_key','epoch','revoked'];
    this.database.transactionSync(()=>{
     if(this.database.prepare('SELECT count(*) AS n FROM licenses').get().n||this.database.prepare("SELECT value FROM setup_state WHERE key='imported'").get())throw Error('already_initialized');
     for(const row of snapshot.licenses){
      failure='invalid_record';
      if(!row||typeof row.id!=='string'||!/^[a-f0-9-]{36}$/.test(row.id)||typeof row.code_hash!=='string'||!/^[a-f0-9]{64}$/.test(row.code_hash)||typeof row.encrypted_code!=='string'||row.encrypted_code.length>512||typeof row.label!=='string'||row.label.length>160||!Number.isSafeInteger(row.created)||!Number.isSafeInteger(row.days)||row.days<1||!Number.isSafeInteger(row.epoch)||row.epoch<1||![0,1].includes(row.revoked))throw Error('record');
      failure='encryption_key_mismatch';
      const code=normalizeCode(this.service.store.unseal(row.encrypted_code));if(!code||sha256(code)!==row.code_hash)throw Error('encryption_key_mismatch');
      failure='migration_storage_error';
      this.database.prepare('INSERT INTO licenses('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')').run(...columns.map(key=>row[key]??null));
     }
     this.database.prepare("INSERT INTO setup_state VALUES('imported',?)").run(String(Date.now()));
    });
    return Response.json({ok:true,licenses:snapshot.licenses.length});
   }catch(error){return response(error.message==='already_initialized'?409:400,error.message==='already_initialized'?'already_initialized':failure);}
  }
  return this.handler.fetch(request,this.env,this.ctx);
 }
}
export default{
 async fetch(request,env){
  if(!env.ARTOCORD_CONFIG)return response(503,'setup_required');
  const headers=new Headers(request.headers),ip=headers.get('CF-Connecting-IP');
  headers.delete('X-Forwarded-For');if(ip&&/^[a-fA-F0-9:.]{3,64}$/.test(ip))headers.set('X-Forwarded-For',ip);
  const stub=env.LICENSES.get(env.LICENSES.idFromName('artocord-licenses'));
  return stub.fetch(new Request(request,{headers}));
 }
};
