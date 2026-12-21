import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {runInNewContext} from "node:vm";
const require=createRequire(new URL("../../native-tools/package.json",import.meta.url));
const code=require("esbuild").buildSync({
    entryPoints:[fileURLToPath(new URL("../native/community/index.ts",import.meta.url))],
    write:false,bundle:true,format:"iife",globalName:"result",minify:true
}).outputFiles[0].text;
function fixture(){
    const selected=[];
    const common={
        ChannelStore:{getChannel:()=>({id:"room",type:2,userLimit:0,guild_id:"guild"})},
        SelectedChannelStore:{getVoiceChannelId:()=>null},
        UserStore:{getUser:()=>({username:"Friend"}),getCurrentUser:()=>({id:"me"})},
        RelationshipStore:{isFriend:id=>id==="friend"},
        PermissionStore:{can:()=>true},PermissionsBits:{VIEW_CHANNEL:1,CONNECT:2},
        VoiceStateStore:{getAllVoiceStates:()=>({guild:{friend:{channelId:"room"}}})},
        React:{createElement:(tag,props)=>props},Menu:{MenuItem:"item"}
    };
    const ctx={setTimeout,clearTimeout,console,
        document:{head:{appendChild:x=>x},createElement:()=>({isConnected:true,remove(){this.isConnected=false;}})},
        e1n:{Webpack:{Common:common,findByProps:()=>({selectVoiceChannel:id=>selected.push(id)})}},
        P:def=>({def,store:Object.fromEntries(Object.entries(def).map(([k,v])=>[k,v.default]))})};
    runInNewContext(code,ctx);
    return {plugins:Object.fromEntries(ctx.result.community.map(p=>[p.name,p])),common,selected};
}
test("twelve optional plugins credit both maintainers",()=>{
    const {plugins}=fixture();
    assert.equal(Object.keys(plugins).length,12);
    for(const p of Object.values(plugins)){
        assert.equal(p.enabledByDefault,false);
        assert.equal(p.authors.map(a=>String(a.id)).join(","),"523157034141745153,335996659546980352");
    }
    const b=plugins.VoicePanelButtons;
    b.settings.def.hideCamera.onChange(); b.start(); b.stop();
    assert.equal(plugins.VoiceSettings.settings.def.pttDelayMax.markers.at(-1),10000);
});
test("single follow respects friendship and channel permissions",()=>{
    const {plugins,common,selected}=fixture();
    const menu=plugins.FollowUser.contextMenus["user-context"],items=[];
    menu(items,{user:{id:"stranger"}});assert.equal(items.length,0);
    menu(items,{user:{id:"friend"}});items[0].action();assert.deepEqual(selected,["room"]);
    common.PermissionStore.can=()=>false;
    plugins.FollowUser.flux.VOICE_STATE_UPDATES({voiceStates:[{userId:"friend"}]});
    assert.equal(selected.length,1);
});
test("multi follow can add and remove without moving",()=>{
    const {plugins}=fixture(),p=plugins.FollowUsers;
    p.settings.store.executeOnFollow=false;
    const items=[];p.contextMenus["user-context"](items,{user:{id:"friend"}});
    items[0].action();assert.equal(p.settings.store.followedIds,'["friend"]');
    items[0].action();assert.equal(p.settings.store.followedIds,'[]');p.stop();
});
function bundle(file,ctx){
 const source=require("esbuild").buildSync({
   entryPoints:[fileURLToPath(new URL("../native/"+file,import.meta.url))],
   write:false,bundle:true,format:"iife",globalName:"mod",minify:true
 }).outputFiles[0].text;
 runInNewContext(source,ctx);return ctx.mod;
}
test("local team badges only appear on the two selected accounts",()=>{
 const badges=[],host={Api:{Badges:{addProfileBadge:b=>badges.push(b)}},Plugins:{plugins:{UserRadar:{},FriendsInVoice:{},Other:{}}}};
 bundle("community/credits.ts",{}).installCredits(host,["UserRadar","FriendsInVoice"]);
 assert.equal(badges.length,2);
 for(const [id,count] of [["523157034141745153",3],["335996659546980352",2],["999",0]]){
  const shown=badges.filter(b=>b.shouldShow({userId:id}));
  assert.equal(shown.length,count?1:0);if(count)assert.ok(shown[0].description.endsWith(String(count)));
 }
});
test("imported radar registers without network requests and ignores nonfriends",()=>{
 const ctx={P:def=>({def}),console,e1n:{Webpack:{Common:{RelationshipStore:{isFriend:id=>id==="friend"}}}}};
 const p=bundle("radar/index.tsx",ctx).default;
 assert.equal(p.name,"UserRadar");assert.equal(p.enabledByDefault,false);
 assert.equal(p.authors[1].id,335996659546980352n);
 const store=bundle("radar/store.ts",ctx),s={store:{watchlist:"[]"}};
 store.addUser(s,"unknown");assert.equal(s.store.watchlist,"[]");
 store.addUser(s,"friend");assert.ok(store.isWatched(s,"friend"));
});
