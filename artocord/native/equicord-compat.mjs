/* SPDX-License-Identifier: GPL-3.0-or-later
 * Adapted from Equicord/Equicord commits 68a0c9dcb1 (TypingTweaks)
 * and da184b5d3 (BetterFolders), copyright respective contributors.
 * These are specific to the pinned v158 renderer. Fail if a marker drifts.
 */
export function fixRenderer(source){
    const edits=[
        [String.raw`find:"this.handleDismissInviteEducation",predicate:()=>NE.store.amITyping,replacement:{match:/\i\.default\.getCurrentUser\(\)/,replace:'""'}`,
         String.raw`find:"this.handleDismissInviteEducation",predicate:()=>NE.store.amITyping,replacement:{match:/\.filter\((\i)=>\1!==\i\?\.id\)/,replace:""}`],
        ['fixChannelsResizeSliderOffset(e){return document.querySelector(".vc-betterFolders-sidebar")!=null&&(e.screenX+=sidebar.offsetWidth),e}',
         'fixChannelsResizeSliderOffset(e){const side=document.querySelector(".vc-betterFolders-sidebar");if(side)e.screenX+=side.offsetWidth;return e}']
    ];
    for(const [before,after] of edits){
        if(source.split(before).length!==2)throw Error('Pinned Equicord renderer differs from reviewed version');
        source=source.replace(before,()=>after);
    }
    return source;
}
