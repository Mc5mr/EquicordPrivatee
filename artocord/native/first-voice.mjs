/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {stageVoice,voiceStatus} from './voice-install.mjs';
const preference = profile => join(profile,'kyvecord-voice-choice.json');
export function voicePreference(profile) {
    try {
        const path=preference(profile), st=fs.lstatSync(path);
        if (!st.isFile() || st.size>4096) return;
        const {choice}=JSON.parse(fs.readFileSync(path,'utf8'));
        if (choice==='purify'||choice==='stock') return choice;
    } catch {}
}
export function setVoicePreference(profile,choice) {
    if (!['purify','stock'].includes(choice)) throw Error('Invalid audio preference');
    fs.mkdirSync(profile,{recursive:true});
    const file=preference(profile),tmp=file+'.'+randomUUID()+'.tmp';
    try {
        fs.writeFileSync(tmp,JSON.stringify({choice}),{flag:'wx'});
        fs.renameSync(tmp,file);
    } finally {try{fs.unlinkSync(tmp);}catch{}}
}
// Only apply a local choice in the managed copy before opening the voice DLL.
export async function firstVoice({root,host,profile,ask,source,files,explicit=false}) {
    let choice=voicePreference(profile);
    if (explicit) {setVoicePreference(profile,'purify');choice='purify';}
    if(choice==='stock'||(!choice&&!ask)||fs.existsSync(join(root,'artocord-voice-pending.json'))||
        !/^app-\d+\.\d+\.\d+$/.test(basename(host))||host!==join(root,basename(host)))return;
    const modules=join(host,'modules');
    if(!fs.existsSync(modules))return;
    const name=fs.readdirSync(modules).filter(n=>/^discord_voice(?:-\d+)?$/.test(n))
        .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0];
    if(!name)return;
    const voice=join(modules,name,'discord_voice');
    if(!fs.existsSync(join(voice,'discord_voice.node'))||!fs.existsSync(join(voice,'index.js')))return;
    const {backup,result}=voiceStatus(root,voice);
    if(backup||(!explicit&&result)||fs.existsSync(join(modules,name,'.artocord-original')))return;
    if (!choice && ask) {
        const enable=await ask();
        if(typeof enable!=='boolean')return;
        choice=enable?'purify':'stock';
        setVoicePreference(profile,choice);
    }
    if(choice==='purify')stageVoice(root,voice,'patch',source(),files);
}
