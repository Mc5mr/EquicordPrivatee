// SPDX-License-Identifier: GPL-3.0-or-later
import fs from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

const valid = id => typeof id === 'string' && /^[1-9]\d{15,19}$/.test(id);
function check(plugins) {
    if (!plugins || typeof plugins!=='object' || Array.isArray(plugins)) throw Error('Invalid plugin profile');
    return plugins;
}
export function accountPlugins(profile) {
    const root=join(profile,'settings','account-plugins'), marker=join(root,'active.json');
    function read(file) {
        if(!fs.existsSync(file))return;
        const st=fs.lstatSync(file);
        if(!st.isFile()||st.size>16*1024*1024)throw Error('Invalid plugin profile');
        return JSON.parse(fs.readFileSync(file,'utf8'));
    }
    function write(file,value) {
        const bytes=JSON.stringify(value);
        if(Buffer.byteLength(bytes)>16*1024*1024)throw Error('Profile too large');
        fs.mkdirSync(root,{recursive:true});
        const tmp=file+'.'+randomUUID();
        try{fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600});fs.renameSync(tmp,file);}
        finally{try{fs.unlinkSync(tmp);}catch{}}
    }
    const path=id=>join(root,id+'.json');
    const initial=read(marker);
    let active=initial===undefined?'':initial.id;
    if(active!==''&&!valid(active))throw Error('Invalid account marker');
    let generation=randomUUID();
    function select(id,seed) {
        if(id!==''&&!valid(id))throw Error('Invalid account');
        if(active===id)return false;
        if(id){
            const previous=read(path(id));
            if(previous===undefined)write(path(id),check(seed??{}));
            else check(previous);
        }
        write(marker,{id});
        active=id;
        generation=randomUUID();
        return true;
    }
    return {
        resetPlatform(){
            if(!fs.existsSync(root))return;
            for(const file of fs.readdirSync(root)){
                if(!file.endsWith('.json')||!valid(file.slice(0,-5)))continue;
                const target=join(root,file),prefs=check(read(target));
                if(prefs.PlatformSpoofer?.enabled===true){
                    prefs.PlatformSpoofer.enabled=false;
                    write(target,prefs);
                }
            }
            generation=randomUUID();
        },
        enabled:()=>!!active,
        snapshot:()=>({generation,plugins:active?check(read(path(active))):null}),
        enable:(id,plugins)=>{if(!valid(id)||active)throw Error('Invalid initial account');return select(id,plugins);},
        disable:()=>select(''),
        switchTo:id=>!!active && valid(id) && select(id),
        save(token,plugins){
            if(token!==generation)throw Error('Stale plugin profile');
            if(!active)return false;
            write(path(active),check(plugins));
            return true;
        }
    };
}
