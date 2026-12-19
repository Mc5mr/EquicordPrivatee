/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {findHost, installHost} from './host-manager.mjs';

const receipt = root=>path.join(root,'kyve-started.json');
const nonce = value=>typeof value==='string'&&/^[0-9a-f-]{36}$/.test(value);
export function visibleMarker(root,id) {
    if(!nonce(id))return false;
    try{
        const file=receipt(root);
        return fs.lstatSync(file).isFile()&&fs.statSync(file).size===36&&fs.readFileSync(file,'utf8')===id;
    }catch{return false;}
}
export function windowShown(root,id=process.env.KYVE_START_ID) {
    if(!nonce(id))return;
    const tmp=receipt(root)+'.'+randomUUID();
    try{fs.writeFileSync(tmp,id,{flag:'wx'});fs.renameSync(tmp,receipt(root));}
    catch{try{fs.unlinkSync(tmp);}catch{}}
}
export function watchStart({opened,exited,now=Date.now,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),timeout=80000,grace=18000}) {
    return (async()=>{
        const start=now();
        let end;
        while(now()-start<timeout){
            if(opened())return 'opened';
            const code=exited();
            if(code!=null){
                end??=now();
                // A Discord self-update may hand off to another process.
                if(now()-end>=grace)return 'exit '+String(code);
            }
            await delay(300);
        }
        return opened()?'opened':'timeout';
    })();
}
// Stage the official, hash-checked runtime beside the old one. Never move a
// profile or subscription. The only item carried over is the profile binding.
export async function rebuildEngine(options,active,install=installHost) {
    const {root,channel}=options;
    if(!['stable','second'].includes(channel)||path.basename(root)!=='Discord'||path.basename(path.dirname(root))!==channel||
        !fs.lstatSync(root).isDirectory()||!fs.lstatSync(path.dirname(root)).isDirectory())throw Error('مسار المحرك غير صالح.');
    const busy=()=>{if(active())throw Error('اقفل النسخة من جنب الساعة قبل إصلاحها.');};
    busy();
    const marker=path.join(root,'kyvecord-profile-slot.json');
    if(!fs.lstatSync(marker).isFile()||fs.statSync(marker).size>512)throw Error('تعذّر التحقق من مجلد الحساب.');
    const token=randomUUID(), stage=root+'.prepare-'+token, backup=root+'.backup-'+token;
    fs.mkdirSync(stage);
    try{
        const fresh=await install({...options,root:stage});
        if(!fresh||fresh.version!==options.pin.version||fresh.directory!==path.join(stage,'app-'+options.pin.version))throw Error('لم يكتمل تنزيل المحرك.');
        fs.copyFileSync(marker,path.join(stage,path.basename(marker)),fs.constants.COPYFILE_EXCL);
        busy();
        fs.renameSync(root,backup);
        try{
            fs.renameSync(stage,root);
            const installed=findHost(root,channel);
            if(!installed)throw Error('تعذّر العثور على المحرك الجديد.');
            return installed;
        }catch(error){
            if(!fs.existsSync(stage)&&fs.existsSync(root))fs.renameSync(root,stage);
            if(!fs.existsSync(root))fs.renameSync(backup,root);
            throw error;
        }
    }finally{if(fs.existsSync(stage))try{fs.rmSync(stage,{recursive:true,force:true});}catch{}}
}
