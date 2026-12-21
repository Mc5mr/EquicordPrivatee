/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findByPropsLazy } from "@webpack";
import {
    ChannelStore,
    GuildStore,
    PermissionsBits,
    PermissionStore,
    SelectedChannelStore,
    showToast,
    UserStore,
    VoiceStateStore
} from "@webpack/common";

import { t } from "./i18n";
import { beginTask, diagnostic, endTask } from "./log";
import { settings } from "./settings";

const ChannelActions: any = findByPropsLazy("disconnect", "selectVoiceChannel");
const VoiceActions: any = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");
const FluxDispatcher: any = findByPropsLazy("dispatch", "subscribe");

const VOICE_CHANNEL_TYPES = [2, 13];
const CONFIRM_TIMEOUT_MS = 12000;
const MAX_JOINS_PER_MINUTE = 6;

export interface VoiceStateChange {
    userId?: string;
    user_id?: string;
    channelId?: string | null;
    oldChannelId?: string | null;
    selfMute?: boolean;
    self_mute?: boolean;
    selfDeaf?: boolean;
    self_deaf?: boolean;
}

export function getFollowedIds(): string[] {
    try {
        const parsed = JSON.parse(settings.store.followedIds);
        return Array.isArray(parsed)
            ? [...new Set(parsed.filter((id: unknown): id is string => typeof id === "string" && !!id))]
            : [];
    } catch {
        return [];
    }
}

function saveFollowedIds(ids: string[]) {
    settings.store.followedIds = JSON.stringify([...new Set(ids)]);
}

export function isFollowed(userId: string) {
    return getFollowedIds().includes(userId);
}

export function getPrimaryId(): string {
    const ids = getFollowedIds();
    const stored = settings.store.primaryId;
    return stored && ids.includes(stored) ? stored : ids[0] ?? "";
}

export function setPrimary(userId: string) {
    if (!isFollowed(userId)) return;
    settings.store.primaryId = userId;
    diagnostic("Primary", `${nameById(userId)} — ${t().primaryTarget}`, userId);
}

export function followUser(userId: string) {
    const me = UserStore.getCurrentUser()?.id;
    if (!userId || userId === me) return;

    const user = UserStore.getUser(userId);
    if (user?.bot) {
        notify(t().bot, "critical");
        return;
    }

    const ids = getFollowedIds();
    if (ids.includes(userId)) return;

    saveFollowedIds([...ids, userId]);
    if (!ids.length) settings.store.primaryId = userId;

    diagnostic("Follow", `${t().followed}: ${nameById(userId)}`, userId);
    notify(`${t().followed}: ${nameById(userId)}`, "success");

    if (settings.store.executeOnFollow && !settings.store.onlyManualTrigger && !settings.store.paused) {
        const ch = getChannelId(userId);
        if (ch && visibleChannel(ch)) {
            joinChannel(ch, userId, "Follow");
        }
    }
}

export function unfollow(userId: string) {
    const ids = getFollowedIds();
    if (!ids.includes(userId)) return;

    saveFollowedIds(ids.filter(id => id !== userId));
    if (settings.store.primaryId === userId) settings.store.primaryId = "";

    diagnostic("Follow", `${t().unfollowed}: ${nameById(userId)}`, userId);
    notify(`${t().unfollowed}: ${nameById(userId)}`, "success");
}

export function unfollowAll() {
    saveFollowedIds([]);
    settings.store.primaryId = "";
    settings.store.paused = false;
    diagnostic("Follow", t().cleared);
    notify(t().cleared, "success");
}

export function toggleFollow(userId: string) {
    if (isFollowed(userId)) unfollow(userId);
    else followUser(userId);
}

export function setPaused(value: boolean) {
    settings.store.paused = value;
    diagnostic("Pause", value ? t().paused : t().following);
}

export function isPaused() {
    return settings.store.paused === true;
}

export function notify(text: string, variant?: "success" | "critical") {
    if (variant !== "critical" && !settings.store.showToasts) return;
    showToast({ text, variant } as any);
}

export function nameOf(user: any) {
    return user?.globalName ?? user?.username ?? "Unknown user";
}

export function nameById(userId: string) {
    return nameOf(UserStore.getUser(userId));
}

function visibleChannel(channelId: string | null | undefined): any {
    if (!channelId) return null;
    try {
        const channel: any = ChannelStore.getChannel(channelId);
        if (!channel) return null;
        if (channel.guild_id && !PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel)) return null;
        return channel;
    } catch {
        return null;
    }
}

export function getChannelId(userId: string): string | null {
    const store: any = VoiceStateStore;
    try {
        const direct = store.getVoiceStateForUser?.(userId)?.channelId;
        if (direct) return direct;

        for (const group of Object.values(store.getAllVoiceStates?.() ?? {}) as any[]) {
            const state = group?.[userId];
            if (state?.channelId) return state.channelId;
        }
    } catch { }
    return null;
}

export function getMyChannelId(): string | null {
    try {
        return SelectedChannelStore.getVoiceChannelId() ?? null;
    } catch {
        return null;
    }
}

export function getVoiceLocation(userId: string): string | null {
    const channel = visibleChannel(getChannelId(userId));
    if (!channel) return null;

    const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id) : null;
    const name = channel.name || t().privateCall;
    return guild ? `${name} · ${guild.name}` : name;
}

export function isTogether(userId: string) {
    const mine = getMyChannelId();
    return !!mine && mine === getChannelId(userId);
}

export function getJoinTarget(): { userId: string; channelId: string; } | null {
    const primary = getPrimaryId();
    const ordered = [primary, ...getFollowedIds()].filter(Boolean);

    for (const userId of ordered) {
        const channelId = getChannelId(userId);
        if (channelId && visibleChannel(channelId)) return { userId, channelId };
    }
    return null;
}

function isTarget(userId: string) {
    const primary = getPrimaryId();
    if (!primary || userId === primary) return true;
    const primaryChannel = getChannelId(primary);
    return !primaryChannel || !visibleChannel(primaryChannel);
}

function followedInChannel(channelId: string | null | undefined) {
    if (!channelId) return null;
    return getFollowedIds().find(id => getChannelId(id) === channelId) ?? null;
}

interface PendingJoin {
    channelId: string;
    userId: string | null;
    taskId: string;
    timer: ReturnType<typeof setTimeout>;
}

let pending: PendingJoin | null = null;
let lastJoinChannelId: string | null = null;
let lastJoinAt = 0;
let joinTimes: number[] = [];

function clearPending(state: "cancelled" | "failed" | "completed", reason: string) {
    if (!pending) return;
    clearTimeout(pending.timer);
    endTask(pending.taskId, state, reason);
    pending = null;
}

function canConnect(channel: any) {
    try {
        return PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel)
            && PermissionStore.can(PermissionsBits.CONNECT, channel);
    } catch {
        return false;
    }
}

function isFull(channel: any) {
    if (!channel?.userLimit) return false;
    try {
        const count = Object.keys((VoiceStateStore as any).getVoiceStatesForChannel(channel.id) ?? {}).length;
        return count >= channel.userLimit && !PermissionStore.can(PermissionsBits.MOVE_MEMBERS, channel);
    } catch {
        return false;
    }
}

function diagnosticFail(source: string, reason: string, userId: string | null, channelId: string | null, toast = true) {
    diagnostic(source, reason, userId, channelId);
    if (toast) notify(reason, "critical");
    return false;
}

export function joinChannel(channelId: string, userId: string | null, source: string): boolean {
    const channel = visibleChannel(channelId);

    if (!channel) return diagnosticFail(source, t().noPermission, userId, channelId);
    if (!VOICE_CHANNEL_TYPES.includes(channel.type) && channel.type !== 1 && channel.type !== 3)
        return diagnosticFail(source, t().noPermission, userId, channelId);
    if (channelId === getMyChannelId())
        return diagnosticFail(source, t().alreadyThere, userId, channelId, false);
    if (channel.guild_id && !canConnect(channel))
        return diagnosticFail(source, t().noPermission, userId, channelId);
    if (isFull(channel))
        return diagnosticFail(source, t().full, userId, channelId);

    const now = Date.now();
    const cooldown = Math.max(1, Number(settings.store.joinCooldownSeconds) || 3) * 1000;

    if (channelId === lastJoinChannelId && now - lastJoinAt < cooldown) {
        return diagnosticFail(
            source,
            `${t().loopProtection} (${Math.ceil((cooldown - (now - lastJoinAt)) / 1000)}s)`,
            userId,
            channelId,
            false
        );
    }

    joinTimes = joinTimes.filter(time => now - time < 60000);
    if (joinTimes.length >= MAX_JOINS_PER_MINUTE) {
        settings.store.paused = true;
        diagnostic("Loop protection", t().loopProtection, userId, channelId);
        notify(t().loopProtection, "critical");
        return false;
    }

    if (pending) clearPending("cancelled", t().replacedJoin);

    const taskId = beginTask(source, userId, channelId);

    try {
        const result = ChannelActions.selectVoiceChannel(channelId);
        Promise.resolve(result).catch((error: unknown) => {
            if (pending?.taskId !== taskId) return;
            clearPending("failed", String(error));
            diagnostic(source, t().joinFailed, userId, channelId);
        });
    } catch (error) {
        endTask(taskId, "failed", String(error));
        diagnostic(source, t().joinFailed, userId, channelId);
        return false;
    }

    lastJoinChannelId = channelId;
    lastJoinAt = now;
    joinTimes.push(now);

    pending = {
        channelId,
        userId,
        taskId,
        timer: setTimeout(() => {
            if (pending?.taskId !== taskId) return;
            if (getMyChannelId() === channelId) {
                clearPending("completed", t().joined);
                diagnostic(source, t().joined, userId, channelId);
            } else {
                clearPending("failed", t().confirmTimeout);
                diagnostic(source, t().confirmTimeout, userId, channelId);
            }
        }, CONFIRM_TIMEOUT_MS)
    };

    diagnostic(source, t().joiningCall(channel.name || t().privateCall), userId, channelId);
    return true;
}

export function joinNow(userId?: string) {
    if (userId) {
        const channelId = getChannelId(userId);
        if (!channelId) return diagnosticFail("Join Now", t().noTarget, userId, null);
        return joinChannel(channelId, userId, "Join Now");
    }
    const target = getJoinTarget();
    if (!target) return diagnosticFail("Join Now", t().noTarget, null, null);
    return joinChannel(target.channelId, target.userId, "Join Now");
}

function leaveVoice(userId: string, channelId: string) {
    const taskId = beginTask("Leave", userId, channelId);
    try {
        ChannelActions.disconnect();
        endTask(taskId, "completed", t().disconnectedAfterLeave(nameById(userId)));
        diagnostic("Leave", t().disconnectedAfterLeave(nameById(userId)), userId, channelId);
    } catch (error) {
        endTask(taskId, "failed", String(error));
        diagnostic("Leave", t().joinFailed, userId, channelId);
    }
}

let mirrorKey = "";
let mirrorAt = 0;
let mirrorTimer: ReturnType<typeof setTimeout> | null = null;
let manualAudioUntil = 0;
let mirrorEchoUntil = 0;
let pluginMirroredMute = false;
let pluginMirroredDeaf = false;
let lastOwnDeaf: boolean | null = null;
let lastOwnMute: boolean | null = null;

function scheduleMirror() {
    if (mirrorTimer) clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(() => {
        mirrorTimer = null;
        mirrorAudio();
    }, 450);
}

export function markManualAudioChange() {
    manualAudioUntil = Date.now() + 15000;
}

function invokeVoiceAction(method: "toggleSelfDeaf" | "toggleSelfMute") {
    const actions: any = VoiceActions;
    if (typeof actions?.[method] === "function") {
        actions[method].call(actions);
        return;
    }
    const fallbackProps = method === "toggleSelfDeaf"
        ? ["toggleSelfDeaf", "setSelfDeaf"]
        : ["toggleSelfMute", "setSelfMute"];
    for (const prop of fallbackProps) {
        if (typeof actions?.[prop] === "function") {
            actions[prop].call(actions);
            return;
        }
    }
    if (FluxDispatcher?.dispatch) {
        if (method === "toggleSelfDeaf") {
            FluxDispatcher.dispatch({ type: "AUDIO_TOGGLE_SELF_DEAF" });
            return;
        }
        if (method === "toggleSelfMute") {
            FluxDispatcher.dispatch({ type: "AUDIO_TOGGLE_SELF_MUTE" });
            return;
        }
    }
    throw new Error(`Voice action ${method} unavailable`);
}

function getOwnVoiceState(meId: string) {
    const store: any = VoiceStateStore;
    const direct = store.getVoiceStateForUser?.(meId);
    if (direct?.channelId) return direct;

    const myChannelId = getMyChannelId();
    if (myChannelId && typeof store.getVoiceStatesForChannel === "function") {
        const states = store.getVoiceStatesForChannel(myChannelId) ?? {};
        if (states[meId]) return { ...states[meId], channelId: states[meId].channelId ?? myChannelId };
    }

    for (const group of Object.values(store.getAllVoiceStates?.() ?? {}) as any[]) {
        if (group?.[meId]?.channelId) return group[meId];
    }
    return direct ?? null;
}

export function mirrorAudio() {
    const { mirrorMute, mirrorDeafen, unmirrorOnlyIfMirrored, paused, onlyManualTrigger } = settings.store as any;
    if ((!mirrorMute && !mirrorDeafen) || paused || onlyManualTrigger) return;

    const me = UserStore.getCurrentUser()?.id;
    const primary = getPrimaryId();
    if (!me || !primary || me === primary) return;

    const store: any = VoiceStateStore;
    const mine = getOwnVoiceState(me);
    const theirs = store.getVoiceStateForUser?.(primary);

    if (!mine?.channelId || mine.channelId !== theirs?.channelId) {
        mirrorKey = "";
        pluginMirroredMute = false;
        pluginMirroredDeaf = false;
        return;
    }

    if (Date.now() < manualAudioUntil) return;

    const targetDeaf = Boolean(theirs.selfDeaf ?? theirs.self_deaf);
    const targetMute = Boolean(theirs.selfMute ?? theirs.self_mute);
    const myDeaf = Boolean(mine.selfDeaf ?? mine.self_deaf);
    const myMute = Boolean(mine.selfMute ?? mine.self_mute);

    const onlyIfMirrored = unmirrorOnlyIfMirrored !== false;

    const canUnmirrorDeaf = !onlyIfMirrored || pluginMirroredDeaf;
    const wantDeaf = mirrorDeafen
        ? (targetDeaf ? true : (myDeaf && !canUnmirrorDeaf ? true : false))
        : myDeaf;

    const effectiveTargetMute = targetDeaf ? true : targetMute;
    const canUnmirrorMute = !onlyIfMirrored || pluginMirroredMute;
    const wantMute = mirrorMute
        ? (effectiveTargetMute ? true : (myMute && !canUnmirrorMute ? true : false))
        : myMute;

    let method: "toggleSelfDeaf" | "toggleSelfMute" | null = null;
    if (mirrorDeafen && wantDeaf !== myDeaf) {
        method = "toggleSelfDeaf";
    } else if (mirrorMute && wantMute !== myMute) {
        method = "toggleSelfMute";
    }

    if (!method) {
        mirrorKey = "";
        return;
    }

    const key = JSON.stringify([primary, mine.channelId, wantDeaf, wantMute, myDeaf, myMute, method]);
    if (key === mirrorKey) return;
    mirrorKey = key;

    if (Date.now() - mirrorAt < 250) {
        scheduleMirror();
        return;
    }
    mirrorAt = Date.now();

    const taskId = beginTask("Mirror audio", primary, mine.channelId);

    try {
        invokeVoiceAction(method);
        mirrorEchoUntil = Date.now() + 1500;
        manualAudioUntil = mirrorEchoUntil;

        if (method === "toggleSelfDeaf") {
            pluginMirroredDeaf = wantDeaf;
            if (wantDeaf && mirrorMute) pluginMirroredMute = true;
        } else {
            pluginMirroredMute = wantMute;
        }

        const reason = method === "toggleSelfDeaf"
            ? (wantDeaf ? t().mirrorDeafenOn : t().mirrorDeafenOff)
            : (wantMute ? t().mirrorMuteOn : t().mirrorMuteOff);

        endTask(taskId, "completed", reason);
        diagnostic("Mirror", reason, primary, mine.channelId);

        mirrorKey = "";
        scheduleMirror();
    } catch (error) {
        mirrorKey = "";
        endTask(taskId, "failed", String(error));
        diagnostic("Mirror", t().joinFailed, primary, mine.channelId);
    }
}

function checkSlotFreed(oldChannelId: string) {
    if (!settings.store.channelFull) return;
    const channel: any = visibleChannel(oldChannelId);
    if (!channel?.userLimit || oldChannelId === getMyChannelId()) return;

    const count = Object.keys((VoiceStateStore as any).getVoiceStatesForChannel(oldChannelId) ?? {}).length;
    if (count !== channel.userLimit - 1) return;

    const followed = followedInChannel(oldChannelId);
    if (followed && isTarget(followed)) {
        diagnostic("Slot freed", t().slotOpened, followed, oldChannelId);
        joinChannel(oldChannelId, followed, "Slot freed");
    }
}

function handleMyChange(channelId: string | null | undefined, oldChannelId: string | null | undefined) {
    if (pending && channelId === pending.channelId) {
        clearPending("completed", t().joined);
        diagnostic("Join", t().joined, pending?.userId ?? null, channelId ?? null);
    }

    if (channelId === oldChannelId || settings.store.onlyManualTrigger) return;

    if (!channelId && oldChannelId && followedInChannel(oldChannelId)) {
        if (!settings.store.paused) {
            settings.store.paused = true;
            diagnostic("Pause", t().smartPause);
        }
        return;
    }

    if (channelId && followedInChannel(channelId) && settings.store.paused) {
        settings.store.paused = false;
        diagnostic("Pause", t().autoResume);
    }

    if (settings.store.paused || !settings.store.autoMoveBack || !channelId || !oldChannelId || pending) return;

    const target = getJoinTarget();
    if (target && target.channelId !== channelId) {
        diagnostic("Move back", t().moveBackLog, target.userId, target.channelId);
        joinChannel(target.channelId, target.userId, "Move back");
    }
}

function handleFollowedChange(userId: string, channelId: string | null | undefined, oldChannelId: string | null | undefined) {
    if (channelId === oldChannelId) return;

    if (settings.store.onlyManualTrigger || settings.store.paused) {
        if (channelId) {
            notify(`${nameById(userId)} — ${getVoiceLocation(userId) ?? t().inVoice}`);
            diagnostic("Notify", settings.store.paused ? t().paused : t().manualNotifyLog, userId, channelId);
        }
        return;
    }

    if (settings.store.onlyWhenInVoice && !getMyChannelId()) {
        diagnostic("Skipped", t().skippedNotInVoice, userId, channelId ?? null);
        return;
    }

    if (channelId) {
        if (!isTarget(userId)) {
            diagnostic("Skipped", t().skippedPriority, userId, channelId);
            return;
        }
        joinChannel(channelId, userId, "Follow");
        return;
    }

    if (oldChannelId && settings.store.followLeave && isTarget(userId) && getMyChannelId() === oldChannelId) {
        leaveVoice(userId, oldChannelId);
    }
}

export function handleVoiceStates(voiceStates: VoiceStateChange[]) {
    const followed = getFollowedIds();
    const me = UserStore.getCurrentUser()?.id;
    if (!me) return;

    const primary = getPrimaryId();
    let audioRelevant = false;

    const ownState = voiceStates.find(s => (s.userId ?? s.user_id) === me);
    if (ownState) {
        const wasDeaf = Boolean(ownState.selfDeaf ?? ownState.self_deaf);
        const wasMute = Boolean(ownState.selfMute ?? ownState.self_mute);
        if (lastOwnDeaf !== null && (lastOwnDeaf !== wasDeaf || lastOwnMute !== wasMute)) {
            mirrorKey = "";
            if (Date.now() > mirrorEchoUntil && Date.now() > manualAudioUntil) {
                pluginMirroredDeaf = wasDeaf;
                pluginMirroredMute = wasMute;
                markManualAudioChange();
            }
        }
        lastOwnDeaf = wasDeaf;
        lastOwnMute = wasMute;
    }

    const primaryState = voiceStates.find(s => (s.userId ?? s.user_id) === primary);
    if (primaryState) {
        mirrorKey = "";
        audioRelevant = true;
    }

    for (const raw of voiceStates) {
        const userId = raw.userId ?? raw.user_id;
        if (!userId) continue;
        const { channelId, oldChannelId } = raw;

        if (userId === me) {
            handleMyChange(channelId, oldChannelId);
            audioRelevant = true;
            continue;
        }

        if (oldChannelId && oldChannelId !== channelId) checkSlotFreed(oldChannelId);
        if (!followed.includes(userId)) continue;

        handleFollowedChange(userId, channelId, oldChannelId);
        if (userId === primary) audioRelevant = true;
    }

    if (audioRelevant) mirrorAudio();
}

export function resetRuntime() {
    if (pending) clearPending("cancelled", t().pluginStopped);
    if (mirrorTimer) clearTimeout(mirrorTimer);
    mirrorTimer = null;
    mirrorKey = "";
    lastJoinChannelId = null;
    lastJoinAt = 0;
    joinTimes = [];
    manualAudioUntil = 0;
    mirrorEchoUntil = 0;
    pluginMirroredMute = false;
    pluginMirroredDeaf = false;
    lastOwnDeaf = null;
    lastOwnMute = null;
}
