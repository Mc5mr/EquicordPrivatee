import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const folder='private-pilot/voice146',text=fs.readFileSync(folder+'/wasm.ts','utf8');
const match=text.match(/export const audioWasmBase64 = ("[A-Za-z0-9+/=]+");/);assert.ok(match,'Verified compiled DSP module is missing');
const bytes=Buffer.from(JSON.parse(match[1]),'base64');assert.equal(bytes.length,85344);assert.equal(createHash('sha256').update(bytes).digest('hex'),'d46a4128d34bb5a9488a026936cc0290b5a38068fedbb5499871fcb38e7114d2');
const report=JSON.parse(fs.readFileSync(folder+'/DSP-REPORT.json','utf8'));assert.equal(report.sourceCommit,'ba67b419905a15b87f532c35fab1707ad4d0124c');assert.equal(report.externalExecutableIncluded,false);assert.equal(report.wasmSHA256,createHash('sha256').update(bytes).digest('hex'));
fs.writeFileSync(folder+'/dsp.wasm',bytes);await import('./prepare-wasm.mjs');
console.log('PASS VoiceCards: exact previously source-built DSP fingerprint verified before client integration');
