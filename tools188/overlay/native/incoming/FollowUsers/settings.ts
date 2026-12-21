/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by 6mr_. <https://github.com/6mr_>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { t } from "./i18n";

export const AUTHOR = {
    name: "6mr_.",
    id: 335996659546980352n
};

export const DEFAULT_TRANSPARENCY = 50;

export const settings = definePluginSettings({
    language: {
        type: OptionType.SELECT,
        get description() { return t().optLanguage; },
        options: [
            { label: "العربية", value: "ar", default: true },
            { label: "English", value: "en" },
            { label: "Русский", value: "ru" }
        ]
    },

    followedIds: {
        type: OptionType.STRING,
        description: "Followed user IDs (JSON array)",
        default: "[]",
        hidden: true
    },

    primaryId: {
        type: OptionType.STRING,
        description: "Primary target user ID",
        default: "",
        hidden: true
    },

    paused: {
        type: OptionType.BOOLEAN,
        description: "Following is paused",
        default: false,
        hidden: true
    },

    transparency: {
        type: OptionType.SLIDER,
        description: "Panel transparency",
        default: DEFAULT_TRANSPARENCY,
        markers: [0, 25, 50, 75, 100],
        stickToMarkers: false,
        hidden: true
    },

    executeOnFollow: {
        type: OptionType.BOOLEAN,
        get description() { return t().optExecuteOnFollow; },
        default: true
    },

    onlyManualTrigger: {
        type: OptionType.BOOLEAN,
        get description() { return t().optOnlyManualTrigger; },
        default: false
    },

    onlyWhenInVoice: {
        type: OptionType.BOOLEAN,
        get description() { return t().optOnlyWhenInVoice; },
        default: false
    },

    autoMoveBack: {
        type: OptionType.BOOLEAN,
        get description() { return t().optAutoMoveBack; },
        default: false
    },

    followLeave: {
        type: OptionType.BOOLEAN,
        get description() { return t().optFollowLeave; },
        default: false
    },

    channelFull: {
        type: OptionType.BOOLEAN,
        get description() { return t().optChannelFull; },
        default: true
    },

    mirrorMute: {
        type: OptionType.BOOLEAN,
        get description() { return t().optMirrorMute; },
        default: false
    },

    mirrorDeafen: {
        type: OptionType.BOOLEAN,
        get description() { return t().optMirrorDeafen; },
        default: false
    },

    unmirrorOnlyIfMirrored: {
        type: OptionType.BOOLEAN,
        get description() { return t().unmirrorOnlyIfMirrored; },
        default: true
    },

    joinCooldownSeconds: {
        type: OptionType.SLIDER,
        get description() { return t().optJoinCooldown; },
        default: 3,
        markers: [1, 2, 3, 5, 10, 15, 30],
        stickToMarkers: false
    },

    showToasts: {
        type: OptionType.BOOLEAN,
        get description() { return t().optShowToasts; },
        default: true
    },

    showDiagnostics: {
        type: OptionType.BOOLEAN,
        get description() { return t().optShowDiagnostics; },
        default: true
    }
});
