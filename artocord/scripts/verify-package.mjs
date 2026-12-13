/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {createHash}from 'node:crypto';import {createRequire}from 'node:module';import {pathToFileURL}from 'node:url';import assert from 'node:assert/strict';
const desktop=path.resolve(process.argv[2]??'desktop'),require=createRequire(path.join(desktop,'package.json')),out=path.join(desktop,'dist'),unpacked=path.join(out,'win-unpacked');
const asar=await import(pathToFileURL(require.resolve('@electron/asar')).href),resources=path.join(unpacked,'resources'),app=path.join(resources,'app.asar');
const names=asar.listPackage(app);assert.ok(names.some(n=>n.replaceAll('\\','/').endsWith('/static/artocord/trust.json')),'Public trust missing');
assert.ok(!names.some(n=>/(?:private|node_modules)[/\\]|update-signing-key|server\.json|OWNER-README|VoiceCards|SpatialAudio/i.test(n)),'Unexpected private files or removed features in application');
const pkg=JSON.parse(asar.extractFile(app,'package.json'));assert.equal(pkg.name,'artocord');assert.equal(pkg.version,'160.0.0');
const trust=JSON.parse(asar.extractFile(app,path.join('static','artocord','trust.json')));assert.ok(trust.licensePublicKey.includes('PUBLIC KEY'));assert.ok(trust.updatePublicKey.includes('PUBLIC KEY'));assert.ok(!JSON.stringify(trust).includes('PRIVATE'));
const main=asar.extractFile(app,path.join('dist','js','main.js')).toString();assert.ok(main.includes('artocord:activate'));assert.ok(main.includes('artocord:install-update'));assert.ok(!main.includes('BEGIN PRIVATE KEY'));
const core=path.join(resources,'artocord-equicord.asar');assert.ok(fs.statSync(core).size>100000);assert.ok(asar.listPackage(core).some(n=>n.endsWith('main.js')),'Core not packaged');
const installer=path.join(out,'artocord-Setup-160.0.0.exe'),stat=fs.statSync(installer);assert.ok(stat.size>10*1024*1024&&stat.size<512*1024*1024);const file=fs.openSync(installer,'r'),pe=Buffer.alloc(2);fs.readSync(file,pe,0,2,0);fs.closeSync(file);assert.equal(pe.toString(),'MZ');
const h=createHash('sha256');for await(const chunk of fs.createReadStream(installer))h.update(chunk);const report={version:160,installer:path.basename(installer),bytes:stat.size,sha256:h.digest('hex'),packageInspection:'passed',activationAndIpcSmoke:'run separately before packaging',windowsCertificate:'No commercial Authenticode certificate supplied'};
fs.writeFileSync(path.join(out,'artocord160-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
