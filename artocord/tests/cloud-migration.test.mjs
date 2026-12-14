/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';
import {waitForHostedSetup,migrateHostedSnapshot}from '../server/cloud-migration.mjs';
const snapshot={v:1,licenses:[{id:'fixture'}]},delay=async()=>{};
test('setup waits for the new migration token even when the old deployment is healthy',async()=>{
 let calls=0;
 await waitForHostedSetup('https://example.workers.dev','new-token','expected',{attempts:4,delay,fetch:async(url,options)=>{
  assert.ok(url.endsWith('/_setup/ready'));assert.equal(options.headers.Authorization,'Bearer new-token');
  return ++calls<3?Response.json({error:'access_denied'},{status:403}):Response.json({ok:true,licenseKeyFingerprint:'expected'});
 }});
 assert.equal(calls,3);
});
test('setup rejects a different owner fingerprint',async()=>{
 await assert.rejects(()=>waitForHostedSetup('https://example.workers.dev','token','expected',{attempts:1,delay,fetch:async()=>Response.json({ok:true,licenseKeyFingerprint:'wrong'})}),/fingerprint/);
});
test('import retries a stale credential response and requires the exact imported count',async()=>{
 let calls=0;
 const value=await migrateHostedSnapshot('https://example.workers.dev','token',snapshot,{delay,fetch:async()=>++calls===1?Response.json({error:'access_denied'},{status:403}):Response.json({ok:true,licenses:1})});
 assert.equal(calls,2);assert.equal(value.preserved,false);
 await assert.rejects(()=>migrateHostedSnapshot('https://example.workers.dev','token',snapshot,{delay,fetch:async()=>Response.json({ok:true,licenses:0})}),/unexpected confirmation/);
});
test('import reports safe validation failures without codes or secrets',async()=>{
 let calls=0;
 await assert.rejects(()=>migrateHostedSnapshot('https://example.workers.dev','private-token',snapshot,{delay,fetch:async()=>{calls++;return Response.json({error:'encryption_key_mismatch',secret:'private-token'},{status:400});}}),error=>error.message.includes('HTTP 400 (encryption_key_mismatch)')&&!error.message.includes('private-token'));
 assert.equal(calls,1);
 await assert.rejects(()=>migrateHostedSnapshot('https://example.workers.dev','private-token',snapshot,{delay,fetch:async()=>new Response('private-token',{status:400})}),/HTTP 400 \(unexpected_response\)/);
});
test('import only accepts the explicit already-initialized response',async()=>{
 assert.deepEqual(await migrateHostedSnapshot('https://example.workers.dev','token',snapshot,{delay,fetch:async()=>Response.json({error:'already_initialized'},{status:409})}),{preserved:true});
 await assert.rejects(()=>migrateHostedSnapshot('https://example.workers.dev','token',snapshot,{delay,fetch:async()=>Response.json({error:'different_conflict'},{status:409})}),/HTTP 409/);
});
