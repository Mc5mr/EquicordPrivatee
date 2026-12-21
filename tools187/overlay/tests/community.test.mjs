import test from 'node:test';
import assert from 'node:assert/strict';
import {installCredits} from '../native/credits.ts';
import {removeRetiredPlugins} from '../native/retired-plugins.mjs';
test('remove all sixteen plugins before startup',()=>{
 const keys=["UserRadar", "LinkDestination", "VoiceStatePreview", "CallRequests", "VoiceExplorer", "PasscodeLock", "JoinFriendOnce", "NextVoiceRoom", "SmoothMessages", "FollowUsers", "FollowUser", "MyRoomPermissions", "ServerMuteAlerts", "VoiceSettings", "VoicePanelButtons", "FriendsInVoice"];
 const registry=Object.fromEntries(keys.concat('Other').map(k=>[k,{}]));
 assert.deepEqual(removeRetiredPlugins(registry),keys);
 assert.deepEqual(Object.keys(registry),['Other']);
});
test("local team badges only appear on the two selected accounts",()=>{
 const badges=[],host={Api:{Badges:{addProfileBadge:b=>badges.push(b)}},Plugins:{plugins:{SampleA:{},SampleB:{},Other:{}}}};
 installCredits(host);
 assert.equal(badges.length,2);
 for(const [id,count] of [["523157034141745153",3],["335996659546980352",3],["999",0]]){
  const shown=badges.filter(b=>b.shouldShow({userId:id}));
  assert.equal(shown.length,count?1:0);if(count)assert.ok(shown[0].description.endsWith(String(count)));
 }
});
