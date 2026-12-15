/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { ChannelStore, FluxDispatcher, GuildStore, PermissionStore, PermissionsBits, PresenceStore, RelationshipStore, UserStore, VoiceStateStore } from "@webpack/common";
import { offlineInVoice, VoiceSignalTracker } from "./signals";
import { defaults, locations, normalize, transitions } from "./model";
import type { Entry, Preferences, Room } from "./model";

export let rooms: Room[] = [];
export let preferences = defaults();
export let history: Entry[] = [];
export let error = "";
let owner = "", generation = 0, revision = 0, running = false, loaded = false, serial = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const signalTracker = new VoiceSignalTracker();
let signalTimer: ReturnType<typeof setTimeout> | undefined;
let panelOpen = false, includeEmpty = false;
let pendingVoice = false, previous = new Map<string, string>();
let writes: Promise<unknown> = Promise.resolve();
const notified = new Map<string, number>(), listeners = new Set<() => void>();
export const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const snapshot = () => revision;
function emit() { revision++; for (const cb of listeners) cb(); }
export function visible(channel: any) {
    try { return !!channel?.guild_id && [2, 13].includes(channel.type) && PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel); }
    catch { return false; }
}
export function roomIds(all = false): string[] {
    const ids = new Set<string>();
    const add = (id?: string | null) => { if (id) ids.add(id); };
    // Home can have an empty ChannelStore index despite cached live voice states.
    const groups = VoiceStateStore.getAllVoiceStates?.() ?? {};
    for (const states of Object.values(groups)) for (const state of Object.values(states)) add(state.channelId);
    for (const id of [UserStore.getCurrentUser()?.id, ...RelationshipStore.getFriendIDs()]) if (id) add(VoiceStateStore.getVoiceStateForUser(id)?.channelId);
    for (const id of preferences.favorites) add(id);
    if (all) {
        for (const id of ChannelStore.getChannelIds?.() ?? []) add(id);
        for (const guild of Object.keys(GuildStore.getGuilds?.() ?? {})) for (const channel of Object.values(ChannelStore.getMutableGuildChannelsForGuild?.(guild) ?? {})) add(channel.id);
    }
    return [...ids];
}
export function readRooms(ids?: string[]): Room[] {
    if (!UserStore.getCurrentUser()?.id) return [];
    const friends = new Set(RelationshipStore.getFriendIDs());
    const presence = PresenceStore?.getState?.();
    const result: Room[] = [], self = UserStore.getCurrentUser()!.id;
    const current = VoiceStateStore.getVoiceStateForUser(self)?.channelId;
    for (const id of ids ?? roomIds(true)) {
        const channel = ChannelStore.getChannel(id);
        if (!visible(channel)) continue;
        const states = Object.values(VoiceStateStore.getVoiceStatesForChannel(id));
        const limit = Number(channel.userLimit) || 0;
        const full = limit > 0 && states.length >= limit && current !== id && !PermissionStore.can(PermissionsBits.MOVE_MEMBERS, channel);
        result.push({ id, guildId: channel.guild_id!, guild: GuildStore.getGuild(channel.guild_id!)?.name ?? "سيرفر", name: channel.name || "روم صوتي", limit, full,
            stage: channel.type === 13, current: current === id, joinable: !full && PermissionStore.can(PermissionsBits.CONNECT, channel),
            members: states.map(state => {
                const user = UserStore.getUser(state.userId);
                return { id: state.userId, name: user?.globalName || user?.username || "مستخدم", avatar: user?.getAvatarURL(channel.guild_id, 64) ?? "", friend: friends.has(state.userId), offlineInVoice: offlineInVoice(presence?.statuses?.[state.userId] ?? presence?.presencesForGuilds?.[channel.guild_id!]?.[state.userId]?.status, true), muted: state.mute || state.selfMute, deafened: state.deaf || state.selfDeaf, live: !!(state.stream || state.selfStream), camera: state.selfVideo };
            }).sort((a, b) => Number(b.friend) - Number(a.friend) || a.name.localeCompare(b.name)) });
    }
    return result;
}
export function setPanelOpen(open: boolean) {
    panelOpen = open;
    if (!open) { includeEmpty = false; rooms = []; previous.clear(); }
    refresh(false);
}
export function setIncludeEmpty(value: boolean) { if (includeEmpty !== value) { includeEmpty = value; refresh(false); } }
function report(message: string) { error = message; emit(); }
export { report };
export function update(patch: Partial<Preferences>) {
    if (!running || !owner) return;
    preferences = normalize({ ...preferences, ...patch });
    const key = "Mc5mrVoiceHub152:" + owner, value = structuredClone(preferences), epoch = generation;
    // Serialize writes so a slower save cannot restore stale preferences.
    writes = writes.catch(() => {}).then(() => DataStore.set(key, value)).catch(() => { if (running && epoch === generation) report("تعذّر حفظ الخيارات المحلية."); });
    emit();
}
export function favorite(id: string) { update({ favorites: preferences.favorites.includes(id) ? preferences.favorites.filter(x => x !== id) : [...preferences.favorites, id] }); }
export function watch(ids: string[]) { update({ watched: [...new Set([...preferences.watched, ...ids])].slice(0, 500) }); }
export function clearHistory() { history = []; emit(); }
export function refresh(voice = false) {
    if (!running) return;
    const account = UserStore.getCurrentUser()?.id ?? "";
    if (account !== owner) { void loadAccount(); return; }
    if (!loaded) return;
    try {
        if (!panelOpen && !preferences.watched.length) { const changed = rooms.length > 0; rooms = []; previous.clear(); if (changed) emit(); return; }
        const ids = panelOpen ? roomIds(includeEmpty) : [...new Set([...preferences.watched.map(id => VoiceStateStore.getVoiceStateForUser(id)?.channelId).filter((id): id is string => !!id), ...previous.values()])];
        const next = panelOpen ? readRooms(ids) : [];
        const after = locations(next), accessible = new Set(next.map(r => r.id));
        // Closed view only needs watched IDs and view permissions, not the
        // avatars, names and stream state of every occupant in every room.
        if (!panelOpen) {
            for (const id of ids) if (visible(ChannelStore.getChannel(id))) accessible.add(id);
            for (const id of preferences.watched) {
                const room = VoiceStateStore.getVoiceStateForUser(id)?.channelId;
                if (room && accessible.has(room) && RelationshipStore.isFriend(id)) after.set(id,room);
            }
        }
        if (voice) for (const change of transitions(previous, after)) {
            // Permission loss, blocking and removed friendships are not leave alerts.
            if ((!panelOpen && !preferences.watched.includes(change.userId)) || !RelationshipStore.isFriend(change.userId) || RelationshipStore.isBlocked(change.userId) || (change.from && !accessible.has(change.from))) continue;
            history.unshift({ ...change, id: ++serial, at: Date.now() });
            if (!preferences.watched.includes(change.userId) || Date.now() - (notified.get(change.userId) ?? -Infinity) < 15000) continue;
            notified.set(change.userId, Date.now());
            const room = panelOpen ? next.find(r => r.id === (change.to ?? change.from)) : ChannelStore.getChannel(change.to ?? change.from!);
            const name = preferences.hideNames ? "صديق" : UserStore.getUser(change.userId)?.globalName || UserStore.getUser(change.userId)?.username || "صديق";
            void showNotification({ title: "Mc5mr · تنبيه الصوت", body: `${name} ${change.to ? change.from ? "انتقل إلى" : "دخل" : "خرج من"} ${room?.name ?? "الروم"}`, noPersist: true }).catch(() => {});
        }
        for (const room of next) if (room.current) for (const member of room.members) member.voiceSignal = signalTracker.get(member.id)?.kind;
        previous = panelOpen ? after : new Map([...after].filter(([id]) => preferences.watched.includes(id))); rooms = panelOpen ? next : [];
        history = history.filter(e => (!e.from || accessible.has(e.from)) && (!e.to || accessible.has(e.to))).slice(0, 150);
        // The dedupe map only retains the bounded configured/friend population.
        for (const id of notified.keys()) if (!RelationshipStore.isFriend(id)) notified.delete(id);
        emit();
    } catch { report("تعذّر قراءة الرومات من ديسكورد. أعد فتح اللوحة بعد اكتمال الاتصال."); }
}
async function loadAccount() {
    const epoch = ++generation, id = UserStore.getCurrentUser()?.id ?? "";
    signalTracker.clear(); if (signalTimer) clearTimeout(signalTimer); signalTimer = undefined;
    owner = id; loaded = false; rooms = []; history = []; previous.clear(); notified.clear(); preferences = defaults(); error = ""; emit();
    try {
        await writes.catch(() => {});
        const saved = id ? await DataStore.get<Preferences>("Mc5mrVoiceHub152:" + id) : undefined;
        if (!running || generation !== epoch || UserStore.getCurrentUser()?.id !== id) return;
        preferences = normalize(saved); loaded = true; syncEvidence(); refresh(false);
    } catch { if (running && generation === epoch) { loaded = true; report("تعذّر تحميل الخيارات المحفوظة؛ تعمل اللوحة بالخيارات الافتراضية."); refresh(false); } }
}
export function evidence(userId: string) { return signalTracker.get(userId); }
function syncEvidence() {
    if (!running || !loaded || !owner || UserStore.getCurrentUser()?.id !== owner) return false;
    const channelId = VoiceStateStore.getVoiceStateForUser(owner)?.channelId;
    const channel = channelId && ChannelStore.getChannel(channelId);
    const peers = channelId && visible(channel) ? Object.values(VoiceStateStore.getVoiceStatesForChannel(channelId)).filter(state => state.userId !== owner && !RelationshipStore.isBlocked(state.userId)).map(state => ({ id: state.userId, muted: !!(state.selfMute || state.mute), deafened: !!(state.selfDeaf || state.deaf) })) : [];
    return signalTracker.sync(channelId && visible(channel) ? channelId : "", peers, Date.now());
}
function publishEvidence() { if (panelOpen) refresh(false); else emit(); }
function speaking(packet: any) {
    if (!running || !loaded || !owner || UserStore.getCurrentUser()?.id !== owner) return;
    // Voice membership and mute state are maintained by VOICE_STATE_UPDATES.
    // A speaking packet no longer rebuilds the whole room and peer set.
    if (signalTracker.packet(packet?.userId, packet?.speakingFlags, packet?.context, Date.now())) publishEvidence();
    armEvidenceTimer();
}
function armEvidenceTimer() {
    if (signalTimer) clearTimeout(signalTimer); signalTimer = undefined;
    const wait = signalTracker.pending(Date.now());
    if (Number.isFinite(wait)) signalTimer = setTimeout(() => { signalTimer = undefined; if (!running) return; const reset = syncEvidence(); if (signalTracker.settle(Date.now()) || reset) publishEvidence(); }, wait + 10);
}
const presenceEvent = () => { if (panelOpen) schedule(false); };
const event = () => schedule(false), voiceEvent = () => { if (syncEvidence()) publishEvidence(); armEvidenceTimer(); schedule(true); };
function schedule(voice: boolean) { if (!running || (!panelOpen && !preferences.watched.length && (UserStore.getCurrentUser()?.id ?? "") === owner)) return; pendingVoice ||= voice; if (timer) return; timer = setTimeout(() => { timer = undefined; const changed = pendingVoice; pendingVoice = false; refresh(changed); }, 150); }
const events = ["RELATIONSHIP_ADD", "RELATIONSHIP_REMOVE", "CHANNEL_CREATE", "CHANNEL_UPDATE", "CHANNEL_DELETE", "GUILD_CREATE", "GUILD_UPDATE", "GUILD_DELETE", "GUILD_ROLE_UPDATE", "GUILD_ROLE_DELETE", "GUILD_MEMBER_UPDATE", "CONNECTION_OPEN"];
export async function start() { running = true; for (const name of events) FluxDispatcher.subscribe(name as any, event); FluxDispatcher.subscribe("VOICE_STATE_UPDATES", voiceEvent); UserStore.addChangeListener(event); PresenceStore?.addChangeListener?.(presenceEvent); FluxDispatcher.subscribe("SPEAKING", speaking); await loadAccount(); }
export function stop() { running = false; loaded = false; panelOpen = false; ++generation; if (timer) clearTimeout(timer); timer = undefined; pendingVoice = false; for (const name of events) FluxDispatcher.unsubscribe(name as any, event); FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES", voiceEvent); UserStore.removeChangeListener(event); PresenceStore?.removeChangeListener?.(presenceEvent); FluxDispatcher.unsubscribe("SPEAKING", speaking); signalTracker.clear(); if (signalTimer) clearTimeout(signalTimer); signalTimer = undefined; owner = ""; rooms = []; history = []; previous.clear(); notified.clear(); preferences = defaults(); error = ""; emit(); }
