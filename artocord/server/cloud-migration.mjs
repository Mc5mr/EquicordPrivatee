/* SPDX-License-Identifier: GPL-3.0-or-later */
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const allowedErrors=new Set(['access_denied','setup_required','invalid_snapshot','snapshot_key_mismatch','invalid_record','encryption_key_mismatch','migration_storage_error','already_initialized','body_too_large']);
async function safeResult(response){
 let code;
 try{const text=await response.text();if(text.length<2000){const value=JSON.parse(text);if(allowedErrors.has(value.error))code=value.error;}}catch{}
 return code??'unexpected_response';
}
export async function waitForHostedSetup(origin,token,fingerprint,{fetch=globalThis.fetch,attempts=60,delay=pause,onRetry=()=>{}}={}){
 for(let i=0;i<attempts;i++){
  try{
   const response=await fetch(origin+'/_setup/ready',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(5000)});
   if(response.ok){const value=await response.json();if(value.ok&&value.licenseKeyFingerprint===fingerprint)return;throw Error('Hosted setup fingerprint did not match');}
   onRetry({attempt:i+1,status:response.status});
  }catch(error){if(error.message==='Hosted setup fingerprint did not match')throw error;onRetry({attempt:i+1,status:'network'});}
  if(i+1<attempts)await delay(2000);
 }
 throw Error('The new setup credentials are not ready yet. Original local files were preserved; retry Deploy-Cloud.cmd shortly.');
}
export async function migrateHostedSnapshot(origin,token,snapshot,{fetch=globalThis.fetch,attempts=15,delay=pause,onRetry=()=>{}}={}){
 for(let i=0;i<attempts;i++){
  let response;
  try{response=await fetch(origin+'/_setup/import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(snapshot),redirect:'error',signal:AbortSignal.timeout(30000)});}
  catch{if(i+1<attempts){onRetry({attempt:i+1,status:'network'});await delay(2000);continue;}throw Error('Subscription import could not reach the hosted server. Original local files were preserved.');}
  if(response.ok){const result=await response.json();if(result.ok&&result.licenses===snapshot.licenses.length)return {preserved:false};throw Error('Subscription import returned an unexpected confirmation. Original local files were preserved.');}
  const reason=await safeResult(response);
  if(response.status===409&&reason==='already_initialized')return {preserved:true};
  if((response.status===403||response.status===429||response.status>=500)&&i+1<attempts){onRetry({attempt:i+1,status:response.status});await delay(2000);continue;}
  throw Error('Subscription import failed: HTTP '+response.status+' ('+reason+'). Original local files were preserved.');
 }
}
