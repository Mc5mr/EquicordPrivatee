/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';import {discordAssetFingerprint,DiscordUpdateMonitor}from '../common/discord-updates.mjs';
const html=version=>'<script nonce="changing" src="/assets/'+version+'.js" defer></script>';
test('Official Discord updates compare executable asset identities, not markup nonces',()=>{
 const a=discordAssetFingerprint(html('build1'),'https://discord.com');assert.equal(a,discordAssetFingerprint(html('build1').replace('changing','other'),'https://discord.com'));
 assert.notEqual(a,discordAssetFingerprint(html('build2'),'https://discord.com'));assert.throws(()=>discordAssetFingerprint('<script src="https://untrusted.example/assets/a.js"></script>','https://discord.com'));
});
test('Build changes notify once, survive offline checks and clear after a deliberate reload',async()=>{
 let version='a',fail=false,notices=[];const monitor=new DiscordUpdateMonitor({fetch:async()=>{if(fail)throw Error('offline');return new Response(html(version));},notify:value=>notices.push(value)});
 assert.equal((await monitor.check()).available,false);version='b';assert.equal((await monitor.check()).available,true);await monitor.check();assert.equal(notices.length,1);
 fail=true;assert.equal((await monitor.check()).available,true);monitor.acknowledge();assert.equal(monitor.snapshot().available,false);assert.equal(notices.length,2);
});
