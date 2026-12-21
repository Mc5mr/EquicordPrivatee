/*
 * Follow Users, a Vencord plugin
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const AUTHOR = {
    name: "cegged",
    id: 453743721402466317n
};

export const DEFAULT_TRANSPARENCY = 50;

export const settings = definePluginSettings({
    followedUserIds: {
        type: OptionType.STRING,
        description: "Followed user IDs",
        default: "[]",
        hidden: true
    },

    onlyManualTrigger: {
        type: OptionType.BOOLEAN,
        description: "Only follow when I press Join Now",
        default: false
    },

    autoMoveBack: {
        type: OptionType.BOOLEAN,
        description: "Return to the followed user if I move to another voice channel",
        default: false
    },

    channelFull: {
        type: OptionType.BOOLEAN,
        description: "Join automatically when a full followed-user channel gets space",
        default: true
    },

    notify: {
        type: OptionType.BOOLEAN,
        description: "Notify me when a followed user joins a voice channel",
        default: true
    },

    paused: {
        type: OptionType.BOOLEAN,
        description: "Pause automatic following",
        default: false,
        hidden: true
    },

    transparency: {
        type: OptionType.SLIDER,
        description: "Panel transparency",
        default: DEFAULT_TRANSPARENCY,
        markers: [0, 25, 50, 75, 100],
        stickToMarkers: false
    }
});

export function getFollowedIds(): string[] {
    try {
        const parsed = JSON.parse(settings.store.followedUserIds);
        return Array.isArray(parsed) ? parsed.filter(id => typeof id === "string") : [];
    } catch {
        return [];
    }
}

export function setFollowedIds(ids: string[]) {
    settings.store.followedUserIds = JSON.stringify([...new Set(ids)]);
}
