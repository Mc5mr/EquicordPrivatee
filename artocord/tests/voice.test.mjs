/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';
function moduleAt(file,names){const source=stripTypeScriptTypes(fs.readFileSync(file,'utf8'),{mode:'strip'}).replace(/\bexport\s+/g,'');return vm.compileFunction(source+';return {'+names+'};',[])();}
const {Tracker}=moduleAt('plugins/Mc5mrFakeVoiceDetector/tracker.ts','Tracker');
const {createLocalVoiceController}=moduleAt('plugins/FakeVoiceCore.discordDesktop/controller.ts','createLocalVoiceController');
test('genuine server mute/deafen never flags, including combined self flags and late packets',()=>{
 const t=new Tracker(),p={id:'friend',muted:true,deafened:true,serverMuted:false,serverDeafened:false};
 for(const flags of [{serverMuted:true,serverDeafened:false},{serverMuted:false,serverDeafened:true},{serverMuted:true,serverDeafened:true}]){t.sync('room',[{...p,...flags}],1000);assert.equal(t.packet('friend',1,'default',9000),false);assert.equal(t.get('friend'),undefined);}
 t.sync('room',[p],10000);assert.equal(t.packet('friend',1,'default',10500),false,'Ignore transition packets');assert.equal(t.packet('friend',2,'default',12000),false,'Ignore stream-only signals');assert.equal(t.packet('friend',1,'stream',12000),false);assert.equal(t.packet('friend',1,'default',12000,'other-room'),false);assert.equal(t.packet('friend',1,'default',12000),true);assert.equal(t.get('friend').kind,'deaf');
 assert.ok(t.sync('room',[{...p,serverMuted:true}],13000).has('friend'));assert.equal(t.get('friend'),undefined);assert.equal(t.packet('friend',1,'default',20000),false);
 t.sync('other',[],21000);assert.equal(t.peers.size,0);
 t.sync('room',Array.from({length:1000},(_,i)=>({...p,id:String(i)})),22000);assert.equal(t.peers.size,500);
});
test('local voice controls invoke ordinary self actions and cannot undo server moderation',()=>{
 let state={channel:'room',selfMute:false,selfDeaf:false,video:false,serverMute:false,serverDeaf:false},calls=[],notices=[];
 const controller=createLocalVoiceController({read:()=>state,mute(){calls.push('self-mute');state.selfMute=!state.selfMute;},deaf(){calls.push('self-deaf');state.selfDeaf=!state.selfDeaf;if(state.selfDeaf)state.selfMute=true;},video(){calls.push('self-video');state.video=!state.video;},notice:n=>notices.push(n)});
 assert.equal(controller.setMode('both',true),true);assert.deepEqual(calls,['self-deaf']);assert.equal(state.selfMute,true);
 calls=[];state.serverMute=true;assert.equal(controller.setMode('both',false),false);assert.deepEqual(calls,[]);
 state.serverMute=false;state.serverDeaf=true;assert.equal(controller.setMode('deaf',false),false);assert.deepEqual(calls,[]);
 state.serverDeaf=false;assert.equal(controller.setMode('both',false),true);assert.deepEqual(calls,['self-deaf','self-mute']);
 calls=[];controller.setMode('camera',true);assert.deepEqual(calls,['self-video']);state.channel=null;assert.equal(controller.setMode('mute',true),false);assert.ok(notices.length>=3);
 const source=fs.readFileSync('plugins/FakeVoiceCore.discordDesktop/index.tsx','utf8');assert.doesNotMatch(source,/gateway|getSocket|RestAPI|setLocalMute|_connection|transformVoice|socket\.send/,'No gateway spoofing or native server-audio override');
});
