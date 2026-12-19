/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {microphoneControl} from '../native/raw-input.mjs';
import {desktopPreferences} from '../native/desktop-preferences.mjs';

const keys=['echoCancellation','noiseSuppression','automaticGainControl','noiseCancellation','noiseCancellationDuringProcessing','noiseCancellationAfterProcessing'];
function connection(properties={}) {
    const changes=[];
    const c={context:'default',userId:'me',selfMute:true,selfDeaf:true,destroyed:false,changes};
    for(const key of keys){
        c[key]=key==='automaticGainControl'?{enabled:true,useAGC2:true,enableAnalog:true,enableDigital:true,headroom_db:4}:true;
        c['set'+key[0].toUpperCase()+key.slice(1)]=v=>{changes.push(key);c[key]=v;};
    }
    c.getNoiseCancellation=()=>c.noiseCancellation;
    return Object.assign(c,properties);
}
function fixture(...items){
    const connections=new Set(items),listeners=new Set(),accounts=new Set();
    const MediaEngineStore={getMediaEngine:()=>({connections}),addChangeListener:f=>listeners.add(f),removeChangeListener:f=>listeners.delete(f)};
    const UserStore={getCurrentUser:()=>({id:'me'}),addChangeListener:f=>accounts.add(f),removeChangeListener:f=>accounts.delete(f)};
    return {mic:microphoneControl(()=>({MediaEngineStore,UserStore})),connections,listeners,accounts,notify(){for(const fn of listeners)fn();}};
}
test('six mic processing settings are reversible without touching mute, stream or foreign connections',()=>{
    const c=connection(),others=[connection({userId:'other'}),connection({destroyed:true}),connection({context:'stream'}),connection({streamUserId:'somebody'}),connection({context:undefined})];
    const original=structuredClone(c.automaticGainControl);
    const {mic,listeners,accounts}=fixture(c,...others);
    assert.equal(listeners.size,0);assert.equal(c.changes.length,0);
    mic.enable(true);assert.equal(mic.snapshot(),'confirmed');assert.equal(c.changes.length,6);
    assert.equal(c.automaticGainControl.enabled,false);assert.equal(c.automaticGainControl.headroom_db,4);
    assert.equal(c.selfMute,true);assert.equal(c.selfDeaf,true);
    mic.enable(true);assert.equal(c.changes.length,6);assert.equal(listeners.size,1);
    mic.enable(false);assert.equal(mic.snapshot(),'off');
    assert.equal(listeners.size+accounts.size,0);
    assert.deepEqual(c.automaticGainControl,original);
    assert.ok(keys.every(k=>k==='automaticGainControl'||c[k]===true));
    for (const other of others)assert.deepEqual(other.changes,[]);
});
test('no continuous polling, debounced new connection and clean shutdown',async()=>{
    const {mic,connections,notify}=fixture();
    mic.enable(true);assert.equal(mic.snapshot(),'waiting');
    const c=connection();connections.add(c);for(let i=0;i<300;i++)notify();
    await wait(140);assert.equal(c.changes.length,6);
    connections.delete(c);const next=connection();connections.add(next);notify();await wait(140);
    assert.equal(next.changes.length,6);notify();mic.enable(false);await wait(140);
    assert.equal(next.changes.length,12);assert.equal(c.changes.length,6);
});
test('write-only suppression never reports verified or guesses a restore value',()=>{
    const c=connection();delete c.noiseCancellationDuringProcessing;
    c.setNoiseCancellationDuringProcessing=v=>{assert.equal(v,false);c.changes.push('writeOnly');};
    const {mic}=fixture(c);mic.enable(true);mic.enable(true);assert.equal(mic.snapshot(),'requested');
    mic.enable(false);assert.equal(mic.snapshot(),'reconnect');assert.equal(c.changes.filter(x=>x==='writeOnly').length,1);
});
test('unsupported, throwing or ignored methods cannot report success or loop',()=>{
    const missing=microphoneControl(()=>({}));missing.enable(true);assert.equal(missing.snapshot(),'unsupported');
    const c=connection();let count=0;c.setNoiseCancellation=()=>{count++;throw Error('unavailable');};
    c.setEchoCancellation=()=>{};delete c.setNoiseSuppression;
    const {mic}=fixture(c);mic.enable(true);mic.enable(true);
    assert.equal(count,1);assert.equal(mic.snapshot(),'partial');mic.enable(false);
});
test('late preference load does not win against a more recent choice',async()=>{
    const c=connection(),{mic}=fixture(c);
    const init=mic.initialize(async()=>({values:{rawMicrophone:true}}));mic.enable(false);await init;
    assert.equal(c.changes.length,0);assert.equal(mic.snapshot(),'off');
    await mic.initialize(async()=>({values:{rawMicrophone:true}}));assert.equal(mic.snapshot(),'confirmed');mic.enable(false);
});
test('second desktop may migrate other preferences but must opt in separately',t=>{
    const appData=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-audio-'));t.after(()=>fs.rmSync(appData,{recursive:true,force:true}));
    const primary=()=>desktopPreferences({profile:path.join(appData,'artocord-desktop'),appData,channel:'stable'});
    assert.equal(primary().read().rawMicrophone,false);
    primary().set({rawMicrophone:true,enableMenu:true});
    const other=desktopPreferences({profile:path.join(appData,'artocord-second-desktop'),appData,channel:'second'});
    assert.equal(primary().read().rawMicrophone,true);assert.equal(other.read().rawMicrophone,false);assert.equal(other.read().enableMenu,true);
});
test('lost acknowledgement from a write-only stage stays partial, unsubscribe works',()=>{
    const set=new Set(), c=connection(); delete c.noiseCancellationAfterProcessing;
    c.setNoiseCancellationAfterProcessing=()=>{throw Error('unsupported');};
    const FluxDispatcher={subscribe:(event,fn)=>set.add(fn),unsubscribe:(event,fn)=>set.delete(fn)};
    const MediaEngineStore={getMediaEngine:()=>({connections:new Set([c])}),addChangeListener:()=>{},removeChangeListener:()=>{}};
    const UserStore={getCurrentUser:()=>({id:'me'}),addChangeListener:()=>{},removeChangeListener:()=>{}};
    const mic=microphoneControl(()=>({FluxDispatcher,MediaEngineStore,UserStore}));
    mic.enable(true);mic.enable(true);assert.equal(set.size,1);assert.equal(mic.snapshot(),'partial');
    mic.enable(false);assert.equal(set.size,0);
});
test('device changes reapply mic options without a repeated notification loop',()=>{
 const c=connection(),{mic}=fixture(c);
 mic.enable(true);
 c.echoCancellation=true;
 mic.enable(true);
 assert.equal(c.echoCancellation,false);
 for(let i=0;i<100;i++){c.echoCancellation=true;mic.enable(true);}
 assert.equal(c.changes.filter(k=>k==='echoCancellation').length,3);
 assert.equal(mic.snapshot(),'partial');mic.enable(false);
});

test('automatic noise-only mode respects echo and gain, restores settings across modes',async()=>{
 const c=connection(),stream=connection({context:'stream'}),{mic,listeners}=fixture(c,stream);
 await mic.initialize(async()=>({values:{disableNoiseFilter:true,rawMicrophone:false}}));
 assert.deepEqual(c.changes,keys.filter(k=>k.startsWith('noise')));
 assert.equal(mic.snapshot(),'confirmed');
 mic.configure({rawMicrophone:true});
 assert.equal(c.echoCancellation,false);
 mic.configure({disableNoiseFilter:true});
 assert.equal(c.echoCancellation,true);
 assert.equal(c.automaticGainControl.enabled,true);
 assert.equal(c.noiseSuppression,false);
 assert.equal(listeners.size,1);
 mic.configure({disableNoiseFilter:false});
 assert.equal(c.noiseSuppression,true);
 assert.equal(listeners.size,0);
 assert.deepEqual(stream.changes,[]);
});
test('noise preference defaults on independently and preserves opt-out on restart',t=>{
 const appData=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-filter-'));
 t.after(()=>fs.rmSync(appData,{recursive:true,force:true}));
 const prefs=channel=>desktopPreferences({appData,channel,profile:path.join(appData,channel==='stable'?'artocord-desktop':'second')});
 assert.equal(prefs('stable').read().disableNoiseFilter,true);
 prefs('stable').set({disableNoiseFilter:false});
 assert.equal(prefs('second').read().disableNoiseFilter,true);
 assert.equal(prefs('stable').read().disableNoiseFilter,false);
});
