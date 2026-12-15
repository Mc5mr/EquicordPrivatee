/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {join,basename} from 'node:path';
import {stageVoice,voiceStatus} from './voice-install.mjs';

// Only in a licensed launcher, before Discord starts. Activation records, other
// editions of Discord and any external voice installation stay out of scope.
export async function firstVoice({root,host,profile,ask,source,files}) {
 const choice=join(profile,'kyvecord-voice-choice.json');
 if(fs.existsSync(choice)||fs.existsSync(join(root,'artocord-voice-pending.json'))||
    !/^app-\d+\.\d+\.\d+$/.test(basename(host))||host!==join(root,basename(host)))return;
 const modules=join(host,'modules');
 if(!fs.existsSync(modules))return;
 const name=fs.readdirSync(modules).filter(n=>/^discord_voice(?:-\d+)?$/.test(n))
   .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0];
 if(!name)return;
 const voice=join(modules,name,'discord_voice');
 if(!fs.existsSync(join(voice,'discord_voice.node'))||!fs.existsSync(join(voice,'index.js')))return;
 const {backup,result}=voiceStatus(root,voice);
 if(backup||result||fs.existsSync(join(modules,name,'.artocord-original')))return;
 fs.mkdirSync(profile,{recursive:true});
 const enable=await ask();
 if(enable!==true&&enable!==false)return;
 fs.writeFileSync(choice,JSON.stringify({choice:enable?'purify':'stock'}),{flag:'wx'});
 if(enable)stageVoice(root,voice,'patch',source(),files);
}
