/*
 * Equicord — Mc5mr chat controls
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { addServerListElement, removeServerListElement, ServerListRenderPosition } from "@api/ServerList";
import { useSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin from "@utils/types";
import { ChannelStore, React, ReactDOM, SelectedChannelStore, useStateFromStores } from "@webpack/common";
import Plugins from "~plugins";

const names = ["FakeDM", "SelfDestruct", "StreamProof"] as const;
const marker = "data-mc5mr-chat-controls";
let host: HTMLElement | undefined;
let observer: MutationObserver | undefined;
let queued = false, running = false, revision = 0;
const listeners = new Set<() => void>();
let present = new Set<string>();
const subscribe = (callback: () => void) => { listeners.add(callback); return () => { listeners.delete(callback); }; };
const snapshot = () => revision;
function emit() { revision++; for (const callback of listeners) callback(); }
function refresh() {
    queued = false;
    if (!running) return;
    const editor = document.querySelector<HTMLElement>('[data-slate-editor="true"][contenteditable="true"],[role="textbox"][contenteditable="true"]');
    const form = editor?.closest("form") ?? editor?.closest('[class*="channelTextArea_"]');
    const target = form?.querySelector<HTMLElement>('[class*="buttons_"],[class*="buttonsInner_"]') ?? form?.querySelector<HTMLElement>('[class*="channelTextArea_"]') ?? form;
    if (!target) {
        if (host) { host.remove(); host = undefined; emit(); }
        return;
    }
    const detected = new Set<string>();
    for (const button of target.querySelectorAll<HTMLElement>(".vc-chatbar-button [aria-label]")) {
        if (button.closest("["+marker+"]")) continue;
        const label = button.getAttribute("aria-label") ?? "";
        if (/Fake DM/i.test(label)) detected.add("FakeDM");
        if (/حذف رسائلي|إيقاف الحذف|Self.?Destruct/i.test(label)) detected.add("SelfDestruct");
        if (/StreamProof/i.test(label)) detected.add("StreamProof");
    }
    let changed = [...detected].join() !== [...present].join();
    present = detected;
    if (!host || !host.isConnected || host.parentElement !== target) {
        host?.remove();
        host = document.createElement("span"); host.setAttribute(marker, "");
        host.style.cssText = "display:inline-flex;align-items:center;gap:2px;pointer-events:auto;-webkit-app-region:no-drag";
        target.prepend(host); changed = true;
    }
    if (changed) emit();
}
function queueRefresh() {
    if (queued || !running) return;
    queued = true; queueMicrotask(refresh);
}
function Layer() {
    React.useSyncExternalStore(subscribe, snapshot, snapshot);
    const settings = useSettings(["plugins.FakeDM.enabled", "plugins.SelfDestruct.enabled", "plugins.StreamProof.enabled", "uiElements.chatBarButtons.*"]);
    const channelId = useStateFromStores([SelectedChannelStore], () => SelectedChannelStore.getChannelId());
    const channel = channelId ? ChannelStore.getChannel(channelId) : undefined;
    if (!host || !channel) return null;
    return ReactDOM.createPortal(<ErrorBoundary message="تعذّر عرض أدوات المحادثة.">
        {names.map(name => {
            const plugin = Plugins[name];
            if (present.has(name) || !settings.plugins[name]?.enabled || settings.uiElements.chatBarButtons[name]?.enabled === false || !plugin?.started || !plugin.chatBarButton) return null;
            const Render = plugin.chatBarButton.render;
            return <Render key={name} channel={channel} disabled={false} isEmpty={true} isMainChat={true} isAnyChat={true} type={{ analyticsName: "normal" } as any} />;
        })}
    </ErrorBoundary>, host);
}
export default definePlugin({
    name: "Mc5mrChatControls",
    description: "Keeps the existing Fake DM, timed deletion and blur buttons visible next to the message composer.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }],
    enabledByDefault: true,
    dependencies: ["ServerListAPI", "ChatInputButtonAPI"],
    start() {
        running = true; addServerListElement(ServerListRenderPosition.Above, Layer);
        observer = new MutationObserver(queueRefresh); observer.observe(document.body, { childList: true, subtree: true });
        refresh();
    },
    stop() {
        running = false; observer?.disconnect(); observer = undefined; queued = false;
        removeServerListElement(ServerListRenderPosition.Above, Layer);
        host?.remove(); host = undefined; present.clear(); emit();
    }
});

