/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {filterLegacySettings,migrateLegacySettings}from '../common/migration.mjs';
test('Migration imports compatible preferences and removes credentials, removed features and unknown code',()=>{const s=filterLegacySettings(JSON.parse('{"useQuickCss":true,"themeLinks":["https://example.test/theme.css","file:///bad"],"plugins":{"Safe":{"enabled":true,"token":"secret","nested":{"apiKey":"private","color":"blue"},"__proto__":{"polluted":true}},"MassDM":{"enabled":true},"VoiceCards":{"enabled":true},"Unknown":{"enabled":true}}}'),['Safe','MassDM','VoiceCards']);assert.equal(s.useQuickCss,true);assert.equal(s.autoUpdate,false);assert.deepEqual(s.themeLinks,['https://example.test/theme.css']);assert.deepEqual(Object.keys(s.plugins),['Safe']);assert.equal(s.plugins.Safe.token,undefined);assert.equal(s.plugins.Safe.nested.apiKey,undefined);assert.equal(s.plugins.Safe.nested.color,'blue');assert.equal({}.polluted,undefined);});
test('Migration never copies authentication/session data or overwrites an existing artocord profile',()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-migrate-'));try{const from=path.join(root,'Equicord');fs.mkdirSync(path.join(from,'settings'),{recursive:true});fs.writeFileSync(path.join(from,'settings/settings.json'),JSON.stringify({plugins:{Safe:{enabled:true}}}));fs.writeFileSync(path.join(from,'settings/quickCss.css'),'body{}');fs.writeFileSync(path.join(from,'token'),'private');const target=path.join(root,'artocord');const first=migrateLegacySettings({appData:root,target,pluginNames:['Safe']});assert.equal(first.source,'Equicord');assert.equal(first.plugins,1);assert.equal(fs.existsSync(path.join(target,'token')),false);const original=fs.readFileSync(path.join(target,'settings/settings.json'),'utf8');fs.writeFileSync(path.join(from,'settings/settings.json'),'{}');assert.equal(migrateLegacySettings({appData:root,target,pluginNames:['Safe']}).skipped,true);assert.equal(fs.readFileSync(path.join(target,'settings/settings.json'),'utf8'),original);}finally{fs.rmSync(root,{recursive:true,force:true});}});


test('Restored plugin preferences merge into an existing profile without changing choices or activation',()=>{
 fs.mkdirSync('.tmp',{recursive:true});const root=fs.mkdtempSync(path.resolve('.tmp/restore-'));
 try{
  const old=path.join(root,'Equicord/settings'),target=path.join(root,'artocord'),to=path.join(target,'settings');fs.mkdirSync(old,{recursive:true});fs.mkdirSync(to,{recursive:true});
  fs.writeFileSync(path.join(old,'settings.json'),JSON.stringify({useQuickCss:false,uiElements:{chatBarButtons:{oldButton:false}},enabledThemes:[],plugins:{Existing:{enabled:true,color:'old'},Restored:{enabled:true,token:'private',color:'purple'},Unknown:{enabled:true},VoiceCards:{enabled:true}}}));
  fs.writeFileSync(path.join(to,'settings.json'),JSON.stringify({useQuickCss:true,uiElements:{chatBarButtons:{}},plugins:{Existing:{enabled:false,color:'chosen'}}}));
  fs.writeFileSync(path.join(target,'activation.json'),'saved-device-proof');
  const result=migrateLegacySettings({appData:root,target,pluginNames:['Existing','Restored','VoiceCards']});
  assert.equal(result.plugins,1);
  const state=JSON.parse(fs.readFileSync(path.join(to,'settings.json'),'utf8'));
  assert.deepEqual(state.plugins.Existing,{enabled:false,color:'chosen'});assert.deepEqual(state.plugins.Restored,{enabled:true,color:'purple'});assert.equal(state.useQuickCss,true);assert.equal(state.uiElements.chatBarButtons.oldButton,false);assert.equal(state.plugins.Unknown,undefined);assert.equal(state.plugins.VoiceCards,undefined);
  assert.equal(fs.readFileSync(path.join(target,'activation.json'),'utf8'),'saved-device-proof');
  assert.equal(migrateLegacySettings({appData:root,target,pluginNames:['Existing','Restored']}).skipped,true);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
