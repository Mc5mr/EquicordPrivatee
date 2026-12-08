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
    localVolumes?: Record<string, number>;
    getLocalVolume?(userId: string): number;
    setLocalVolume?(userId: string, volume: number): void;
    setLocalPan(userId: string, left: number, right: number): void;
};
type Saved = { before: Pan; last: Pan; owner: string; };
type SavedVolume = { before: number; last: number; owner: string; };
const changed = new Map<Connection, Map<string, Saved>>();
const volumes = new Map<Connection, Map<string, SavedVolume>>();
let error = "";
const bounded = (n: number) => Math.max(0, Math.min(1, n));
const valid = (p: Pan | undefined): p is Pan => !!p && Number.isFinite(p.left) && Number.isFinite(p.right);
const same = (a: Pan, b: Pan) => Math.abs(a.left - b.left) < 0.00001 && Math.abs(a.right - b.right) < 0.00001;

// Native Discord exposes per-user stereo gains, not the WebRTC AudioContext
// used by the original plugin. Apply only to the current account's voice
// connection. Distance uses per-connection volume, never the saved global user
// volumes. Microphone, local mute/deafen and stream connections remain untouched.
function connections(channelId: string): Connection[] {
    if (!IS_DISCORD_DESKTOP) return [];
    const owner = UserStore.getCurrentUser()?.id;
    if (!owner || VoiceStateStore.getVoiceStateForUser(owner)?.channelId !== channelId) return [];
    try {
        const engine = MediaEngineStore.getMediaEngine();
        if (!engine) return [];
        return [...engine.connections].filter(c => c.context === "default" && c.userId === owner && !c.destroyed
            && (!c.connectionState || c.connectionState === "CONNECTED")
            && (!(c as Connection).channelId || (c as Connection).channelId === channelId)
            && typeof c.setLocalVolume === "function");
    } catch { return []; }
}

export function nativeAvailable(channelId: string) { return connections(channelId).length > 0; }
export function nativeError() { return error; }
export function nativePanSupported() {
    try { return !!IS_DISCORD_DESKTOP && !!MediaEngineStore.getMediaEngine()?.supports?.("VOICE_PANNING"); }
    catch { return false; }
}
export function distanceGain(position: Position | undefined): number {
    const x = Math.max(-1, Math.min(1, ((position?.x ?? 150) - 150) / 150));
    const y = Math.max(-1, Math.min(1, ((position?.y ?? 150) - 150) / 150));
    return 1 - 0.65 * Math.min(1, Math.hypot(x, y) / Math.SQRT2);
}

export function panForPosition(position: Position | undefined): Pan {
    const x = Math.max(-1, Math.min(1, ((position?.x ?? 150) - 150) / 150));
    return { left: Math.sqrt(1 - Math.max(0, x)), right: Math.sqrt(1 + Math.min(0, x)) };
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
    for (const [connection, users] of volumes) for (const [id, saved] of users) restoreVolume(connection, id, saved);
    volumes.clear();
}

function currentVolume(connection: Connection, id: string) {
    const value = connection.localVolumes?.[id] ?? connection.getLocalVolume?.(id);
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function restoreVolume(connection: Connection, id: string, saved: SavedVolume) {
    if (connection.destroyed || connection.userId !== saved.owner) return;
    const current = currentVolume(connection, id);
    if (current != null && Math.abs(current - saved.last) > 0.00001) return;
    try { connection.setLocalVolume?.(id, saved.before); }
    catch { error = "تعذّر استرجاع مستوى الصوت. أعد الدخول للمكالمة."; }
}

export function syncNative(channelId: string | undefined, enabled: boolean, positions: Map<string, Position>) {
    error = "";
    const active = channelId && enabled ? connections(channelId) : [];
    const self = UserStore.getCurrentUser()?.id;
    const users = new Set(channelId ? Object.keys(VoiceStateStore.getVoiceStatesForChannel(channelId)).filter(id => id !== self) : []);
    for (const [connection, previous] of volumes) {
        for (const [id, saved] of previous) {
            if (active.includes(connection) && users.has(id)) continue;
            restoreVolume(connection, id, saved); previous.delete(id);
        }
        if (!previous.size) volumes.delete(connection);
    }
    for (const connection of active) for (const id of users) {
        let previous = volumes.get(connection);
        const current = currentVolume(connection, id);
        let saved = previous?.get(id);
        if (!saved) {
            const before = current ?? MediaEngineStore.getLocalVolume(id);
            if (!Number.isFinite(before) || before < 0 || before > 200) continue;
            saved = { before, last: before, owner: self! };
        } else if (current != null && Math.abs(current - saved.last) > 0.00001) saved.before = current;
        const next = saved.before * distanceGain(positions.get(id));
        if (previous?.has(id) && Math.abs(next - saved.last) < 0.00001) continue;
        try {
            connection.setLocalVolume!(id, next);
            saved.last = next;
            previous ??= new Map(); previous.set(id, saved); volumes.set(connection, previous);
        } catch { error = "محرك الصوت رفض تغيير المسافة لأحد المشاركين."; }
    }
    for (const [connection, previous] of changed) {
        for (const [id, saved] of previous) {
            if (active.includes(connection) && users.has(id) && nativePanSupported()) continue;
            restore(connection, id, saved); previous.delete(id);
        }
        if (!previous.size) changed.delete(connection);
    }
    for (const connection of nativePanSupported() ? active : []) for (const id of users) {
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
    return new Set(current.flatMap(c => [...(volumes.get(c)?.keys() ?? [])])).size;
}

