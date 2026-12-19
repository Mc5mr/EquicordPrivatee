/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {desktopPreferences}from '../native/desktop-preferences.mjs';import {restoreSettingsLayout}from '../native/settings-layout.mjs';
test('desktop preferences restore old wrapper choices without carrying credentials or sharing future changes between apps',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'artocord-prefs-'));try{
  fs.mkdirSync(path.join(root,'artocord'));fs.writeFileSync(path.join(root,'artocord/settings.json'),JSON.stringify({hardwareAcceleration:false,tray:false,transparencyOption:'mica',token:'private',arRPC:true}));
  const main=desktopPreferences({profile:path.join(root,'artocord-desktop'),appData:root,channel:'stable'});assert.equal(main.read().hardwareAcceleration,false);assert.equal(main.read().tray,false);assert.equal(main.read().transparencyOption,'mica');assert.ok(!JSON.stringify(main.read()).includes('private'));assert.ok(!Object.hasOwn(main.read(),'arRPC'));
  const second=desktopPreferences({profile:path.join(root,'artocord-second-desktop'),appData:root,channel:'second'});assert.equal(second.read().hardwareAcceleration,false);second.set({hardwareAcceleration:true});assert.equal(main.read().hardwareAcceleration,false);assert.equal(second.read().hardwareAcceleration,true);
  assert.throws(()=>main.set({token:'new'}));assert.throws(()=>main.set({hardwareAcceleration:'true'}));assert.throws(()=>main.set({transparencyOption:'arbitrary'}));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('restoring Updater in place keeps every old category and places artocord Settings directly below it',()=>{
 const keys=['equicord_main','equicord_plugins','equicord_themes','equicord_updater','equicord_changelog','equicord_cloud','equicord_backup_restore','equicord_patch_helper','StereoInstaller'];const original=keys.map(key=>({key}));const output=restoreSettingsLayout(original,{key:'artocord_updater'},{key:'artocord_settings'}).map(x=>x.key);
 assert.deepEqual(output,['equicord_main','equicord_plugins','equicord_themes','artocord_updater','artocord_settings',...keys.slice(4)]);assert.deepEqual(original.map(x=>x.key),keys);
 const noStock=restoreSettingsLayout(original.filter(x=>x.key!=='equicord_updater'),{key:'artocord_updater'},{key:'artocord_settings'});assert.equal(noStock[3].key,'artocord_updater');assert.equal(noStock[4].key,'artocord_settings');
});


test('legacy disabled native history is restored to normal loading without changing other preferences',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-native-history-'));try{
  for(const [slot,channel]of [['main','stable'],['second','second']]){
   const profile=path.join(root,slot);fs.mkdirSync(profile);const file=path.join(profile,'artocord-settings.json');
   fs.writeFileSync(file,JSON.stringify({nativeHistory:false,hardwareAcceleration:false,tray:false}));
   const prefs=desktopPreferences({profile,appData:root,channel});assert.equal(prefs.read().nativeHistory,true);assert.equal(prefs.read().hardwareAcceleration,false);assert.equal(prefs.read().tray,false);
   assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).nativeHistory,true);
   assert.throws(()=>prefs.set({nativeHistory:false}));assert.equal(prefs.read().nativeHistory,true);
   assert.equal(prefs.set({tray:true}).nativeHistory,true);
  }
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
