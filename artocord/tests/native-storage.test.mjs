/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import {proofStorage}from '../native/secure-storage.mjs';
test('both clients use user-scoped proof encryption without passing secrets on command lines',()=>{
 const secret='private proof fixture';let calls=0;
 const storage=proofStorage(undefined,{platform:'win32',execute:(exe,args,options)=>{calls++;assert.equal(options.windowsHide,true);assert.ok(!args.join(' ').includes(secret));assert.ok(args.join(' ').includes('CurrentUser'));return options.input;}});
 const sealed=storage.encryptString(secret);assert.ok(sealed.subarray(0,9).toString()==='ACDPAPI1:');assert.equal(storage.decryptString(sealed),secret);assert.equal(calls,2);
 const legacy=proofStorage({isEncryptionAvailable:()=>true,decryptString:()=>secret},{platform:'win32'});assert.equal(legacy.decryptString(Buffer.from('old format')),secret);
});
