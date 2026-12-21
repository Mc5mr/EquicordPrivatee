/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// FriendsInVoice by mPhpMaster. KyveCord room adapter.
import {ChannelStore, GuildStore, PermissionStore, PermissionsBits, RelationshipStore, UserStore, VoiceStateStore} from "@webpack/common";
type User=any; type Channel=any;
export interface Member {
    user: User;
    name: string;
    isFriend: boolean;
    isWatched: boolean;
    isMe: boolean;
    /** on your Hidden list: still listed, but tagged and never a reason for the room */
    isHidden: boolean;
    muted: boolean;
    deafened: boolean;
    streaming: boolean;
}

export interface Room {
    channel: Channel;
    place: string;
    roomName: string;
    icon: string | null;
    members: Member[];
    reasons: Member[];
    hasFriend: boolean;
}

export function displayName(user: User, guildId: string | null) {
    return RelationshipStore.getNickname?.(user.id)
        ?? (guildId && user.nick)
        ?? (user as any).globalName
        ?? user.username;
}

// Discord sends channels you can't view with the name "___hidden___" and the CHANNEL_OBFUSCATED flag:
// https://docs.discord.com/developers/change-log (August 12, 2026)
const CHANNEL_OBFUSCATED = 1 << 17;
function isObfuscated(channel: Channel) {
    return channel.name === "___hidden___" || ((channel as any).flags & CHANNEL_OBFUSCATED) !== 0;
}

/** Server voice rooms you can't see (no View Channel) are left out everywhere: lists, the Log and alerts. */
export function canSeeChannel(channel: Channel | null | undefined): channel is Channel {
    if (!channel) return false;
    if (!channel.guild_id) return true;
    return !isObfuscated(channel) && PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel);
}

/** the voice room someone is in, or null when they aren't in one you can see */
export function visibleVoiceChannelId(userId: string): string | null {
    const id = VoiceStateStore.getVoiceStateForUser(userId)?.channelId;
    return id && canSeeChannel(ChannelStore.getChannel(id)) ? id : null;
}

export function describeChannel(channel: Channel) {
    const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id) : null;
    if (guild) {
        return {
            place: guild.name,
            roomName: canSeeChannel(channel) ? channel.name : "Private channel",
            icon: guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=64` : null
        };
    }

    if (channel.isDM()) {
        const other = UserStore.getUser(channel.recipients?.[0]);
        return { place: "Direct call", roomName: other ? displayName(other, null) : "DM", icon: null };
    }

    return { place: "Group call", roomName: channel.name || "Group DM", icon: null };
}

export function buildRoom(channel: Channel, states: any[], friendIds: Set<string>, watched: Set<string>, hidden: Set<string>, myId?: string): Room {
    const members: Member[] = [];
    for (const s of states) {
        const original=UserStore.getUser(s.userId);
        const user=original && (original.id?original:{...original,id:s.userId});
        if (!user) continue;

        const isMe = user.id === myId;
        members.push({
            user,
            name: displayName(user, channel.guild_id ?? null),
            isFriend: friendIds.has(user.id),
            isWatched: watched.has(user.id),
            isMe,
            isHidden: !isMe && hidden.has(user.id),
            muted: !!(s.mute || s.selfMute),
            deafened: !!(s.deaf || s.selfDeaf),
            streaming: !!s.selfStream
        });
    }

    const rank = (m: Member) => (m.isWatched ? 2 : 0) + (m.isFriend ? 1 : 0);
    members.sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));

    const reasons = members.filter(m => !m.isMe && !m.isHidden && (m.isFriend || m.isWatched));
    return {
        channel,
        ...describeChannel(channel),
        members,
        reasons,
        hasFriend: reasons.some(m => m.isFriend)
    };
}

