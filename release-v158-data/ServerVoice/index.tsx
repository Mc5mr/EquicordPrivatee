/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import "./style.css";
import { HeaderBarButton } from "@api/HeaderBar";
import { showNotification } from "@api/Notifications";
import definePlugin from "@utils/types";
import { ChannelStore, FluxDispatcher, MediaEngineStore, PermissionStore, PermissionsBits, React, RestAPI, RTCConnectionStore, UserStore, VoiceStateStore } from "@webpack/common";
import { ServerVoiceExperiment } from "./runtime";
import type { Connection, Kind, Scope, Snapshot } from "./runtime";

let probing = false;
const needsNative = () => probing || Object.values(experiment.modes).some(m => m.requested || m.owned);
function read(): Snapshot | undefined {
    try {
    const account = UserStore.getCurrentUser()?.id; if (!account) return;
    const state = VoiceStateStore.getVoiceStateForUser(account); if (!state?.channelId) return;
    const channel = ChannelStore.getChannel(state.channelId);
    if (!channel?.guild_id || channel.type !== 2) return;
    const rtc = RTCConnectionStore.getRTCConnection();
    const correctRTC = RTCConnectionStore.getChannelId() === channel.id && RTCConnectionStore.getGuildId() === channel.guild_id;
    let connection: Connection | undefined;
    if (needsNative() && correctRTC && rtc) {
        const direct = rtc._connection;
        if (direct?.context === "default" && direct.userId === account && !direct.destroyed) connection = direct;
        else if (typeof rtc._mediaEngineConnectionId === "string") {
            const list = (MediaEngineStore.getMediaEngine() as any).connections;
            if (list && typeof list[Symbol.iterator] === "function") for (const c of list) if (c?.mediaEngineConnectionId === rtc._mediaEngineConnectionId && c.context === "default" && c.userId === account && !c.destroyed) { connection = c; break; }
        }
    }
    return { account, guild: channel.guild_id, channel: channel.id,
        canMute: PermissionStore.can(PermissionsBits.MUTE_MEMBERS, channel), canDeaf: PermissionStore.can(PermissionsBits.DEAFEN_MEMBERS, channel),
        serverMute: !!state.mute, serverDeaf: !!state.deaf, selfMute: !!state.selfMute, selfDeaf: !!state.selfDeaf,
        inputBlocked: !!(MediaEngineStore.isSelfMutedTemporarily?.("default") || MediaEngineStore.isHardwareMute?.("default") || MediaEngineStore.getInputDeviceOSMuted?.()),
        voiceActivity: MediaEngineStore.getMode("default") === "VOICE_ACTIVITY", connected: correctRTC && RTCConnectionStore.getState() === "RTC_CONNECTED", connection,
        playback: needsNative() ? Object.values(VoiceStateStore.getVoiceStatesForChannel(channel.id)).filter(s => s.userId !== account).slice(0, 500).map(s => ({ id: s.userId, muted: MediaEngineStore.isLocalMute(s.userId, "default") })) : [] };
    } catch { return; }
}
async function patch(scope: Scope, body: { mute?: boolean; deaf?: boolean; }) {
    const current = read();
    if (!current || current.account !== scope.account || current.guild !== scope.guild || current.channel !== scope.channel
        || (body.mute !== undefined && !current.canMute) || (body.deaf !== undefined && !current.canDeaf)) throw { status: 403 };
    const request = { url: `/guilds/${scope.guild}/members/${scope.account}`, body, rejectWithError: true };
    await RestAPI.patch(request);
}
const notice = (message: string) => { void showNotification({ title: "Mc5mr · حالة السيرفر", body: message, noPersist: true }).catch(() => {}); };
const experiment = new ServerVoiceExperiment({ read, patch, notice });
let revision = 0, signature = "";
const listeners = new Set<() => void>();
const emit = () => { ++revision; for (const cb of listeners) cb(); };
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const version = () => revision;
let unsubscribe: (() => void) | undefined;
const sync = () => {
    experiment.sync();
    const s = read();
    const next = JSON.stringify(s && [s.account, s.guild, s.channel, s.canMute, s.canDeaf, s.serverMute, s.serverDeaf, s.connected, s.voiceActivity]);
    if (next !== signature) { signature = next; emit(); }
};
async function toggle(kind: Kind) { probing = true; try { await experiment.toggle(kind); } finally { probing = false; sync(); } }
const Microphone = (props: any) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" {...props}><path d="M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0V4Zm-3 7v1a6 6 0 0 0 12 0v-1M12 18v4M8 22h8M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
const Headphones = (props: any) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" {...props}><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 13H2v7h5v-7H4Zm16 0h2v7h-5v-7h3ZM3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
function Controls({ details = false }: { details?: boolean; }) {
    React.useSyncExternalStore(subscribe, version);
    if (!experiment.enabled) return details ? <p dir="rtl">فعّل الإضافة لإظهار زرّي تجربة السيرفر ميوت والدفن.</p> : null;
    const state = read();
    const visible = state && (state.canMute || state.canDeaf) || Object.values(experiment.modes).some(m => m.owned || m.requested);
    if (!visible && !details) return null;
    return <div className={details ? "msv-details" : "msv-buttons"} dir={details ? "rtl" : undefined}>
        {details && <p>تجربة على حسابك فقط: الزر يغيّر حالة السيرفر فعليًا، ثم يحاول إبقاء الصوت المحلي شغالًا. استمرار الصوت عند الطرف الثاني غير مُثبت. الميوت والدفن العاديان يبقيان محترمَين. أوقف الزرين قبل مغادرة الروم؛ إذا تعذر إلغاء حالة السيرفر، ألغِها يدويًا.</p>}
        {(["mute", "deaf"] as Kind[]).map(kind => {
            const mode = experiment.modes[kind], permission = state && (kind === "mute" ? state.canMute : state.canDeaf);
            if (!permission && !mode.owned && !mode.requested && !details) return null;
            const title = (kind === "mute" ? "فيك سيرفر ميوت" : "فيك سيرفر دفن") + " · تجريبي";
            const note = mode.message || (!permission ? "تحتاج صلاحية في الروم الحالي" : "يغيّر حالتك في السيرفر ويحاول استعادة الصوت المحلي");
            return <span key={kind} className={"msv-control " + mode.phase} data-mode={kind}>
                <HeaderBarButton icon={kind === "mute" ? Microphone : Headphones} tooltip={title + " — " + note} aria-label={title} selected={mode.requested || mode.owned} onClick={() => { void toggle(kind).then(() => { const m = experiment.modes[kind]; if (m.phase === "error" && m.message) notice(m.message); }); }} />
                {details && <span>{title} — {note}</span>}
            </span>;
        })}
    </div>;
}
export default definePlugin({ name: "Mc5mrServerVoiceLab", description: "Experimental self-only server mute/deafen status with scoped local audio restoration. Remote audio has not been verified.", authors: [{ name: "Mc5mr", id: 523157034141745153n }], enabledByDefault: true, dependencies: ["HeaderBarAPI"],
    headerBarButton: { icon: Microphone, priority: 1195, location: "headerbar", render: () => <Controls /> },
    settingsAboutComponent: () => <Controls details />,
    start() { unsubscribe = experiment.subscribe(emit); experiment.start(); sync(); for (const store of [UserStore, PermissionStore, RTCConnectionStore, MediaEngineStore]) store.addChangeListener(sync); FluxDispatcher.subscribe("VOICE_STATE_UPDATES", sync); },
    async stop() { for (const store of [UserStore, PermissionStore, RTCConnectionStore, MediaEngineStore]) store.removeChangeListener(sync); FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES", sync); await experiment.stop(); unsubscribe?.(); unsubscribe = undefined; signature = ""; emit(); }
});

