/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createHash}from 'node:crypto';
export function discordAssetFingerprint(html,origin){
 if(typeof html!=='string'||html.length>1024*1024)throw Error('Invalid Discord document');
 const root=new URL(origin);if(!['discord.com','canary.discord.com','ptb.discord.com'].includes(root.hostname)||root.protocol!=='https:')throw Error('Invalid Discord origin');
 const scripts=[];
 for(const match of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi)){
  const url=new URL(match[1]??match[2],root);
  if(url.origin===root.origin&&/^\/assets\/[^/]+\.js$/.test(url.pathname)&&!url.search)scripts.push(url.pathname);
 }
 if(!scripts.length)throw Error('Discord build could not be identified');
 return createHash('sha256').update([...new Set(scripts)].sort().join('\n')).digest('hex');
}
export class DiscordUpdateMonitor {
 constructor({origin='https://discord.com',fetch=globalThis.fetch,notify=()=>{}}={}){this.origin=origin;this.fetch=fetch;this.notify=notify;this.state={available:false,checkedAt:0};}
 snapshot(){return {...this.state};}
 acknowledge(){this.baseline=this.latest;this.state.available=false;this.notify(this.snapshot());}
 async check(){
  if(this.inflight)return this.inflight;
  this.inflight=(async()=>{
   try{
    const response=await this.fetch(this.origin+'/app',{headers:{Accept:'text/html'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Discord update check failed');
    const html=await response.text(),fingerprint=discordAssetFingerprint(html,this.origin);this.latest=fingerprint;this.baseline??=fingerprint;
    const changed=this.state.available!==!!(fingerprint!==this.baseline);
    this.state={available:fingerprint!==this.baseline,checkedAt:Date.now()};
    if(changed)this.notify(this.snapshot());
    return this.snapshot();
   }catch{return this.snapshot();}
  })();
  try{return await this.inflight;}finally{this.inflight=undefined;}
 }
}
