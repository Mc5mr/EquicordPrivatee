/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {tmpdir} from 'node:os';
import fs from 'node:fs';
import {join} from 'node:path';
import {startupUpdate,activeHost,markHost} from '../native/startup-update.mjs';
import {prepareSettings} from '../native/boot-settings.mjs';
import {channelInfo} from '../native/channels.mjs';
import {installerOptions} from '../native/installer-template.mjs';
import {firstVoice,voicePreference} from '../native/first-voice.mjs';

function fixture(t) {
 const cache=fs.mkdtempSync(join(tmpdir(),'kyve-'));
 t.after(()=>fs.rmSync(cache,{recursive:true,force:true}));
 const calls=[];
 return {cache,calls,render:p=>calls.push(p.step),running:()=>activeHost(cache),licensed:()=>true,
 manager:{check:async({timeout})=>{calls.push(timeout);return {state:'available',latestVersion:'168.0.0',currentVersion:'167.0.0'};},
 downloadUpdate:async()=>({state:'ready'}),install:async()=>{calls.push('handoff');return {state:'installing'};}}};
}
test('startup update checks once, waits for verification and prevents a restart loop',async t=>{
 const f=fixture(t);assert.equal(await startupUpdate(f),true);
 assert.deepEqual(f.calls,[4500,'update','install','handoff']);
 assert.equal(await startupUpdate(f),false);assert.equal(f.calls.filter(x=>x==='handoff').length,1);
});
test('no upgrade on another click, on an offline launch or after loss of license',async t=>{
 const f=fixture(t),app=new EventEmitter();markHost(app,f.cache);
 assert.equal(await startupUpdate(f),false);assert.equal(f.calls.length,0);app.emit('will-quit');
 assert.equal(activeHost(f.cache),false);
 assert.equal(await startupUpdate({...f,licensed:()=>false}),false);
 assert.equal(await startupUpdate({...f,manager:{check:async()=>{throw Error('offline');}}}),false);
 let valid=true;f.licensed=()=>valid;f.manager.downloadUpdate=async()=>{valid=false;return {state:'ready'};};
 assert.equal(await startupUpdate(f),false);assert.ok(!f.calls.includes('handoff'));
});
test('same display name, different Windows app IDs, shortcuts, and install folders',()=>{
 const a=channelInfo('stable'),b=channelInfo('second');
 assert.equal(a.name,b.name);assert.equal(a.name,'kyvecord');assert.notEqual(a.appId,b.appId);
 const primary=installerOptions(a.id,'167.0.0'),other=installerOptions(b.id,'167.0.0');
 assert.notEqual(primary.slot,other.slot);assert.notEqual(primary.shortcutName,other.shortcutName);
 assert.match(primary.script,/KyvecordDesktop\\Main/);assert.match(other.script,/KyvecordDesktop\\Second/);
});
test('invalid settings are backed up without changing the activation and valid settings survive',t=>{
 const {cache}=fixture(t),file=join(cache,'settings.json');
 const proof=join(cache,'activation.json');fs.writeFileSync(proof,'test');
 fs.writeFileSync(file,'{"plugins":');assert.equal(prepareSettings(file),true);
 const backup=fs.readdirSync(cache).find(x=>x.endsWith('.bak'));assert.equal(fs.readFileSync(join(cache,backup),'utf8'),'{"plugins":');
 fs.writeFileSync(file,'{"plugins":{"test":true}}');assert.equal(prepareSettings(file),false);
 assert.equal(JSON.parse(fs.readFileSync(file)).plugins.test,true);assert.equal(fs.readFileSync(proof,'utf8'),'test');
});
test('local voice preference is separate from installation, no unsolicited prompt or unpack',async t=>{
 const {cache}=fixture(t),input={profile:cache,root:cache,host:join(cache,'app-1.0.9274'),source:()=>{throw Error('not ready');}};
 await firstVoice(input);assert.equal(voicePreference(cache),undefined);
 await firstVoice({...input,explicit:true});assert.equal(voicePreference(cache),'purify');
});
