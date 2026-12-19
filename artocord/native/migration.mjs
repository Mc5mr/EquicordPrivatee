/* SPDX-License-Identifier: GPL-3.0-or-later */
// Do not import state from other clients or the sibling profile, even on
// first launch. prepareSettings handles a missing or damaged local file.
export function restoreNativeSettings(){
    return {skipped:true};
}

// The pinned core reads enabledByDefault lazily and may already have created
// entries for some plugins before registration. Saved user choices are the
// only source of activation for optional plugins, excluding dependencies.
export function isolatePluginDefaults(plugins, saved, live){
    for(const [name,plugin] of Object.entries(plugins)){
        if(!plugin || plugin.required || !name || ['__proto__','prototype','constructor'].includes(name))continue;
        if(plugin.enabledByDefault)plugin.enabledByDefault=false;
        if(live && Object.hasOwn(live,name) && live[name] && typeof live[name]==='object'){
            live[name].enabled=!!(saved && Object.hasOwn(saved,name) && saved[name]?.enabled===true);
        }
    }
}
