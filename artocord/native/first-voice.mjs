/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {stageVoice,voiceStatus,voiceMatches} from './voice-install.mjs';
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
        // Persist just the user's choice in the version-independent profile.
        // Flush before the atomic rename so a completed save does not merely
        // depend on a pending write in the process's filesystem cache.
        const fd=fs.openSync(tmp,'wx',0o600);
        try {
            fs.writeFileSync(fd,JSON.stringify({choice,revision:2}));
            fs.fsyncSync(fd);
        } finally {fs.closeSync(fd);}
        fs.renameSync(tmp,file);
        if(voicePreference(profile)!==choice)throw Error('تعذّر التحقق من حفظ اختيار الصوت.');
    } finally {try{fs.unlinkSync(tmp);}catch{}}
}
// A separately labelled PURIFY installation is a local choice. Stock updates
// never opt in. A later Restore is sticky, even with the PURIFY installer.
export function selectEdition(profile,edition){
    if(edition!=='purify')return;
    const file=preference(profile);
    if(fs.existsSync(file)){
        const choice=voicePreference(profile);
        if(!choice)throw Error('ملف اختيار الصوت غير مقروء. ما غيّرنا ملفات الصوت.');
        // Upgrade the preference format, not the user's decision. A legacy
        // explicit Stock choice must not become PURIFY when reinstalling.
        if(JSON.parse(fs.readFileSync(file,'utf8')).revision!==2)setVoicePreference(profile,choice);
        return;
    }
    setVoicePreference(profile,'purify');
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
    if(!explicit&&result?.action==='revert'&&result.status==='completed'&&!choice)return;
    if(!backup&&fs.existsSync(join(modules,name,'.artocord-original')))return;
    if (!choice && ask) {
        const enable=await ask();
        if(typeof enable!=='boolean')return;
        choice=enable?'purify':'stock';
        setVoicePreference(profile,choice);
    }
    if(choice!=='purify'||voiceMatches(voice,files))return;
    stageVoice(root,voice,backup?'refresh':'patch',source(),files);
}
