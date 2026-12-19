/* SPDX-License-Identifier: GPL-3.0-or-later */
import {lstat,open,readdir} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {rawFiles} from './purify-transport.mjs';

// Read only the active slot. Never accept paths, versions or hashes from IPC.
export async function inspectVoiceFiles(root,host,files=rawFiles) {
    try {
        if(!/^app-\d+\.\d+\.\d+$/.test(basename(host)) ||
            resolve(dirname(host))!==resolve(root)) return {state:'unavailable'};
        const modules=join(host,'modules');
        for(const path of [root,host,modules]) {
            if(!(await lstat(path)).isDirectory())return {state:'unavailable'};
        }
        const slots=(await readdir(modules)).filter(n=>/^discord_voice(?:-\d+)?$/.test(n))
            .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}));
        if(!slots.length)return {state:'missing'};
        const slot=join(modules,slots[0]),folder=join(slot,'discord_voice');
        for(const path of [slot,folder]) {
            if(!(await lstat(path)).isDirectory())return {state:'unavailable'};
        }
        let missing=0,changed=0;
        for(const entry of files) {
            const file=join(folder,entry.name);
            try {
                const info=await lstat(file);
                if(!info.isFile())return {state:'unavailable'};
                if(info.size!==entry.size){changed++;continue;}
                const fd=await open(file,'r');
                try {
                    const current=await fd.stat();
                    if(!current.isFile()||current.ino!==info.ino||current.dev!==info.dev||current.size!==entry.size)
                        return {state:'unavailable'};
                    const hash=createHash('sha256');
                    for await(const buf of fd.createReadStream({autoClose:false,end:entry.size-1}))hash.update(buf);
                    if(hash.digest('hex')!==entry.sha256)changed++;
                } finally {await fd.close();}
            } catch(error) {
                if(error.code!=='ENOENT')throw error;
                missing++;
            }
        }
        return {state:missing||changed?'different':'match',missing,changed,total:files.length};
    } catch(error) {return {state:error.code==='ENOENT'?'missing':'unavailable'};}
}
