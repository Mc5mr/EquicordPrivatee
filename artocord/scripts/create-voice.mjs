import fs from 'node:fs';
const directory='plugins/FakeVoiceCore.discordDesktop';fs.mkdirSync(directory,{recursive:true});
const original=fs.readFileSync('../src/userplugins/FakeVoiceCore.discordDesktop/index.tsx','utf8');
const icons=original.slice(original.indexOf('export function ModeIcon'),original.indexOf('export default definePlugin'));
const head=`/* Copyright (c) 2026 Mc5mr and Vencord contributors. SPDX-License-Identifier: GPL-3.0-or-later */
import { UserAreaButton } from "@api/UserArea";
import { classNameFactory } from "@utils/css";
import { classes } from "@utils/misc";
import definePlugin from "@utils/types";
import { FluxDispatcher, MediaEngineStore, React, SelectedChannelStore, showToast, Toasts, UserStore, VoiceActions, VoiceStateStore } from "@webpack/common";
import { createLocalVoiceController } from "./controller";
export type Mode = "mute" | "deaf" | "both" | "camera";
type Modes = Record<Mode, boolean>;
const empty = (): Modes => ({mute:false,deaf:false,both:false,camera:false});
let modes=empty(),running=false;
const listeners=new Set<()=>void>();
const cl=classNameFactory("vc-mc5mr-voice-");
const getModes=()=>modes;
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
function read(){const state=VoiceStateStore.getVoiceStateForUser(UserStore.getCurrentUser()?.id??"");return{channel:SelectedChannelStore.getVoiceChannelId(),serverMute:!!state?.mute,serverDeaf:!!state?.deaf,selfMute:!!MediaEngineStore.isMute(),selfDeaf:!!MediaEngineStore.isDeaf(),video:!!MediaEngineStore.isVideoEnabled()};}
function sync(){const s=read(),next=running?{mute:s.selfMute,deaf:s.selfDeaf,both:s.selfMute&&s.selfDeaf,camera:s.video}:empty();if(Object.keys(next).every(k=>next[k as Mode]===modes[k as Mode]))return;modes=next;for(const fn of listeners)fn();}
const defer=()=>FluxDispatcher.wait(sync);
const controller=createLocalVoiceController({read,mute:()=>VoiceActions.toggleSelfMute(),deaf:()=>VoiceActions.toggleSelfDeaf(),video:()=>{const action=(VoiceActions as any).toggleSelfVideo;if(typeof action!=="function")throw Error("تحكم الكاميرا غير متاح.");return action();},notice:message=>showToast(message,Toasts.Type.FAILURE)});
export function setMode(mode:Mode,enabled:boolean){if(!running)return;try{controller.setMode(mode,enabled);defer();}catch{showToast("تعذر تغيير الحالة المحلية. لم يتغير ميوت المشرف.",Toasts.Type.FAILURE);}}
`;
const tail=`export default definePlugin({name:"FakeVoiceCore",description:"Local microphone, deafen and camera controls respecting server moderation.",authors:[{name:"Mc5mr",id:523157034141745153n}],hidden:true,start(){running=true;MediaEngineStore.addChangeListener(defer);FluxDispatcher.subscribe("VOICE_STATE_UPDATES",defer);sync();},stop(){running=false;MediaEngineStore.removeChangeListener(defer);FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES",defer);sync();}});\n`;
fs.writeFileSync(directory+'/index.tsx',head+icons+tail);
