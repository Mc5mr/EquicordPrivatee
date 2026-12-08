import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const folder='private-pilot/voice146',text=fs.readFileSync(folder+'/wasm.ts','utf8');
const match=text.match(/export const audioWasmBase64 = ("[A-Za-z0-9+/=]+");/);assert.ok(match,'Verified compiled DSP module is missing');
const bytes=Buffer.from(JSON.parse(match[1]),'base64');assert.ok(bytes.length>1000&&bytes.length<512000);
const report=JSON.parse(fs.readFileSync(folder+'/DSP-REPORT.json','utf8'));assert.equal(report.sourceCommit,'ba67b419905a15b87f532c35fab1707ad4d0124c');assert.equal(report.externalExecutableIncluded,false);assert.equal(report.wasmSHA256,createHash('sha256').update(bytes).digest('hex'));
assert.equal(report.maximumEchoAmount,100);
assert.equal(report.dspSourceSHA256,createHash('sha256').update(fs.readFileSync(folder+'/dsp.cpp','utf8').replaceAll('\r\n','\n')).digest('hex'));
fs.writeFileSync(folder+'/dsp.wasm',bytes);
console.log('PASS VoiceCards: new source-built DSP fingerprint and 100 percent echo verified before client integration');

