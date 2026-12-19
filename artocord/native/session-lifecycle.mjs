/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// Never open a temporary Chromium profile when a moved data drive is offline.
// The marker is independent of Discord state and contains no account data.
export function prepareProfile({profile,runtime},channel) {
    if (!['stable','second'].includes(channel)) throw Error('Invalid profile slot');
    const state=path.join(runtime,'kyvecord-profile-slot.json');
    const marker=path.join(profile,'.kyvecord-profile-slot');
    let slot;
    if (fs.existsSync(state)) {
        if(!fs.lstatSync(state).isFile()||fs.statSync(state).size>512)throw Error('Invalid profile binding');
        slot=JSON.parse(fs.readFileSync(state,'utf8'));
        if (slot.channel!==channel || typeof slot.id!=='string' || !/^[0-9a-f-]{36}$/.test(slot.id))
            throw Error('Invalid profile binding');
        if(!fs.existsSync(marker)||!fs.lstatSync(marker).isFile()||fs.statSync(marker).size>256||
            fs.readFileSync(marker,'utf8')!==slot.id)throw Error('Original profile unavailable');
    }
    fs.mkdirSync(profile,{recursive:true});
    const probe=path.join(profile,'.kyve-write-'+randomUUID());
    try {fs.writeFileSync(probe,'ok',{flag:'wx'});}finally{try{fs.unlinkSync(probe);}catch{}}
    if(slot)return;
    if(!fs.existsSync(marker))fs.writeFileSync(marker,randomUUID(),{flag:'wx'});
    if(!fs.lstatSync(marker).isFile()||fs.statSync(marker).size>256)throw Error('Invalid profile marker');
    const id=fs.readFileSync(marker,'utf8');
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('Invalid profile marker');
    fs.mkdirSync(runtime,{recursive:true});
    const temp=state+'.'+randomUUID();
    try{fs.writeFileSync(temp,JSON.stringify({channel,id}),{flag:'wx'});fs.renameSync(temp,state);}
    finally{try{fs.unlinkSync(temp);}catch{}}
}

export function pinProfile(app,profile) {
    app.setPath('userData',profile);
    app.setPath('sessionData',profile);
    const cmd=app.commandLine;
    if(cmd.getSwitchValue('user-data-dir')!==profile){
        cmd.removeSwitch('user-data-dir');cmd.appendSwitch('user-data-dir',profile);
    }
}

// Flush the browser's own store. Never export, read, restore or replay login data.
export function attachSessionLifecycle({app,powerMonitor}) {
    const active=new Map();
    let pending,draining=false,exiting=false;
    function flush(){
        if(pending){clearTimeout(pending);pending=undefined;}
        const writes=[];
        for (const store of new Set(active.values())) {
            try{writes.push(Promise.resolve(store.flushStorageData()));}catch{}
            try{writes.push(Promise.resolve(store.cookies.flushStore()));}catch{}
        }
        return Promise.allSettled(writes);
    }
    function soon(){pending??=setTimeout(flush,1200);pending.unref?.();}
    function track(web,url) {
        let u;try{u=new URL(url);}catch{return;}
        if (u.origin!=='https://discord.com')return;
        if(!active.has(web)){
            active.set(web,web.session);
            web.once('destroyed',()=>active.delete(web));
        }
        if(u.pathname.startsWith('/channels/')||u.pathname==='/login')soon();
    }
    app.on('web-contents-created',(_ev,web)=>{
        web.on('render-process-gone',()=>{if(active.has(web))void flush();});
        web.on('did-navigate',(_e,url)=>track(web,url));
        web.on('did-navigate-in-page',(_e,url,main)=>{if(main!==false)track(web,url);});
    });
    app.on('browser-window-created',(_ev,win)=>{
        win.on('query-session-end',flush);
        win.on('close',flush);
    });
    app.on('browser-window-blur',()=>{if(active.size&&!draining)soon();});
    const periodic=setInterval(()=>{if(active.size&&!draining)void flush();},45000);
    periodic.unref?.();
    app.on('before-quit',event=>{
        if(exiting)return;
        if(!event?.preventDefault||!active.size){void flush();return;}
        event.preventDefault();
        if(draining)return;
        draining=true;
        // Wait for Electron's cookie commit, but never hang an update if the
        // disk stops responding. Do not inspect cookie or local-storage data.
        let timer;
        const limit=new Promise(resolve=>{timer=setTimeout(resolve,1800);});
        Promise.race([flush(),limit]).finally(()=>{
            clearTimeout(timer);exiting=true;app.quit();
        });
    });
    app.once('will-quit',()=>{
        clearTimeout(pending);clearInterval(periodic);
        powerMonitor.removeListener('suspend',flush);
    });
    app.whenReady().then(()=>powerMonitor.on('suspend',flush));
    return flush;
}
