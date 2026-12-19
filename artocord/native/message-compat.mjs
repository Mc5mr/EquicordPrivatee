/* SPDX-License-Identifier: GPL-3.0-or-later */
// Run before Equicord initializes its patches. Do not edit plugin preferences,
// interfere with channel permissions, intercept HTTP, or change login state.
export function useNativeHistory(plugins,enabled) {
    if(!enabled)return;
    const back=plugins.BetterBackreading;
    if(Array.isArray(back?.patches))back.patches=back.patches.filter(p=>
        !['"MessageManager.initialFetch"','"scrollManager.loadMore"','MessageActionCreators'].includes(p.find));
    const logger=plugins.MessageLoggerEnhanced;
    if(Array.isArray(logger?.patches))logger.patches=logger.patches.filter(p=>p.find!=='_tryFetchMessagesCached');
}

// In enhanced mode, never let a local history database block Discord's
// success handler indefinitely. This wrapper never reads the message payload.
export function guardHistory(logger,limit=1000) {
    if(typeof logger?.processMessageFetch!=='function')return;
    const process=logger.processMessageFetch;
    logger.processMessageFetch=async function(...args){
        let timer;
        try{
            await Promise.race([
                new Promise(resolve=>{timer=setTimeout(resolve,limit);}),
                Promise.resolve().then(()=>process.apply(this,args))
            ]);
        }catch{}finally{clearTimeout(timer);}
    };
}
