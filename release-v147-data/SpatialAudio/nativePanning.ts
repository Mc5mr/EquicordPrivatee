/*
 * Equicord, a Discord client mod
 * Copyright (c) 2026 Mc5mr and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { MediaEngineStore, UserStore, VoiceStateStore } from "@webpack/common";

type Pan = { left: number; right: number; };
type Position = { x: number; y: number; };
type Connection = {
    context?: string;
    userId?: string;
    channelId?: string;
    destroyed?: boolean;
    connectionState?: string;
    localPans?: Record<string, Pan>;
    setLocalPan(userId: string, left: number, right: number): void;
};
type Saved = { before: Pan; last: Pan; owner: string; };
const changed = new Map<Connection, Map<string, Saved>>();
let error = "";
const bounded = (n: number) => Math.max(0, Math.min(1, n));
const valid = (p: Pan | undefined): p is Pan => !!p && Number.isFinite(p.left) && Number.isFinite(p.right);
const same = (a: Pan, b: Pan) => Math.abs(a.left - b.left) < 0.00001 && Math.abs(a.right - b.right) < 0.00001;

// Native Discord exposes per-user stereo gains, not the WebRTC AudioContext
// used by the original plugin. Apply only to the current account's voice
// connection. Never modify the microphone, user volumes or stream connections.
function connections(channelId: string): Connection[] {
    if (!IS_DISCORD_DESKTOP) return [];
    const owner = UserStore.getCurrentUser()?.id;
    if (!owner || VoiceStateStore.getVoiceStateForUser(owner)?.channelId !== channelId) return [];
    try {
        const engine = MediaEngineStore.getMediaEngine();
        if (!engine?.supports?.("VOICE_PANNING")) return [];
        return [...engine.connections].filter(c => c.context === "default" && c.userId === owner && !c.destroyed
            && (!c.connectionState || c.connectionState === "CONNECTED")
            && (!(c as Connection).channelId || (c as Connection).channelId === channelId)
            && typeof c.setLocalPan === "function");
    } catch { return []; }
}

export function nativeAvailable(channelId: string) { return connections(channelId).length > 0; }
export function nativeError() { return error; }

export function panForPosition(position: Position | undefined): Pan {
    const x = Math.max(-1, Math.min(1, ((position?.x ?? 150) - 150) / 150));
    const y = Math.max(-1, Math.min(1, ((position?.y ?? 150) - 150) / 150));
    const gain = 1 - 0.65 * Math.min(1, Math.hypot(x, y) / Math.SQRT2);
    return { left: gain * Math.sqrt(1 - Math.max(0, x)), right: gain * Math.sqrt(1 + Math.min(0, x)) };
}

function restore(connection: Connection, userId: string, saved: Saved) {
    if (connection.destroyed || connection.userId !== saved.owner) return;
    const current = connection.localPans?.[userId];
    // Leave a later pan change by the user/another plugin intact.
    if (valid(current) && !same(current, saved.last)) return;
    try { connection.setLocalPan(userId, saved.before.left, saved.before.right); }
    catch { error = "تعذّر استرجاع توزيع الصوت السابق. أعد الدخول للمكالمة."; }
}

export function clearNative() {
    for (const [connection, users] of changed) for (const [id, saved] of users) restore(connection, id, saved);
    changed.clear();
}

export function syncNative(channelId: string | undefined, enabled: boolean, positions: Map<string, Position>) {
    error = "";
    const active = channelId && enabled ? connections(channelId) : [];
    const self = UserStore.getCurrentUser()?.id;
    const users = new Set(channelId ? Object.keys(VoiceStateStore.getVoiceStatesForChannel(channelId)).filter(id => id !== self) : []);
    for (const [connection, previous] of changed) {
        for (const [id, saved] of previous) {
            if (active.includes(connection) && users.has(id)) continue;
            restore(connection, id, saved); previous.delete(id);
        }
        if (!previous.size) changed.delete(connection);
    }
    for (const connection of active) for (const id of users) {
        let previous = changed.get(connection);
        const current = connection.localPans?.[id];
        let saved = previous?.get(id);
        if (!saved) {
            const stored = valid(current) ? current : MediaEngineStore.getLocalPan(id);
            const before = valid(stored) ? { left: bounded(stored.left), right: bounded(stored.right) } : { left: 1, right: 1 };
            saved = { before, last: before, owner: self! };
        } else if (valid(current) && !same(current, saved.last)) {
            // A new baseline replaces the old one if another control changed it.
            saved.before = { left: bounded(current.left), right: bounded(current.right) };
        }
        const pan = panForPosition(positions.get(id));
        const next = { left: bounded(saved.before.left * pan.left), right: bounded(saved.before.right * pan.right) };
        if (previous?.has(id) && same(next, saved.last) && (!valid(current) || same(current, next))) continue;
        try {
            connection.setLocalPan(id, next.left, next.right);
            saved.last = next;
            previous ??= new Map(); previous.set(id, saved); changed.set(connection, previous);
        } catch { error = "محرك الصوت رفض توزيع صوت أحد المشاركين."; }
    }
}

export function nativeCount(channelId: string) {
    const current = connections(channelId);
    return new Set(current.flatMap(c => [...(changed.get(c)?.keys() ?? [])])).size;
}
