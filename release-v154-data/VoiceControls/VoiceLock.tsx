/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { UserAreaButton } from "@api/UserArea";
import { Button } from "@components/Button";
import definePlugin from "@utils/types";
import type { VoiceState } from "@vencord/discord-types";
import { findByPropsLazy } from "@webpack";
import { ChannelStore, PermissionsBits, PermissionStore, React, showToast, Toasts, UserStore, VoiceStateStore } from "@webpack/common";

import { Panel } from "../NightcordUI.discordDesktop/ui";

const actions = findByPropsLazy("selectVoiceChannel") as { selectVoiceChannel(id: string): void | Promise<void>; };
const listeners = new Set<() => void>();
let locked: string | null = null;
let pending: ReturnType<typeof setTimeout> | undefined;
let attempts: number[] = [];
let running = false;
let lockOwner: string | undefined;
let attempt: object | undefined;
let retryUntil = 0;
let deadline: ReturnType<typeof setTimeout> | undefined;

function publish() { listeners.forEach(listener => listener()); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function LockIcon({ className }: { className?: string; }) {
    return <svg className={className} width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m5.6 5.6 12.8 12.8" stroke="currentColor" strokeWidth="2" /></svg>;
}

function stopLock() {
    locked = null; lockOwner = undefined; attempt = undefined;
    if (deadline) clearTimeout(deadline); deadline = undefined;
    attempts = [];
    if (pending) clearTimeout(pending);
    pending = undefined;
    publish();
}

function toggle() {
    if (locked) return stopLock();
    const me = UserStore.getCurrentUser();
    lockOwner = me?.id; attempts = [];
    locked = me ? VoiceStateStore.getVoiceStateForUser(me.id)?.channelId ?? null : null;
    if (locked) {
        const follow = Vencord.Plugins.plugins.FollowList;
        if (follow && "pauseFollow" in follow && typeof follow.pauseFollow === "function") follow.pauseFollow();
    }
    if (!locked) showToast("ادخل روم صوت أولًا.", Toasts.Type.FAILURE);
    publish();
}

function LockButton() {
    const channelId = React.useSyncExternalStore(subscribe, () => locked);
    return <UserAreaButton className="vc-nc-user-button" icon={<LockIcon />} tooltipText={channelId ? "إلغاء تثبيت الروم" : "تثبيت الروم الحالي"} aria-checked={!!channelId} role="switch" onClick={toggle} />;
}

function confirmed() {
    attempts = []; attempt = undefined;
    if (deadline) clearTimeout(deadline); deadline = undefined;
    if (pending) clearTimeout(pending); pending = undefined;
}
function failedJoin(token: object) {
    if (attempt !== token) return;
    attempt = undefined; if (deadline) clearTimeout(deadline); deadline = undefined;
    attempts = attempts.filter(time => Date.now() - time < 60000); attempts.push(Date.now());
    if (attempts.length >= 3) { stopLock(); showToast("لم يؤكد ديسكورد الدخول بعد محاولات متتالية. توقف التثبيت؛ تحقّق من الروم والصلاحيات.", Toasts.Type.FAILURE); return; }
    pending = setTimeout(() => void returnToRoom(), 1500 * 2 ** (attempts.length - 1));
}
async function returnToRoom() {
    pending = undefined;
    const me = UserStore.getCurrentUser(), destination = locked ? ChannelStore.getChannel(locked) : undefined;
    if (!running || !locked || attempt) return;
    if (!me || me.id !== lockOwner) return stopLock();
    if (Date.now() < retryUntil) { pending = setTimeout(() => void returnToRoom(), Math.min(retryUntil - Date.now(), 2_147_000_000)); return; }
    if (VoiceStateStore.getVoiceStateForUser(me.id)?.channelId === locked) return confirmed();
    if (!destination || (destination.guild_id && (!PermissionStore.can(PermissionsBits.CONNECT, destination) || !PermissionStore.can(PermissionsBits.VIEW_CHANNEL, destination)))) return stopLock();
    if (destination.userLimit > 0 && Object.keys(VoiceStateStore.getVoiceStatesForChannel(destination.id)).length >= destination.userLimit && !PermissionStore.can(PermissionsBits.MOVE_MEMBERS, destination)) return;
    const token = attempt = {}, target = locked;
    deadline = setTimeout(() => failedJoin(token), 8000);
    try { await actions.selectVoiceChannel(target); if (attempt === token && VoiceStateStore.getVoiceStateForUser(me.id)?.channelId === target) confirmed(); }
    catch (error) {
        if (attempt !== token || !running || locked !== target) return;
        const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
        if (status === 429) {
            attempt = undefined; if (deadline) clearTimeout(deadline); deadline = undefined;
            const seconds = error && typeof error === "object" && "body" in error ? Number((error.body as any)?.retry_after) : 1;
            const until = retryUntil = Math.max(retryUntil, Date.now() + (Number.isFinite(seconds) && seconds >= 0 ? Math.max(1000, Math.ceil(seconds * 1000)) : 1000));
            const wake = () => { if (!running || locked !== target || UserStore.getCurrentUser()?.id !== lockOwner) return; const remaining = until - Date.now(); if (remaining > 0) { pending = setTimeout(wake, Math.min(remaining, 2_147_000_000)); return; } void returnToRoom(); };
            pending = setTimeout(wake, Math.min(until - Date.now(), 2_147_000_000));
        } else if (status === 401 || status === 403) { stopLock(); showToast("توقّف التثبيت بعد رفض الدخول؛ راجع الصلاحيات.", Toasts.Type.FAILURE); }
        else failedJoin(token);
    }
}

export default definePlugin({
    name: "VoiceLock",
    description: "Pin your current voice room and try to return after disconnection or a move.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }],
    dependencies: ["NightcordUI"],
    tags: ["Utility", "Voice"],
    userAreaButton: { priority: -20, icon: LockIcon, render: LockButton },
    stopRoomLock: stopLock,
    settingsAboutComponent: () => <Panel><p>يحاول العودة للروم بعد الفصل أو النقل، ويتوقف عند فقد صلاحية الدخول أو تكرار فشل الدخول دون تأكيد. الرجوع الناجح يعيد تسليح التثبيت. تفعيل التثبيت يوقف الفولو مؤقتًا؛ بدء الفولو يلغي التثبيت.</p><Button onClick={toggle}>تفعيل / إلغاء تثبيت الروم</Button></Panel>,
    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[]; }) {
            if (!locked) return;
            if (lockOwner !== UserStore.getCurrentUser()?.id) return stopLock();
            const mine = voiceStates.find(state => state.userId === UserStore.getCurrentUser()?.id);
            if (!mine) return;
            if (mine.channelId === locked) {
                confirmed();
            } else if (!pending && !attempt) pending = setTimeout(() => void returnToRoom(), 250);
        },
        LOGOUT: stopLock
    },
    start() { running = true; },
    stop() { running = false; stopLock(); }
});

