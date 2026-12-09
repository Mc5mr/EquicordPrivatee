/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import definePlugin from "@utils/types";
import { ChannelStore, FluxDispatcher, PermissionStore, PermissionsBits, React, RestAPI, UserStore, VoiceStateStore } from "@webpack/common";
import { Controller, Kind, Scope } from "./controller";
function read(): Scope | undefined {
    const account = UserStore.getCurrentUser()?.id;
    const state = account && VoiceStateStore.getVoiceStateForUser(account);
    const channel = state?.channelId && ChannelStore.getChannel(state.channelId);
    if (!account || !channel?.guild_id || channel.type !== 2) return;
    return { account, guild: channel.guild_id, channel: channel.id, mute: !!state.mute, deaf: !!state.deaf,
        canMute: PermissionStore.can(PermissionsBits.MUTE_MEMBERS, channel), canDeaf: PermissionStore.can(PermissionsBits.DEAFEN_MEMBERS, channel) };
}
const control = new Controller({ read, now: () => Date.now(), async patch(scope, kind, value) {
    const s = read();
    if (!s || s.account !== scope.account || s.guild !== scope.guild || s.channel !== scope.channel || !(kind === "mute" ? s.canMute : s.canDeaf)) throw { status: 403 };
    await RestAPI.patch({ url: `/guilds/${s.guild}/members/${s.account}`, body: { [kind]: value }, rejectWithError: true });
} });
const sync = () => FluxDispatcher.wait(() => control.sync());
function Buttons({ details = false }: { details?: boolean }) {
    React.useSyncExternalStore(control.subscribe, control.snapshot, control.snapshot);
    if (!control.enabled) return null;
    const s = read();
    if (!s && !details) return null;
    return <div className="mc5mr-server-voice" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {(["mute", "deaf"] as Kind[]).map(kind => {
            const title = kind === "mute" ? "سيرفر ميوت" : "سيرفر دفن";
            const allowed = s && (kind === "mute" ? s.canMute : s.canDeaf);
            const active = !!s?.[kind];
            const tooltip = control.message || (allowed ? title : "تحتاج صلاحية " + (kind === "mute" ? "Mute Members" : "Deafen Members"));
            return <button key={kind} type="button" title={tooltip} aria-label={title} aria-pressed={active} disabled={!allowed || control.busy || !!control.pending}
                onClick={() => void control.toggle(kind)} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, background: "transparent", border: 0, padding: 3, color: active ? "#f04747" : "var(--interactive-normal)", cursor: allowed ? "pointer" : "not-allowed", opacity: allowed ? 1 : .45 }}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d={kind === "mute" ? "M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0V4Zm-3 7v1a6 6 0 0 0 12 0v-1M12 18v4M8 22h8" : "M4 14v-2a8 8 0 0 1 16 0v2M4 13H2v7h5v-7H4Zm16 0h2v7h-5v-7h3Z"} />
                    {active && <path d="M3 3l18 18" />}
                </svg>
            </button>;
        })}
        {details && <span dir="rtl">{control.message || "الزرّان يغيران ميوت ودفن السيرفر الحقيقيين لحسابك حسب صلاحياتك؛ الأحمر يتبع حالة السيرفر المؤكدة. كتم الصوت يعمل وفق Discord."}</span>}
    </div>;
}
export default definePlugin({
    name: "Mc5mrServerVoiceLab", description: "Two permission-checked header buttons for your real server mute/deafen. Red follows confirmed server state.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }], enabledByDefault: true, dependencies: ["HeaderBarAPI"],
    headerBarButton: { icon: () => null, priority: 1195, location: "headerbar", render: () => <Buttons /> },
    settingsAboutComponent: () => <Buttons details />,
    start() { control.start(); for (const store of [UserStore, PermissionStore]) store.addChangeListener(sync); FluxDispatcher.subscribe("VOICE_STATE_UPDATES", sync); },
    stop() { for (const store of [UserStore, PermissionStore]) store.removeChangeListener(sync); FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES", sync); control.stop(); }
});
