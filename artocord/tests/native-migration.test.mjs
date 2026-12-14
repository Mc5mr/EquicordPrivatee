/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {restoreNativeSettings}from '../native/migration.mjs';
test('native migration restores old plugin preferences even when minified catalog names are unresolved',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-native-settings-')),source=path.join(root,'Equicord/settings'),target=path.join(root,'artocord-desktop');
 try{fs.mkdirSync(source,{recursive:true});fs.writeFileSync(path.join(source,'settings.json'),JSON.stringify({plugins:{UserAreaTweaks:{enabled:true,showButtons:true},OriginalUnresolvedPlugin:{enabled:true,preset:'old',token:'discard'},StereoInstaller:{enabled:true},Mc5mrVoiceCards:{enabled:true}},autoUpdate:true}));fs.writeFileSync(path.join(source,'quickCss.css'),':root { --old: 1; }');
  restoreNativeSettings({appData:root,target,channel:'stable',pluginNames:['UserAreaTweaks','StereoInstaller']});const file=path.join(target,'settings/settings.json'),saved=JSON.parse(fs.readFileSync(file));
  assert.equal(saved.plugins.OriginalUnresolvedPlugin.preset,'old');assert.equal(saved.plugins.StereoInstaller.enabled,true);assert.equal(saved.plugins.UserAreaTweaks.showButtons,true);assert.equal(saved.plugins.Mc5mrVoiceCards,undefined);assert.equal(saved.plugins.OriginalUnresolvedPlugin.token,undefined);assert.equal(saved.autoUpdate,false);assert.equal(fs.readFileSync(path.join(target,'settings/quickCss.css'),'utf8'),':root { --old: 1; }');
  const before=fs.readFileSync(file,'utf8');restoreNativeSettings({appData:root,target,channel:'stable',pluginNames:[]});assert.equal(fs.readFileSync(file,'utf8'),before);
  const second=path.join(root,'artocord-second-desktop');restoreNativeSettings({appData:root,target:second,channel:'second',pluginNames:['UserAreaTweaks']});assert.equal(JSON.parse(fs.readFileSync(path.join(second,'settings/settings.json'))).plugins.OriginalUnresolvedPlugin.preset,'old');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
