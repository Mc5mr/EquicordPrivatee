import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {rebuildEngine,windowShown,visibleMarker,watchStart} from '../native/launch-recovery.mjs';
import {prepareProfile} from '../native/session-lifecycle.mjs';

test('the launcher waits for this window, tolerates vendor restarts, reports silent exit and timeout', async()=>{
 let time=0;
 const wait=(limit,exit)=>watchStart({opened:()=>time>=limit,exited:()=>exit,now:()=>time,delay:ms=>time+=ms,grace:3000,timeout:6000});
 assert.equal(await wait(1200,0),'opened');
 time=0;assert.equal(await wait(Infinity,2),'exit 2');
 time=0;assert.equal(await wait(Infinity,null),'timeout');
});
for(const channel of ['stable','second'])test('repair on a moved volume keeps the original slot, profile, activation and rollback '+channel,async t=>{
 const base=fs.mkdtempSync(join(tmpdir(),'restart-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const volume=join(base,'moved');fs.mkdirSync(volume);
 const link=join(base,'artocord-native');fs.symlinkSync(volume,link,process.platform==='win32'?'junction':'dir');
 const root=join(link,channel,'Discord'),profile=join(base,'profile'),license=join(base,'license');
 prepareProfile({profile,runtime:root},channel);
 const id=randomUUID();windowShown(root,id);
 assert(visibleMarker(root,id));assert(!visibleMarker(root,randomUUID()));
 fs.writeFileSync(join(profile,'sample'),'sample');fs.writeFileSync(license,'license');fs.writeFileSync(join(root,'original'),'original');
 const version='1.0.9275',ctx={root,channel,pin:{version}};
 const install=async({root})=>{
   const directory=join(root,'app-'+version);fs.mkdirSync(join(directory,'resources'),{recursive:true});
   fs.writeFileSync(join(directory,'Discord.exe'),'fake');fs.writeFileSync(join(directory,'resources','app.asar'),'fake');
   return {directory,version};
 };
 await assert.rejects(rebuildEngine(ctx,()=>false,async()=>{throw Error('no network');}),/no network/);
 let calls=0;await assert.rejects(rebuildEngine(ctx,()=>++calls>1,install));
 assert.equal(fs.readFileSync(join(root,'original'),'utf8'),'original');
 assert.equal(fs.readdirSync(join(link,channel)).length,1);
 const before=fs.readFileSync(join(root,'kyvecord-profile-slot.json'));
 const fresh=await rebuildEngine(ctx,()=>false,install);assert.equal(fresh.directory,join(root,'app-'+version));
 prepareProfile({profile,runtime:root},channel);
 assert.deepEqual(before,fs.readFileSync(join(root,'kyvecord-profile-slot.json')));
 assert.equal(fs.readFileSync(join(profile,'sample'),'utf8'),'sample');assert.equal(fs.readFileSync(license,'utf8'),'license');
 const backup=fs.readdirSync(join(link,channel)).find(f=>f.startsWith('Discord.backup-'));
 assert.equal(fs.readFileSync(join(link,channel,backup,'original'),'utf8'),'original');
});
