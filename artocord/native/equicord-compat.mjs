/* SPDX-License-Identifier: GPL-3.0-or-later
 * Adapted from Equicord/Equicord commits 68a0c9dcb1 (TypingTweaks)
 * and da184b5d3 (BetterFolders), copyright respective contributors.
 * Backports from Equicord/Equicord d936b4a82e (channel loading),
 * 31692d2e69 (profile, surface, badges, spotlight, typing, names) and
 * 978d331602 (PingNotifications). Original contributor licenses retained.
 * These are specific to the pinned v158 renderer. Fail if a marker drifts.
 */
export function fixRenderer(source){
    const edits=[
        ['deferChannelOpen(e,t){if(this.ensureHistory(),HCt.delete(e)||!tl||!e.channelId||e.isPreload||oa.isReady(tl))return false;let r=tl,n=mI,{channelId:i}=e;return gI.set(i,e),VR.then(()=>{n!==mI||f_()!==r||tl!==r||gI.get(i)!==e||(gI.delete(i),HCt.add(e),t(e))}),true}',
         'deferChannelOpen(e){if(this.ensureHistory(),HCt.delete(e)||!tl||!e.channelId||e.isPreload||oa.isReady(tl))return false;let manager;try{manager=Al("fetchMessages","loadSelectedChannelIfNecessary")}catch{return false}if(typeof manager?.fetchMessages!=="function")return false;const r=tl,n=mI,{channelId:i}=e;gI.set(i,e);let timer;const resume=()=>{clearTimeout(timer);if(gI.get(i)!==e)return;gI.delete(i);if(n!==mI||f_()!==r||tl!==r)return;HCt.add(e);manager.fetchMessages(e)};timer=setTimeout(resume,1200);Promise.resolve(VR).then(resume,resume);return true}'],
        [String.raw`match:/function (\i)\((\i)\)\{(?=let\{guildId:\i,channelId:\i,messageId:\i,forceFetch:)/,replace:"$&if($self.deferChannelOpen($2,$1)||!($2=$self.prepareChannelOpen($2)))return;"`,
         String.raw`match:/function \i\((\i)\)\{(?=let\{guildId:\i,channelId:\i,messageId:\i,forceFetch:)/,replace:"$&if($self.deferChannelOpen($1)||!($1=$self.prepareChannelOpen($1)))return;"`],
        [String.raw`(?=.{0,100}user:\i,widgets:)/,replace:"$1,Vencord.Api.ProfileSections`,
         String.raw`(?=.{0,200}user:\i,widgets:)/,replace:"$1,Vencord.Api.ProfileSections`],
        [String.raw`ref:\i.{0,70}#{intl::vTl6Lk::raw}`,String.raw`ref:\i.{0,100}#{intl::vTl6Lk::raw}`],
        [String.raw`find:"18V16H9v2H6Zm3",replacement:{match:/mentionsCount:\i.+?null(?<=channel:(\i).+?)/,replace:"$&,$self.renderChannelBadges`,
         String.raw`find:".userLimit>0,",replacement:{match:/mentionsCount:\i.+?null(?<=channel:(\i).+?)/,replace:"$&,$self.renderChannelBadges`],
        [String.raw`\.WIDGETS\}\),\1\.push\(\{text.{0,50}\.ACTIVITY`,String.raw`\.WIDGETS.{0,25}\}\),\1\.push\(\{text.{0,50}\.ACTIVITY`],
        ['find:"M0 15H2c0 1.6569",replacement:[{match:/mentionsCount:', 'find:".userLimit>0,",replacement:[{match:/mentionsCount:'],
        ['find:"M0 15H2c0 1.6569",replacement:{match:', 'find:".userLimit>0,",replacement:{match:'],
        [String.raw`(let \i=\i.id===\i,\i=)/,replace:"$1const smynMessageHoverProps`,String.raw`(let \i=\i.id===\i)/,replace:"$1const smynMessageHoverProps`],
        ['if(!SD.store.ignoreMuted||!e)return false;if(e.isMuted())return true;if([1,3].includes(e.type)){let r=e.recipients||[];for(let n of r)if(Re.isBlocked(n))return true}return!!(e.guild_id&&(qo.isMuted(e.guild_id)||qo.isMuted(e.guild_id)||qo.isChannelMuted(e.guild_id,e.id)||qo.isCategoryMuted(e.guild_id,e.id)))',
         'if(!SD.store.ignoreMuted||!e)return false;if(qo.isChannelMuted(null,e.id))return true;if([1,3].includes(e.type)&&e.recipients?.some(t=>Re.isBlocked(t)))return true;return!!(e.guild_id&&(qo.isMuted(e.guild_id)||qo.isChannelMuted(e.guild_id,e.id)||qo.isCategoryMuted(e.guild_id,e.id)))'],
        [String.raw`find:"this.handleDismissInviteEducation",predicate:()=>NE.store.amITyping,replacement:{match:/\i\.default\.getCurrentUser\(\)/,replace:'""'}`,
         String.raw`find:"this.handleDismissInviteEducation",predicate:()=>NE.store.amITyping,replacement:{match:/\.filter\((\i)=>\1!==\i\?\.id\)/,replace:""}`],
        ['fixChannelsResizeSliderOffset(e){return document.querySelector(".vc-betterFolders-sidebar")!=null&&(e.screenX+=sidebar.offsetWidth),e}',
         'fixChannelsResizeSliderOffset(e){const side=document.querySelector(".vc-betterFolders-sidebar");if(side)e.screenX+=side.offsetWidth;return e}']
    ];
    for(const [before,after] of edits){
        if(source.split(before).length!==2)throw Error('Pinned Equicord renderer differs at '+before.slice(0,55));
        source=source.replace(before,()=>after);
    }
    return source;
}
