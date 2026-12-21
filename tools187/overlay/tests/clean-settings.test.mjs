/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {removeRetiredPlugins,isRetiredPlugin} from '../native/retired-plugins.mjs';

test('original PlatformSpoofer remains available, retired cards stay removed',()=>{
 const untouched={patches:[{find:'ui'}]};const registry={PlatformSpoofer:{patches:[{find:'identity'}]},Mc5mrVoiceCards:{},VoiceCards:{},ProdHallowStereo:untouched};
 assert.deepEqual(removeRetiredPlugins(registry),['Mc5mrVoiceCards','VoiceCards']);
 assert.deepEqual(registry,{PlatformSpoofer:{patches:[{find:'identity'}]},ProdHallowStereo:untouched});assert.equal(registry.ProdHallowStereo,untouched);assert.equal(isRetiredPlugin('PlatformSpoofer'),false);
 assert.deepEqual(removeRetiredPlugins(registry),[]);
});

test('consumer settings omit message switches and the memory diagnostics panel',async()=>{
 const source=fs.readFileSync(new URL('../native/desktop-settings.tsx',import.meta.url),'utf8');
 const js=stripTypeScriptTypes(source,{mode:'strip'});
 const {DesktopSettings,StereoInstaller}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const state={name:'KyveCord',values:{nativeHistory:true,rawMicrophone:false},autoStart:false,purifySelected:false};
 let page=0;const React={useRef:()=>({current:false}),createElement:(tag,props,...children)=>({tag,props,children}),useSyncExternalStore:()=> 'off',useState:(initial)=>[initial===null?state:initial===0?page:initial,()=>{}],useEffect:()=>{}};
 const ui=[0,1,2,3].map(i=>{page=i;return JSON.stringify(DesktopSettings({React,api:{},stereo:{subscribe:()=>{},snapshot:()=> 'off'},mic:{subscribe:()=>{},snapshot:()=>{}}}));}).join(' ');
 for(const hidden of ['تحميل الرسائل من Discord مباشرة','استهلاك الرام','قياس البلوقنات','MemoryPanel','PURIFY'])assert.ok(!ui.includes(hidden),hidden);
 for(const kept of ['ستيريو المايك','المايك','بدء التشغيل والأداء','واجهة النافذة','الإشعارات','التحديثات والتطبيق الثاني'])assert.ok(ui.includes(kept),kept);
 const installer=JSON.stringify(StereoInstaller({React,api:{}}));
 for(const item of ['Stereo Installer','إعادة الفحص'])assert.ok(installer.includes(item),item);
 assert.ok(!installer.includes('استعادة الصوت الأصلي'));assert.doesNotMatch(source,/نسخة للحفظ|حفظ PURIFY|downloadOptionalAudio/);
 assert.ok(!source.includes('MemoryPanel'));
});
