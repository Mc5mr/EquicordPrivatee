/* SPDX-License-Identifier: GPL-3.0-or-later */
import {PrivateUpdateSource}from '../server/private-updates.mjs';
export default{async fetch(_request,env){
 let oldReceiverRejected=false;try{const holder={fetch:globalThis.fetch};await holder.fetch('https://api.github.com/repos/Mc5mr/EquicordPrivate');}catch(error){oldReceiverRejected=/Illegal invocation/.test(error.message);}
 let encrypted;const row={id:'00000000-0000-4000-8000-000000000001',revoked:0};
 const store={db:{exec(){},prepare(sql){return{get:()=>sql.includes('FROM licenses')?row:encrypted?{value:encrypted}:undefined,run:value=>{encrypted=value;}};}},seal:value=>'fixture-sealed:'+value,unseal:value=>value.slice('fixture-sealed:'.length)};
 const source=new PrivateUpdateSource(store,JSON.parse(env.TEST_CONFIG));
 try{
  const connected=await source.connect(env.TEST_TOKEN);const stable=await source.manifest('', 'stable'),second=await source.manifest('', 'second');
  const link=await source.share(row.id,'https://fixture.invalid'),ticket=link.url.split('/').pop(),download=await source.sharedDownload(ticket),text=await download.text();
  return Response.json({oldReceiverRejected,connected:connected.connected,channels:[stable.payload?JSON.parse(Buffer.from(stable.payload,'base64url')).channel:undefined,second.payload?JSON.parse(Buffer.from(second.payload,'base64url')).channel:undefined],download:text,encrypted:encrypted!==env.TEST_TOKEN});
 }catch(error){return Response.json({oldReceiverRejected,code:error.code??'runtime_error',message:error.message},{status:500});}
}};
