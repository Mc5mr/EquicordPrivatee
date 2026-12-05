/*
 * Vencord, a Discord client mod
 * Copyright (c) 2023 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { EquicordDevs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { UserStore } from "@webpack/common";

const settings = definePluginSettings({
    platform: {
        type: OptionType.SELECT,
        description: "Platform sent when connecting to Discord. Fully restart Discord after changing this setting.",
        restartNeeded: true,
        options: [
            { label: "Desktop", value: "desktop", default: true },
            { label: "Web", value: "web" },
            { label: "Android", value: "android" },
            { label: "iOS", value: "ios" },
            { label: "Xbox (experimental)", value: "xbox" },
            { label: "PlayStation (experimental)", value: "playstation" },
            { label: "VR (experimental)", value: "vr" }
        ]
    }
});

export default definePlugin({
    name: "PlatformSpoofer",
    description: "Spoof what platform or device you're on",
    tags: ["Utility"],
    authors: [EquicordDevs.Drag, EquicordDevs.neoarz],
    settings,
    patches: [{
        find: "_doIdentify(){",
        replacement: [
            {
                // The page may already have sent a desktop IDENTIFY before plugins load.
                // Close only that unused preconnected socket and let GatewaySocket identify afresh.
                match: /if\(window\._ws=null,null!=(\i)\)/,
                replace: "if(window._ws=null,$self.discardPreconnectedSocket($1))"
            },
            {
                // Current Discord passes properties from handleIdentify into the payload.
                match: /(capabilities:\d+,properties:)(\i)(?=,presence:)/,
                replace: "$1$self.getIdentifyProperties($2)"
            }
        ]
    }],

    discardPreconnectedSocket(connection?: { ws?: { close(code?: number): void; }; } | null) {
        try { connection?.ws?.close(1000); } catch { /* A closed socket needs no cleanup. */ }
        return false;
    },

    getIdentifyProperties(properties: Record<string, unknown>) {
        return { ...properties, ...this.getPlatform(true) };
    },

    getPlatform(bypass: boolean, userId?: string) {
        if (!bypass && (!userId || userId !== UserStore.getCurrentUser()?.id)) return null;
        switch (settings.store.platform ?? "desktop") {
            case "desktop": return { browser: "Discord Client" };
            case "web": return { browser: "Discord Web" };
            case "ios": return { browser: "Discord iOS", os: "iOS", device: "iPhone" };
            case "android": return { browser: "Discord Android", os: "Android", device: "Android" };
            case "xbox":
            case "playstation": return { browser: "Discord Embedded" };
            case "vr": return { browser: "Discord VR" };
            default: return null;
        }
    }
});
