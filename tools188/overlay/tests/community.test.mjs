import test from 'node:test';
import assert from 'node:assert/strict';
import {installCredits} from '../native/credits.ts';
import {removeRetiredPlugins} from '../native/retired-plugins.mjs';
test('retire legacy copies before registering archive sources',()=>{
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
import {registerImports} from '../native/register-imports.ts';
import sources from '../native/imported.json' with {type:'json'};
import {names} from '../native/suite/names.mjs';
import {checkPluginCatalog} from '../native/check-plugin-catalog.mjs';
test('original modules keep source authors and get both project developers at registration',()=>{
 const original=Object.keys(sources).map(key=>[key,Object.freeze({name:key.startsWith('Follow Users')?'Follow Users':key,authors:Object.freeze([{name:'Upstream',id:7n}])})]);
 const live={},metadata={},registered=[];
 registerImports(original.map(([key,value])=>[key,()=>value]),live,metadata,registered);
 assert.equal(registered.length,37);
 for(const [key,value] of original){
   assert.equal(value.authors.length,1);assert.equal(live[key].enabledByDefault,false);
   assert.deepEqual(live[key].authors.map(a=>a.id),[523157034141745153n,335996659546980352n,7n]);
   assert.ok(names[key]);assert.ok(metadata[key].userPlugin);
 }
 assert.equal(checkPluginCatalog(Object.keys(names)),792);
});
