/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setVoicePreference,voicePreference,selectEdition} from '../native/first-voice.mjs';

function fixture(t){const root=fs.mkdtempSync(join(tmpdir(),'kyve-voice-choice-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}

test('legacy preferences keep the original choice after reinstall',t=>{
 const root=fixture(t);
 for(const choice of ['stock','purify']){
  const profile=join(root,choice);fs.mkdirSync(profile);
  const file=join(profile,'kyvecord-voice-choice.json');fs.writeFileSync(file,JSON.stringify({choice,revision:1}));
  selectEdition(profile,'purify');assert.equal(voicePreference(profile),choice);
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{choice,revision:2});
  selectEdition(profile,'remembered');selectEdition(profile,'purify');assert.equal(voicePreference(profile),choice);
 }
});

test('voice choices remain in separate profiles when the versioned runtime is replaced',t=>{
 const root=fixture(t),main=join(root,'profiles','main'),second=join(root,'profiles','second');
 setVoicePreference(main,'purify');setVoicePreference(second,'stock');
 const runtime=join(root,'runtime');fs.mkdirSync(join(runtime,'old-version'),{recursive:true});fs.rmSync(runtime,{recursive:true});fs.mkdirSync(join(runtime,'new-version'),{recursive:true});
 for(const profile of [main,second]){selectEdition(profile,'remembered');selectEdition(profile,'purify');}
 assert.equal(voicePreference(main),'purify');assert.equal(voicePreference(second),'stock');
 setVoicePreference(main,'stock');assert.equal(voicePreference(main),'stock');assert.equal(voicePreference(second),'stock');
 assert.deepEqual(fs.readdirSync(main),['kyvecord-voice-choice.json']);
});

test('corrupt preferences are detected and never silently replaced by an installer selection',t=>{
 const profile=fixture(t),file=join(profile,'kyvecord-voice-choice.json');fs.writeFileSync(file,'broken');
 assert.throws(()=>selectEdition(profile,'purify'));assert.equal(voicePreference(profile),undefined);assert.equal(fs.readFileSync(file,'utf8'),'broken');
});

test('failed preference writes propagate an error and leave no temporary files',t=>{
 const profile=fixture(t),file=join(profile,'kyvecord-voice-choice.json');fs.mkdirSync(file);
 assert.throws(()=>setVoicePreference(profile,'stock'));assert.deepEqual(fs.readdirSync(profile),['kyvecord-voice-choice.json']);
});
