/* SPDX-License-Identifier: GPL-3.0-or-later */
import {APP_ID,LEASE_MS,DAY,openEnvelope,sha256,signedEnvelope,verifyUpdate}from '../common/protocol.mjs';
const repository='Mc5mr/EquicordPrivate';
export class UpdateSourceError extends Error{constructor(code,status){super(code);this.code=code;this.status=status;}}
export class PrivateUpdateSource {
 constructor(store,config,{fetch=globalThis.fetch}={}){this.store=store;this.config=config;this.fetch=(input,init)=>fetch(input,init);store.db.exec('CREATE TABLE IF NOT EXISTS update_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)');}
 status(){return {available:true,connected:!!this.store.db.prepare("SELECT value FROM update_settings WHERE key='github'").get(),repository};}
 token(){const row=this.store.db.prepare("SELECT value FROM update_settings WHERE key='github'").get();return row&&this.store.unseal(row.value);}
 async connect(token){
  if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{20,240}$/.test(token))throw new UpdateSourceError('github_token_invalid',400);
  let response;
  try{response=await this.fetch('https://api.github.com/repos/'+repository,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'artocord-updates','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)});}
  catch{throw new UpdateSourceError('github_unavailable',503);}
  if(!response.ok){
   const code=response.status===401?'github_token_rejected':response.status===404?'github_repository_denied':response.status===403?'github_api_denied':'github_unavailable';
   throw new UpdateSourceError(code,response.status===401||response.status===403||response.status===404?403:503);
  }
  try{this.store.db.prepare("INSERT INTO update_settings(key,value) VALUES('github',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(this.store.seal(token));this.cached=undefined;return this.status();}
  catch{throw new UpdateSourceError('update_source_save_failed',500);}
 }

 async request(path,accept='application/vnd.github+json',timeout=15000){
  const token=this.token();if(!token)return undefined;
  const response=await this.fetch('https://api.github.com/repos/'+repository+path,{headers:{Authorization:'Bearer '+token,Accept:accept,'User-Agent':'artocord-updates'},signal:AbortSignal.timeout(timeout)});
  if(!response.ok)throw Error('Private update source is unavailable');return response;
 }
 async release(channel='stable'){
  if(!['stable','second'].includes(channel))throw Error('Invalid update channel');
  this.cached??=new Map();const cached=this.cached.get(channel);if(cached&&Date.now()-cached.at<120000)return cached;
  const response=await this.request('/releases?per_page=50');if(!response)return undefined;
  const raw=await response.text();if(raw.length>1024*1024)throw Error('Invalid release list');
  const releases=JSON.parse(raw).filter(r=>!r.draft&&!r.prerelease&&/^artocord-v[1-9]\d{0,5}$/.test(r.tag_name)).sort((a,b)=>Number(b.tag_name.slice(10))-Number(a.tag_name.slice(10)));
  const release=releases[0];if(!release)return undefined;
  const version=release.tag_name.slice(10)+'.0.0',prefix=channel==='second'?'artocord-Second-Setup-':'artocord-Setup-',suffix=channel==='second'?'artocord-second':'artocord',asset=release.assets.find(a=>a.name===prefix+version+'.exe'),reportAsset=release.assets.find(a=>a.name===suffix+'-verification.json'),manifestAsset=release.assets.find(a=>a.name===suffix+'-update.json');
  if(channel==='second'&&!asset&&!reportAsset&&!manifestAsset)return undefined;
  if(!asset||!reportAsset||!manifestAsset||!Number.isSafeInteger(manifestAsset.id)||!Number.isSafeInteger(asset.id)||!Number.isSafeInteger(reportAsset.id))throw Error('Verified update files are missing');
  const reportResponse=await this.request('/releases/assets/'+reportAsset.id,'application/octet-stream'),text=await reportResponse.text();if(text.length>20000)throw Error('Invalid verification report');const report=JSON.parse(text);
  if(report.version!==version||report.installer!==asset.name||report.bytes!==asset.size||report.packageInspection!=='passed'||report.embeddedArchiveIntegrity!=='passed'||!/^[a-f0-9]{64}$/.test(report.sha256)||asset.digest&&asset.digest!=='sha256:'+report.sha256)throw Error('Release verification does not match the installer');
  const signedResponse=await this.request('/releases/assets/'+manifestAsset.id,'application/octet-stream'),signedText=await signedResponse.text();if(signedText.length>100000)throw Error('Invalid signed update');const envelope=JSON.parse(signedText),manifest=verifyUpdate(envelope,this.config.updatePublicKey,'0.0.0',{allowCurrent:true,channel});
  if(manifest.version!==version||manifest.asset.sha256!==report.sha256||manifest.asset.size!==asset.size||manifest.asset.url!=='https://github.com/'+repository+'/releases/download/'+release.tag_name+'/'+asset.name)throw Error('Offline update signature does not match the release');
  const result={at:Date.now(),version,asset,assets:release.assets,sha256:report.sha256,envelope};this.cached.set(channel,result);return result;
 }
 async manifest(_origin,channel='stable'){const release=await this.release(channel);return release?.envelope;}
 authorize(request){
  const token=request.headers.get('Authorization')?.replace(/^Bearer /,'');if(typeof token!=='string'||token.length>12000)throw Error('License required');
  const lease=openEnvelope(JSON.parse(Buffer.from(token,'base64url').toString('utf8')),this.config.licensePublicKey),now=Date.now();
  const row=this.store.db.prepare('SELECT * FROM licenses WHERE id=?').get(lease.license??'');
  if(lease.app!==APP_ID||lease.v!==1||!row||row.revoked||row.expires<=now||lease.device!==row.device||lease.key!==sha256(row.public_key??'')||lease.epoch!==row.epoch||!Number.isSafeInteger(lease.issuedAt)||!Number.isSafeInteger(lease.validUntil)||lease.issuedAt>now+30000||lease.validUntil<=now||lease.validUntil-lease.issuedAt>LEASE_MS)throw Error('License required');
 }
 async share(id,origin){
  const row=this.store.db.prepare('SELECT * FROM licenses WHERE id=?').get(id);if(!row||row.revoked||row.expires&&row.expires<=Date.now())throw Error('Subscription unavailable');
  const release=await this.release();if(!release)throw Error('Publish a verified release first');
  const issuedAt=Date.now(),token=Buffer.from(JSON.stringify(signedEnvelope({app:APP_ID,v:1,purpose:'installer-share',license:id,issuedAt,validUntil:issuedAt+DAY},this.config.licensePrivateKey))).toString('base64url');
  return{url:origin+'/download/'+token,sourceUrl:origin+'/download/'+token+'/source'};
 }
 async sharedDownload(token,source=false){
  if(typeof token!=='string'||token.length>12000)throw Error('Invalid download link');
  const ticket=openEnvelope(JSON.parse(Buffer.from(token,'base64url').toString('utf8')),this.config.licensePublicKey),now=Date.now(),row=this.store.db.prepare('SELECT * FROM licenses WHERE id=?').get(ticket.license??'');
  if(ticket.app!==APP_ID||ticket.v!==1||ticket.purpose!=='installer-share'||!Number.isSafeInteger(ticket.issuedAt)||!Number.isSafeInteger(ticket.validUntil)||ticket.issuedAt>now+30000||ticket.validUntil<=now||ticket.validUntil-ticket.issuedAt>DAY||!row||row.revoked||row.expires&&row.expires<=now)throw Error('Invalid download link');
  const release=await this.release();if(!release)return undefined;
  const name=source?'artocord-corresponding-source-'+release.version.split('.')[0]+'.zip':release.asset.name,asset=release.assets.find(a=>a.name===name);
  if(!asset||!Number.isSafeInteger(asset.id)||asset.size>512*1024*1024)return undefined;
  const response=await this.request('/releases/assets/'+asset.id,'application/octet-stream',600000);
  return new Response(response.body,{status:200,headers:{'Content-Type':source?'application/zip':'application/octet-stream','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer'}});
 }
 async optionalAudio(release,name){
  const archive='PURIFY-'+release.version+'.zip';
  if(name!=='purify.json'&&name!==archive)return undefined;
  const metadata=release.assets.find(a=>a.name==='purify.json');
  const file=release.assets.find(a=>a.name===archive);
  if(!metadata||!file||!Number.isSafeInteger(metadata.id)||!Number.isSafeInteger(file.id)||
   !Number.isSafeInteger(metadata.size)||metadata.size<1||metadata.size>65536||
   !Number.isSafeInteger(file.size)||file.size<4||file.size>64*1024*1024)return undefined;
  const response=await this.request('/releases/assets/'+metadata.id,'application/octet-stream');
  const raw=await response.text();
  if(raw.length>65536)return undefined;
  const env=JSON.parse(raw),info=openEnvelope(env,this.config.updatePublicKey);
  if(info?.app!==APP_ID||info.v!==1||info.kind!=='optional-audio'||info.product!=='PURIFY'||
   info.clientVersion!==release.version||info.size!==file.size||
   !Number.isSafeInteger(info.expiresAt)||info.expiresAt<=Date.now()||
   !/^[a-f0-9]{64}$/.test(info.sha256)||file.digest!=='sha256:'+info.sha256)return undefined;
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  if(name==='purify.json')return Response.json(env,{headers});
  const data=await this.request('/releases/assets/'+file.id,'application/octet-stream',90000);
  return new Response(data.body,{headers:{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="'+archive+'"'}});
 }
 async download(request,name){
  this.authorize(request);const channel=/^artocord-Second-Setup-\d+\.\d+\.\d+\.exe$/.test(name)?'second':'stable',release=await this.release(channel);if(!release)return undefined;
  if(name==='purify.json'||name==='PURIFY-'+release.version+'.zip')return this.optionalAudio(release,name);
  const valid=name===release.asset.name||name==='artocord-corresponding-source-'+release.version.split('.')[0]+'.zip';if(!valid)return undefined;
  const asset=release.assets.find(a=>a.name===name);if(!asset||!Number.isSafeInteger(asset.id)||asset.size>512*1024*1024)return undefined;
  const response=await this.request('/releases/assets/'+asset.id,'application/octet-stream',600000);
  return new Response(response.body,{status:200,headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private, no-store'}});
 }
}
