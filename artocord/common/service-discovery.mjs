/* SPDX-License-Identifier: GPL-3.0-or-later */
import {openEnvelope,APP_ID,DAY}from './protocol.mjs';
export function verifyServiceDiscovery(envelope,publicKey,now=Date.now()){
 const value=openEnvelope(envelope,publicKey),url=new URL(value.origin);
 if(value.app!==APP_ID||value.v!==1||value.purpose!=='service-discovery'||!Number.isSafeInteger(value.issuedAt)||!Number.isSafeInteger(value.validUntil)||value.issuedAt>now+30000||value.validUntil<=now||value.validUntil-value.issuedAt>180*DAY||url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)||url.hostname.endsWith('.local'))throw Error('Invalid service discovery');
 return {origin:url.origin,validUntil:value.validUntil};
}
export async function discoverService({fetch=globalThis.fetch,publicKey,cached,bundled,now=Date.now()}){
 const url='https://raw.githubusercontent.com/Mc5mr/EquicordPrivatee/main/artocord-service.json';
 try{const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3500)});if(!response.ok)throw Error();const raw=await response.text();if(raw.length>10000)throw Error();const envelope=JSON.parse(raw),value=verifyServiceDiscovery(envelope,publicKey,now);return {...value,envelope};}catch{
  for(const envelope of [cached,bundled]){try{return {...verifyServiceDiscovery(envelope,publicKey,now),envelope};}catch{}}return undefined;
 }
}
