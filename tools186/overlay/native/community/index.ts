// SPDX-License-Identifier: GPL-3.0-or-later
import audio from "./audio";
import buttons from "./buttons";
import {definePlugin,definePluginSettings,React,Menu,RelationshipStore,UserStore,ChannelStore,GuildStore,PermissionStore,PermissionsBits,VoiceStateStore,ChannelActions} from "./bridge";
import * as single from "./single";
import * as many from "./follow";
import {settings} from "./settings";
import {resetLog} from "./log";
import {guildAllowed} from "./filters";

const friend=(id:string)=>!!id && RelationshipStore.isFriend(id);
function menu(multi:boolean){
    return {"user-context":(children:any[],{user}:any)=>{
        if(!user || !friend(user.id))return;
        const active=multi?many.isFollowed(user.id):single.settings.store.followUserId===user.id;
        children.push(React.createElement(Menu.MenuItem,{
            id:multi?"kyve-many":"kyve-one",
            label:(active?"إيقاف المتابعة":"متابعة صوتية")+(multi?" · قائمة الأصدقاء":" · صديق واحد"),
            action:()=>{
                if(!friend(user.id))return;
                if(multi){
                    if(!active)single.stopFollow();
                    many.toggleFollow(user.id);
                }else{
                    if(!active&&many.getFollowedIds().length)many.setPaused(true);
                    single.toggleFollow(user.id);
                }
            }
        }));
    }};
}
const one=definePlugin({
    name:"FollowUser",description:"متابعة صديق واحد في الصوت من قائمة المستخدم.",
    settings:single.settings,contextMenus:menu(false),
    settingsAboutComponent(){
        single.settings.use(["followUserId"]);
        return single.settings.store.followUserId?React.createElement("button",{onClick:single.stopFollow},"إيقاف متابعة "+single.settings.store.followedUsername):React.createElement("p",null,"اختر متابعة صوتية من قائمة صديق لبدء المتابعة.");
    },
    flux:{VOICE_STATE_UPDATES({voiceStates=[]}:any){
        const id=single.settings.store.followUserId;
        if(!id)return;
        if(!friend(id))return single.stopFollow();
        if(voiceStates.some((v:any)=>(v.userId??v.user_id)===id))single.triggerFollow();
    }}
});
const multiple=definePlugin({
    name:"FollowUsers",description:"متابعة الأصدقاء في الصوت مع أولوية لصديق تختاره. استخدم قائمة المستخدم للإضافة.",
    settings,contextMenus:menu(true),
    settingsAboutComponent(){
        settings.use(["followedIds","primaryId","paused"]);
        const h=React.createElement;
        return h("div",{dir:"rtl"},
            h("button",{onClick:()=>{if(many.isPaused())single.stopFollow();many.setPaused(!many.isPaused());}},many.isPaused()?"استئناف":"إيقاف مؤقت"),
            h("button",{onClick:many.unfollowAll},"مسح القائمة"),
            ...many.getFollowedIds().map(id=>h("div",{key:id},many.nameById(id),
                h("button",{onClick:()=>many.setPrimary(id)},many.getPrimaryId()===id?"★ الأولوية":"تحديد الأولوية"),
                h("button",{onClick:()=>{if(friend(id))many.joinNow(id);}},"انضمام"),
                h("button",{onClick:()=>many.unfollow(id)},"إزالة"))));
    },
    flux:{VOICE_STATE_UPDATES({voiceStates=[]}:any){
        for(const id of many.getFollowedIds())if(!friend(id))many.unfollow(id);
        many.handleVoiceStates(voiceStates);
    }},
    stop(){many.resetRuntime();resetLog();}
});
const filters=definePluginSettings({
    guildFilterMode:{type:4,description:"تصفية السيرفرات",options:[{label:"الكل",value:"all",default:true},{label:"تضمين",value:"include"},{label:"استبعاد",value:"exclude"}]},
    guildFilterIds:{type:0,description:"معرّفات السيرفرات مفصولة بمسافات",default:""}
});
function explorer(){
    const h=React.createElement;
    filters.use(["guildFilterMode","guildFilterIds"]);
    const [query,setQuery]=React.useState(""),[notice,notify]=React.useState("");
    const [,refresh]=React.useReducer((x:number)=>x+1,0);
    const rows=[];
    for(const group of Object.values(VoiceStateStore.getAllVoiceStates()??{})){
        for(const [id,state] of Object.entries(group as any)){
            if(!friend(id))continue;
            const ch=ChannelStore.getChannel((state as any).channelId);
            if(!ch?.guild_id||!guildAllowed(filters.store,ch.guild_id)||!PermissionStore.can(PermissionsBits.VIEW_CHANNEL,ch))continue;
            const label=[UserStore.getUser(id)?.username,GuildStore.getGuild(ch.guild_id)?.name,ch.name].join(" · ");
            if(label.toLowerCase().includes(query.toLowerCase()))rows.push(h("div",{key:id+ch.id,style:{display:"flex",gap:8,flexWrap:"wrap"}},h("button",{className:"ac-native-button",
                disabled:!PermissionStore.can(PermissionsBits.CONNECT,ch),onClick:()=>ChannelActions.selectVoiceChannel(ch.id)},label),h("button",{className:"ac-native-button",onClick:async()=>{
                if(!PermissionStore.can(PermissionsBits.VIEW_CHANNEL,ch))return;
                const url="https://discord.com/channels/"+ch.guild_id+"/"+ch.id;
                try{await navigator.clipboard.writeText(url);notify("تم نسخ رابط "+ch.name);}catch{notify(url);}
            }},"نسخ رابط الروم")));
        }
    }
    return h("div",{dir:"rtl",style:{display:"grid",gap:8}},h("input",{placeholder:"اسم صديق أو سيرفر أو روم",value:query,onChange:(e:any)=>setQuery(e.target.value)}),
        h("span",{role:"status"},notice),h("button",{onClick:()=>refresh()},"تحديث"),...(rows.length?rows:["ما فيه نتائج"]));
}
const discovery=definePlugin({name:"VoiceExplorer",description:"بحث في رومات الأصدقاء المتاحة حسب السيرفر من أدوات $ 6mr.",settings:filters,settingsAboutComponent:explorer});
import {localTools} from "./tools";
export const community=[...localTools,buttons,audio,one,multiple,discovery];
