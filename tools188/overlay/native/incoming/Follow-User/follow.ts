/*
 * Follow Users, a Vencord plugin
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
    ChannelActions,
    ChannelStore,
    GuildStore,
    SelectedChannelStore,
    showToast,
    UserStore,
    VoiceStateStore
} from "@webpack/common";

import { settings } from "./settings";

export function getFollowedIds(): string[] {
    try {
        const parsed = JSON.parse(settings.store.followedUserIds);

        return Array.isArray(parsed)
            ? parsed.filter(id => typeof id === "string")
            : [];
    } catch {
        return [];
    }
}

export function setFollowedIds(ids: string[]) {
    settings.store.followedUserIds = JSON.stringify([...new Set(ids)]);
}

export function isFollowed(userId: string) {
    return getFollowedIds().includes(userId);
}

export function toggleFollow(userId: string) {
    const ids = getFollowedIds();

    if (ids.includes(userId)) {
        setFollowedIds(ids.filter(id => id !== userId));
        showToast({ text: "Stopped following user", variant: "success" });
    } else {
        setFollowedIds([...ids, userId]);
        showToast({ text: "Now following user", variant: "success" });
    }
}

export function unfollow(userId: string) {
    setFollowedIds(getFollowedIds().filter(id => id !== userId));
}

export function unfollowAll() {
    setFollowedIds([]);
}

export function setPaused(value: boolean) {
    settings.store.paused = value;
}

export function getChannelId(userId: string) {
    return VoiceStateStore.getVoiceStateForUser(userId)?.channelId ?? null;
}

export function getMemberCount(channelId: string) {
    return VoiceStateStore.getVoiceStatesForChannel(channelId)?.length ?? 0;
}

export function isUserLimited(channel: any) {
    return typeof channel?.userLimit === "number" && channel.userLimit > 0;
}

export function getVoiceLocation(userId: string) {
    const channelId = getChannelId(userId);
    if (!channelId) return null;

    const channel = ChannelStore.getChannel(channelId);
    const guild = channel?.guildId ? GuildStore.getGuild(channel.guildId) : null;

    if (!channel) return "Unknown channel";
    if (guild) return `${guild.name} • ${channel.name}`;

    return channel.name;
}

export function isTogether(userId: string) {
    const myChannel = SelectedChannelStore.getVoiceChannelId();
    return !!myChannel && myChannel === getChannelId(userId);
}

export function nameOf(user: any) {
    return user?.globalName ?? user?.username ?? "Unknown User";
}

export function joinUser(userId: string) {
    const channelId = getChannelId(userId);

    if (!channelId) {
        showToast({
            text: "User is not in a visible voice channel",
            variant: "critical"
        });
        return;
    }

    autoFollow(channelId);
}

export function joinFirstAvailable() {
    const followed = getFollowedIds();

    for (const userId of followed) {
        const channelId = getChannelId(userId);

        if (channelId) {
            autoFollow(channelId);
            return;
        }
    }

    showToast({
        text: "No followed user is in a voice channel",
        variant: "critical"
    });
}

export function autoFollow(channelId?: string | null) {
    if (!channelId) return;

    const channel = ChannelStore.getChannel(channelId);
    if (!channel) {
        showToast({
            text: "Voice channel not found",
            variant: "critical"
        });
        return;
    }

    try {
        ChannelActions.selectVoiceChannel(channelId);
    } catch (error) {
        console.error("[Follow Users] Failed to join voice channel:", error);

        showToast({
            text: "Could not join voice channel",
            variant: "critical"
        });
    }
}

export function notifyJoined(channelId: string, userId: string) {
    if (!settings.store.notify) return;

    const user = UserStore.getUser(userId);
    const channel = ChannelStore.getChannel(channelId);

    showToast({
        text: `${nameOf(user)} joined ${channel?.name ?? "a voice channel"}`,
        variant: "success"
    });
}
