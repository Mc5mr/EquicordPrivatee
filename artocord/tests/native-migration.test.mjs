/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {restoreNativeSettings,isolatePluginDefaults} from '../native/migration.mjs';
import {prepareSettings} from '../native/boot-settings.mjs';
import {channelPaths} from '../native/channels.mjs';

test('new profiles inherit no plugin settings from local clients or sibling slots',t=>{
 const root=fs.mkdtempSync(join(os.tmpdir(),'kyve-isolation-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const client of ['Equicord','Vencord','artocord','Vesktop','Equibop']){
  const src=join(root,client,'settings');fs.mkdirSync(src,{recursive:true});
  fs.writeFileSync(join(src,'settings.json'),JSON.stringify({plugins:{Example:{enabled:true}},cloud:{settingsSync:true}}));
  fs.writeFileSync(join(src,'quickCss.css'),'body{}');
 }
 for(const channel of ['stable','second']){
  const target=channelPaths({channel,appData:root,localAppData:root}).profile;
  const file=join(target,'settings','settings.json');
  const init=()=>{restoreNativeSettings({target,channel,appData:root});prepareSettings(file);return JSON.parse(fs.readFileSync(file,'utf8'));};
  const prefs=init();assert.equal(prefs.plugins.Example,undefined);assert.equal(prefs.cloud,undefined);
  assert.ok(!fs.existsSync(join(target,'settings','quickCss.css')));
  prefs.plugins.Example={enabled:true,local:channel};fs.writeFileSync(file,JSON.stringify(prefs));
  assert.deepEqual(init(),prefs);
 }
});

test('optional defaults off, required plugins and explicit choices retained',()=>{
 const registry={Core:{required:true,enabledByDefault:true},Optional:{enabledByDefault:true},Custom:{},Lazy:{enabledByDefault:true}};
 const live={Core:{enabled:true},Optional:{enabled:true},Custom:{enabled:false,option:9}};
 isolatePluginDefaults(registry,{Custom:{enabled:true}},live);
 assert.deepEqual(live,{Core:{enabled:true},Optional:{enabled:false},Custom:{enabled:true,option:9}});
 assert.equal(registry.Lazy.enabledByDefault,false);
 assert.equal(registry.Core.enabledByDefault,true);
});
