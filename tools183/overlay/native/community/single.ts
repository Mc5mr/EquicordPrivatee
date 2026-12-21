/*
 * TrashCord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import {VoiceStateStore, SelectedChannelStore, ChannelStore, PermissionStore, PermissionsBits, findByPropsLazy, definePluginSettings, OptionType, UserStore, showToast} from "./bridge";
const ChannelActions:any=findByPropsLazy("disconnect","selectVoiceChannel");
export const settings=definePluginSettings({
    followUserId:{type:0,default:"",hidden:true,description:"Selected user"},
    followedUsername:{type:0,default:"",hidden:true,description:"Display name"},
    executeOnFollow:{type:3,default:true,description:"Join when selected"},
    followLeave:{type:3,default:false,description:"Disconnect when your friend leaves"},
    showToasts:{type:3,default:true,description:"Show notifications"}
});
function toast(text:string,variant:string){if(settings.store.showToasts)showToast({text,variant});}
export function getChannelId(userId: string) {
    if (!userId) {
        return null;
    }
    try {
        const states = VoiceStateStore.getAllVoiceStates();
        for (const users of Object.values(states)) {
            if (users[userId]) {
                return users[userId].channelId ?? null;
            }
        }
    } catch (e) { }
    return null;
}

export function triggerFollow(userChannelId: string | null = getChannelId(settings.store.followUserId)) {
    if (settings.store.followUserId) {
        const myChanId = SelectedChannelStore.getVoiceChannelId();
        if (userChannelId) {
            if (userChannelId !== myChanId) {
                const channel = ChannelStore.getChannel(userChannelId);
                if (!channel) return;
                let memberCount: number | null = null;
                if (channel.userLimit !== 0) {
                    const voiceStates = VoiceStateStore.getVoiceStatesForChannel(userChannelId);
                    memberCount = 0;
                    if (voiceStates) for (const _ in voiceStates) memberCount++;
                }
                if (PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel) && PermissionStore.can(PermissionsBits.CONNECT, channel)) {
                    if (channel.userLimit !== 0 && memberCount !== null && memberCount >= channel.userLimit && !PermissionStore.can(PermissionsBits.MOVE_MEMBERS, channel)) {
                        toast("Channel is full", "failure");
                        return;
                    }
                    ChannelActions.selectVoiceChannel(userChannelId);
                    toast("Followed user into a new voice channel", "success");
                } else {
                    toast("Insufficient permissions to enter in the voice channel", "failure");
                }
            } else {
                toast("You are already in the same channel", "failure");
            }
        } else if (myChanId) {
            if (settings.store.followLeave) {
                ChannelActions.disconnect();
                toast("Followed user left, disconnected", "success");
            } else {
                toast("Followed user left, but not following disconnect", "failure");
            }
        } else {
            toast("Followed user is not in a voice channel", "failure");
        }
    }
}

export function stopFollow() {
    settings.store.followUserId = "";
    settings.store.followedUsername = "";

}

export function toggleFollow(userId: string) {
    if (settings.store.followUserId === userId) {
        stopFollow();
    } else {
        settings.store.followUserId = userId;
        settings.store.followedUsername = UserStore.getUser(userId)?.username ?? "";

        if (settings.store.executeOnFollow) {
            triggerFollow();
        }
    }
}
