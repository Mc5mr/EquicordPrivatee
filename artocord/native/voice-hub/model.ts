/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export type Member = { id: string; name: string; avatar: string; friend: boolean; muted: boolean; deafened: boolean; live: boolean; camera: boolean; offlineInVoice?: boolean; voiceSignal?: "deaf" | "mute"; };
export type Room = { id: string; guildId: string; guild: string; name: string; members: Member[]; joinable: boolean; full: boolean; limit: number; current: boolean; stage: boolean; };
export type Preferences = { favorites: string[]; watched: string[]; notes: Record<string, string>; hideNames: boolean; compact: boolean; confirmJoin: boolean; };
export type Entry = { id: number; at: number; userId: string; from?: string; to?: string; };
export const defaults = (): Preferences => ({ favorites: [], watched: [], notes: {}, hideNames: false, compact: false, confirmJoin: false });
const ids = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === "string" && /^\d{17,20}$/.test(x)))].slice(0, 500) : [];
export function normalize(value: Partial<Preferences> | undefined): Preferences {
    const notes: Record<string, string> = {};
    if (value?.notes && typeof value.notes === "object") for (const [id, note] of Object.entries(value.notes).slice(0, 500)) if (/^\d{17,20}$/.test(id) && typeof note === "string") notes[id] = note.slice(0, 200);
    return { favorites: ids(value?.favorites), watched: ids(value?.watched), notes, hideNames: value?.hideNames === true, compact: value?.compact === true, confirmJoin: value?.confirmJoin === true };
}
export function locations(rooms: Room[]) {
    const result = new Map<string, string>();
    for (const room of rooms) for (const member of room.members) if (member.friend) result.set(member.id, room.id);
    return result;
}
export function transitions(before: Map<string, string>, after: Map<string, string>) {
    const result: Array<{ userId: string; from?: string; to?: string; }> = [];
    for (const userId of new Set([...before.keys(), ...after.keys()])) if (before.get(userId) !== after.get(userId)) result.push({ userId, from: before.get(userId), to: after.get(userId) });
    return result;
}
export function filterRooms(rooms: Room[], prefs: Preferences, filter: { tab: string; query: string; guild: string; joinable: boolean; live: boolean; sort: string; }) {
    const query = filter.query.trim().toLocaleLowerCase();
    const result = rooms.filter(room => {
        if (filter.tab === "signals" && !room.members.some(m => m.offlineInVoice || m.voiceSignal)) return false;
        if (filter.tab === "friends" && !room.members.some(m => m.friend)) return false;
        if (filter.tab === "favorites" && !prefs.favorites.includes(room.id)) return false;
        if (filter.tab === "quiet" && (room.members.length || !room.joinable || room.stage)) return false;
        if (filter.guild && room.guildId !== filter.guild) return false;
        if (filter.joinable && !room.joinable) return false;
        if (filter.live && !room.members.some(m => m.live)) return false;
        // Privacy mode also prevents searching against names hidden on screen.
        const haystack = prefs.hideNames ? [room.name, room.guild, prefs.notes[room.id] ?? ""] : [room.name, room.guild, prefs.notes[room.id] ?? "", ...room.members.map(m => m.name)];
        return !query || haystack.some(text => text.toLocaleLowerCase().includes(query));
    });
    return result.sort((a, b) => Number(prefs.favorites.includes(b.id)) - Number(prefs.favorites.includes(a.id))
        || (filter.sort === "people" ? b.members.length - a.members.length : filter.sort === "name" ? 0 : b.members.filter(m => m.friend).length - a.members.filter(m => m.friend).length)
        || a.guild.localeCompare(b.guild) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
