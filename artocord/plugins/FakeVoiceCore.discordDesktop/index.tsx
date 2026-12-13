/* Copyright (c) 2026 Mc5mr and Vencord contributors. SPDX-License-Identifier: GPL-3.0-or-later */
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
export function ModeIcon({ className, mode }: { className?: string; mode: Mode; }) {
    return <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {mode === "camera" ? <><rect x="3" y="6" width="13" height="12" rx="2" fill="currentColor" /><path d="m17 10 5-3v10l-5-3Z" fill="currentColor" /></> : mode === "mute" ? <><rect x="9" y="2" width="6" height="13" rx="3" stroke="currentColor" strokeWidth="1.8" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></> : <><path d="M3 14v-3a9 9 0 0 1 18 0v3" stroke="currentColor" strokeWidth={mode === "both" ? "3" : "1.8"} strokeLinecap="round" /><rect x="2" y="12" width="5" height="8" rx="2" fill={mode === "both" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" /><rect x="17" y="12" width="5" height="8" rx="2" fill={mode === "both" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" />{mode === "both" && <path d="M19 19v1a2 2 0 0 1-2 2h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}</>}
    </svg>;
}

export function ModeButton({ mode, label, dock = false, disabled = false, className = "" }: { mode: Mode; label: string; dock?: boolean; disabled?: boolean; className?: string; }) {
    const state = React.useSyncExternalStore(subscribe, getModes);
    return <UserAreaButton className={classes(cl(dock ? "cell" : "original", { active: state[mode] }), className)} disabled={disabled} icon={<ModeIcon mode={mode} />} tooltipText={disabled ? `فعّل بلوقن ${label} من الإعدادات` : `${label}: ${state[mode] ? "تشغيل" : "إيقاف"}`} role="switch" aria-label={label} aria-checked={state[mode]} orangeGlow={!dock && state[mode]} onClick={() => { if (!disabled) setMode(mode, !state[mode]); }} />;
}

export default definePlugin({name:"FakeVoiceCore",description:"Local microphone, deafen and camera controls respecting server moderation.",authors:[{name:"Mc5mr",id:523157034141745153n}],hidden:true,start(){running=true;MediaEngineStore.addChangeListener(defer);FluxDispatcher.subscribe("VOICE_STATE_UPDATES",defer);sync();},stop(){running=false;MediaEngineStore.removeChangeListener(defer);FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES",defer);sync();}});
