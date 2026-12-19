// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {accountPlugins} from '../native/account-plugins.mjs';
const a='123456789012345678',b='222222222222222222';
function fixture(t){
 const root=fs.mkdtempSync(join(tmpdir(),'kyve-account-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 return root;
}
test('opt-in snapshots existing choices, rejects stale writes and restores each slot',t=>{
 const root=fixture(t),folder=join(root,'Main'),m=accountPlugins(folder),s=accountPlugins(join(root,'Second'));
 const previous=m.snapshot();
 assert.equal(m.switchTo(a),false);
 assert.equal(m.enable(a,{X:{enabled:true}}),true);
 assert.throws(()=>m.save(previous.generation,{}));
 const first=m.snapshot();
 assert.equal(m.switchTo(b),true);
 assert.deepEqual(m.snapshot().plugins,{});
 assert.equal(m.switchTo(undefined),false);
 assert.throws(()=>m.save(first.generation,{}));
 m.save(m.snapshot().generation,{X:{enabled:false}});
 assert.equal(s.enabled(),false);
 const next=accountPlugins(folder);
 assert.equal(next.snapshot().plugins.X.enabled,false);
 next.switchTo(a);
 assert.deepEqual(next.snapshot().plugins,first.plugins);
 next.disable();
 assert.equal(next.snapshot().plugins,null);
 next.enable(a,{});
 assert.deepEqual(next.snapshot().plugins,first.plugins);
});
test('invalid IDs and damaged profile files cannot replace preferences',t=>{
 const root=fixture(t),m=accountPlugins(root);
 assert.throws(()=>m.enable('../other',{}));
 m.enable(a,{});
 assert.equal(m.switchTo('../out'),false);
 assert.throws(()=>m.save(m.snapshot().generation,[]));
 const bad=join(root,'settings','account-plugins',b+'.json');
 fs.writeFileSync(bad,'bad');
 assert.throws(()=>m.switchTo(b));
 assert.equal(fs.readFileSync(bad,'utf8'),'bad');
 assert.deepEqual(m.snapshot().plugins,{});
});
test('preload routes plugin writes to account only and preserves shared plugin file',async t=>{
 const m=accountPlugins(fixture(t));m.enable(a,{Private:{enabled:true}});
 let shared={plugins:{Shared:{}},theme:'a'},client;
 const bridge={exposeInMainWorld(name,api){if(name==='VencordNative')client=api;}};
 const electron={contextBridge:bridge,ipcRenderer:{sendSync:()=>m.snapshot(),invoke:async(_,token,value)=>m.save(token,value)}};
 vm.runInNewContext(fs.readFileSync(new URL('../native/renderer-bridge.cjs',import.meta.url),'utf8'),{require:()=>electron});
 bridge.exposeInMainWorld('VencordNative',{settings:{get:()=>shared,set:value=>{shared=value;}}});
 const data=client.settings.get();assert.equal(data.plugins.Private.enabled,true);
 data.plugins.Private.enabled=false;data.theme='b';await client.settings.set(data,'theme');
 assert.equal(m.snapshot().plugins.Private.enabled,false);
 assert.equal(shared.theme,'b');assert.deepEqual(shared.plugins,{Shared:{}});
 m.switchTo(b);
 await assert.rejects(client.settings.set(data,'plugins.Private.enabled'));
 assert.deepEqual(m.snapshot().plugins,{});
});
