/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {spawnSync}from 'node:child_process';
import {createConfig}from '../server/setup.mjs';import {updateKeyFromZip,signReviewedInstaller}from '../server/sign-release.mjs';import {APP_ID,sha256,verifyUpdate}from '../common/protocol.mjs';
test('Offline signing reads the original ZIP in memory and refuses unreviewed installers',{skip:process.platform!=='win32'},async()=>{
 fs.mkdirSync('.tmp',{recursive:true});const root=fs.mkdtempSync(path.resolve('.tmp/owner-signing-')),{config}=createConfig();const folder=path.join(root,'keys'),zip=path.join(root,'owner.zip');fs.mkdirSync(folder);fs.writeFileSync(path.join(folder,'update-signing-key.pem'),config.updatePrivateKey,{mode:0o600});
 try{
  const command=spawnSync('powershell.exe',['-NoProfile','-Command',"Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory($env:ARTOCORD_FIXTURE_KEY_DIR,$env:ARTOCORD_FIXTURE_ZIP)"],{env:{...process.env,ARTOCORD_FIXTURE_KEY_DIR:folder,ARTOCORD_FIXTURE_ZIP:zip},windowsHide:true,encoding:'utf8'});assert.equal(command.status,0,command.stderr);
  const key=updateKeyFromZip(fs.readFileSync(zip),config.updatePublicKey);assert.equal(key,config.updatePrivateKey);assert.throws(()=>updateKeyFromZip(fs.readFileSync(zip),createConfig().config.updatePublicKey));
  const bytes=Buffer.alloc(2048,3),file=path.join(root,'artocord-Setup-161.0.0.exe');fs.writeFileSync(file,bytes);
  const candidate={app:APP_ID,v:1,version:'161.0.0',notes:'Reviewed',asset:{url:'https://github.com/Mc5mr/EquicordPrivate/releases/download/artocord-v161/artocord-Setup-161.0.0.exe',size:bytes.length,sha256:sha256(bytes)},review:{packageInspection:'passed',embeddedArchiveIntegrity:'passed'}};
  const signed=await signReviewedInstaller(file,candidate,key,config.updatePublicKey);assert.equal(verifyUpdate(signed,config.updatePublicKey,'160.0.0').version,candidate.version);assert.ok(!JSON.stringify(signed).includes(config.updatePrivateKey));
  fs.writeFileSync(file,Buffer.alloc(2048,4));await assert.rejects(()=>signReviewedInstaller(file,candidate,key,config.updatePublicKey),/reviewed/);assert.throws(()=>updateKeyFromZip(Buffer.from('not a zip'),config.updatePublicKey));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
