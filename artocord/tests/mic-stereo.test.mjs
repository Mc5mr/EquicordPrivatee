// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stereoControl} from '../native/stereo.mjs';
import {desktopPreferences} from '../native/desktop-preferences.mjs';

function connection(props={}) {
    const calls=[];
    return {userId:'self',context:'default',calls,
        getCodecOptions(codec){assert.equal(codec,'opus');return {audioEncoder:{channels:1,freq:48000}};},
        conn:{setTransportOptions(o){calls.push(o);return 7;}},...props};
}
function fixture(...items) {
    const engine={connections:new Set(items),emitter:new EventEmitter()};
    const listeners=new Set();
    const store={addChangeListener:f=>listeners.add(f),removeChangeListener:f=>listeners.delete(f)};
    const mic=stereoControl(()=>({MediaEngineStore:{...store,getMediaEngine:()=>engine},
        UserStore:{...store,getCurrentUser:()=>({id:'self'})}}));
    return {mic,engine,listeners};
}
test('stereo requests only local voice, preserves unrelated options and restores latest encoder',()=>{
    const c=connection(),original=c.conn.setTransportOptions;
    const others=[connection({context:'stream'}),connection({userId:'other'}),connection({streamUserId:'self'}),connection({destroyed:true})];
    const {mic,listeners,engine}=fixture(c,...others);
    mic.enable(true);mic.enable(true);
    assert.equal(mic.snapshot(),'requested');
    assert.deepEqual(c.calls,[{audioEncoder:{channels:2,freq:48000}}]);
    const input=Object.freeze({audioEncoder:Object.freeze({name:'opus',channels:1,rate:64000}),mute:true});
    assert.equal(c.conn.setTransportOptions(input),7);
    assert.deepEqual(c.calls[1],{audioEncoder:{name:'opus',channels:2,rate:64000},mute:true});
    const video={videoEncoder:{name:'H264'}};
    c.conn.setTransportOptions(video);
    assert.equal(c.calls[2],video);
    mic.enable(false);
    assert.equal(c.conn.setTransportOptions,original);
    assert.equal(c.calls.at(-1).audioEncoder.channels,1);
    assert.equal(c.calls.at(-1).audioEncoder.rate,64000);
    for(const other of others) assert.equal(other.calls.length,0);
    assert.equal(listeners.size,0);assert.equal(engine.emitter.listenerCount('connection'),0);
});
test('reconnect applies once to new connection and releases old one',async()=>{
    const {mic,engine}=fixture();
    mic.enable(true);assert.equal(mic.snapshot(),'waiting');
    const c=connection(),old=c.conn.setTransportOptions;
    engine.connections.add(c);engine.emitter.emit('connection',c);
    await new Promise(r=>setTimeout(r,120));
    assert.equal(c.calls.length,1);
    const next=connection();engine.connections=new Map([['self',next]]);
    mic.enable(true);
    assert.equal(c.conn.setTransportOptions,old);
    assert.equal(next.calls[0].audioEncoder.channels,2);
    mic.enable(false);
});
test('unsupported and rejected requests do not break voice or override late opt-out',async()=>{
    for(const c of [connection({getCodecOptions:null}),connection({conn:{setTransportOptions(){throw Error();}}}),connection({conn:{setTransportOptions:async()=>false}})]){
        const {mic}=fixture(c);
        await mic.initialize({values:{stereoMicrophone:true}});
        await Promise.resolve();
        assert.equal(mic.snapshot(),'unsupported');
        const init=mic.initialize({values:{stereoMicrophone:true}});
        mic.enable(false);await init;
        assert.equal(mic.snapshot(),'off');
    }
});
test('both slots default to stereo and preserve independent opt-out after restart',t=>{
    const appData=fs.mkdtempSync(join(tmpdir(),'kyve-stereo-'));
    t.after(()=>fs.rmSync(appData,{recursive:true,force:true}));
    const prefs=channel=>desktopPreferences({appData,channel,profile:join(appData,channel==='stable'?'artocord-desktop':'second')});
    assert.equal(prefs('stable').read().stereoMicrophone,true);
    prefs('stable').set({stereoMicrophone:false});
    assert.equal(prefs('second').read().stereoMicrophone,true);
    assert.equal(prefs('stable').read().stereoMicrophone,false);
});
test('failed renegotiation retries original mono once and leaves subsequent writes alone',async()=>{
    const c=connection();
    c.conn.setTransportOptions=async opts=>{
        c.calls.push(opts);
        if (c.calls.length===2) throw Error('unsupported');
        return true;
    };
    const {mic}=fixture(c);
    mic.enable(true);
    const mono={audioEncoder:{channels:1}};
    assert.equal(await c.conn.setTransportOptions(mono),true);
    assert.equal(mic.snapshot(),'unsupported');
    await c.conn.setTransportOptions(mono);
    assert.deepEqual(c.calls.map(x=>x.audioEncoder.channels),[2,2,1,1]);
    mic.enable(false);
});
