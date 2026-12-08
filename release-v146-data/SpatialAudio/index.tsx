/*
* Vencord, a Discord client mod
* Copyright (c) 2025 Vendicated and contributors*
* SPDX-License-Identifier: GPL-3.0-or-later
*/
import ErrorBoundary from "@components/ErrorBoundary";
import { isPluginEnabled } from "@api/PluginManager";
import { classes } from "@utils/misc";
import definePlugin from "@utils/types";
import { FluxDispatcher, React, ReactDOM, useStateFromStores, UserStore, VoiceStateStore } from "@webpack/common";

import "./style.css";
import { SpatialModal } from "./SpatialModal";
import {
    cl,
    handleVoiceStateUpdates,
    isSpatialActive,
    loadState,
    refreshNativeAudio,
    processStream,
    SpatialActiveStore,
    StreamData,
    teardownAudio,
} from "./state";

let generation = 0;
let spatialStarted = false;
let nativeTimer: ReturnType<typeof setInterval> | undefined;
const SpatialAudioIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 3a9 9 0 0 0-9 9h2a7 7 0 1 1 14 0h2a9 9 0 0 0-9-9ZM6 12v7h4v-7H6Zm8 0v7h4v-7h-4Z" /></svg>;
const SpatialAudioButton = ErrorBoundary.wrap((_props: { nameplate?: unknown; }) => {
        const [open, setOpen] = React.useState(false);

        const channelId = useStateFromStores([VoiceStateStore], () => {
            const userId = UserStore.getCurrentUser()?.id;
            return userId ? VoiceStateStore.getVoiceStateForUser(userId)?.channelId ?? "" : "";
        });

        const isActive = useStateFromStores([SpatialActiveStore], () => isSpatialActive(channelId));

        if (!channelId) return null;

        return (
            <>
                <button
                    className={classes(cl("button"), isActive && cl("active"))}
                    onClick={() => setOpen(o => !o)}
                    title="Spatial audio"
                    aria-label="Spatial audio"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 3C6.48 3 2 7.48 2 13c0 3.12 1.42 5.92 3.66 7.82l1.42-1.42A8.96 8.96 0 0 1 4 13c0-4.41 3.59-8 8-8s8 3.59 8 8a8.96 8.96 0 0 1-3.08 6.4l1.42 1.42C20.58 18.92 22 16.12 22 13c0-5.52-4.48-10-10-10z" />
                        <path d="M12 7c-3.31 0-6 2.69-6 6 0 1.77.77 3.37 2 4.47l1.42-1.42A3.99 3.99 0 0 1 8 13c0-2.21 1.79-4 4-4s4 1.79 4 4c0 1.19-.52 2.26-1.35 3l1.42 1.42A5.98 5.98 0 0 0 18 13c0-3.31-2.69-6-6-6z" />
                        <circle cx="12" cy="13" r="2" />
                    </svg>
                </button>
                {open && ReactDOM.createPortal(<SpatialModal key={channelId} channelId={channelId} onClose={() => setOpen(false)} />, document.body)}
            </>
        );
    }, { noop: true });

export default definePlugin({
    name: "SpatialAudio",
    description: "Positions voice participants on a 2D canvas and spatializes their audio with native stereo panning or WebAudio HRTF.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }, { name: "onewhobridges", id: 0n }],
    enabledByDefault: true,
    dependencies: ["HeaderBarAPI"],

    headerBarButton: { icon: SpatialAudioIcon, priority: 105, location: "headerbar", render: () => <SpatialAudioButton /> },
    settingsAboutComponent: SpatialAudioButton,

    patches: [
        {
            find: "streamSourceNode",
            predicate: () => IS_DISCORD_DESKTOP || !isPluginEnabled("VolumeBooster"),
            replacement: {
                match: /\.volume=this\._volume\/100;/,
                replace: ".volume=$self.handleStreamVolume(this);"
            }
        },
        {
            find: "streamSourceNode",
            predicate: () => !IS_DISCORD_DESKTOP && isPluginEnabled("VolumeBooster"),
            replacement: {
                // match can't use $self — only replace strings get that substitution; capture VB's expanded call via $1
                match: /\.volume=0\.00;(.+?\.patchVolume\(this\);)/,
                replace: ".volume=0.00;$1$self.handleStreamVolume(this);"
            }
        },
    ],

    async start() {
        const session = ++generation;
        await loadState();
        if (session !== generation) return;
        spatialStarted = true;
        refreshNativeAudio();
        if (nativeTimer) clearInterval(nativeTimer);
        nativeTimer = setInterval(refreshNativeAudio, 500);
        FluxDispatcher.subscribe("VOICE_STATE_UPDATES", handleVoiceStateUpdates);
    },

    stop() {
        generation++;
        spatialStarted = false;
        if (nativeTimer) clearInterval(nativeTimer);
        nativeTimer = undefined;
        FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES", handleVoiceStateUpdates);
        teardownAudio();
    },

    handleStreamVolume(data: StreamData): number {
        if (!spatialStarted) return Math.min(1, Math.max(0, data._mute ? 0 : data._volume / 100));
        return processStream(data);
    },

});
