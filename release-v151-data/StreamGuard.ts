/*
 * Equicord, a Discord client mod
 * Copyright (c) 2026 Mc5mr and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import definePlugin from "@utils/types";
import { ApplicationStreamingStore, ChannelStore, FluxDispatcher, SelectedChannelStore, UserStore } from "@webpack/common";

const attribute = "data-mc5mr-streamguard";
let cover: HTMLButtonElement | undefined;
let style: HTMLStyleElement | undefined;
let target: HTMLElement | undefined;
let originalInert = false;
let observer: MutationObserver | undefined;
let resizeObserver: ResizeObserver | undefined;
let revealed = "";
let previous = "";
let running = false;

function clearTarget() {
    if (target) {
        target.removeAttribute(attribute);
        target.inert = originalInert;
        resizeObserver?.unobserve(target);
        target = undefined;
    }
    cover?.remove();
    cover = undefined;
}

function findConversation() {
    // The chat root contains the header, message pane, composer and DM profile
    // sidebar. Blurring only chatContent leaves the other person's details clear.
    const messages = document.querySelector('[data-list-id="chat-messages"], main[class*="chatContent_"]');
    return messages?.closest<HTMLElement>('[class*="chat_"]')
        ?? document.querySelector<HTMLElement>('[class*="chat_"]');
}

function positionCover() {
    if (!target || !cover) return;
    const bounds = target.getBoundingClientRect();
    Object.assign(cover.style, {
        left: `${bounds.left}px`, top: `${bounds.top}px`,
        width: `${bounds.width}px`, height: `${bounds.height}px`
    });
}

function refresh() {
    if (!running) return;
    const id = SelectedChannelStore.getChannelId();
    const channel = id ? ChannelStore.getChannel(id) : undefined;
    const privateChat = channel?.type === 1 || channel?.type === 3;
    const account = UserStore.getCurrentUser()?.id;
    const sharing = !!account && !!ApplicationStreamingStore.getCurrentUserActiveStream();
    const key = sharing && privateChat ? account + ":" + id : "";
    if (key !== previous) {
        previous = key;
        revealed = "";
    }
    if (!key || revealed === key) {
        clearTarget();
        return;
    }
    const next = findConversation();
    if (next !== target) {
        clearTarget();
        if (next) {
            target = next;
            originalInert = target.inert;
            target.setAttribute(attribute, "covered");
            target.inert = true;
            resizeObserver?.observe(target);
        }
    }
    if (!target) return;
    if (!cover?.isConnected) {
        cover = document.createElement("button");
        cover.type = "button";
        cover.setAttribute("aria-label", "إظهار هذه المحادثة أثناء مشاركة الشاشة");
        cover.setAttribute("data-mc5mr-streamguard-reveal", "");
        // This transparent hit area reveals the blurred conversation; the click
        // is consumed so it cannot also send a message or activate a hidden link.
        cover.style.cssText = "position:fixed;z-index:2147483000;display:block;margin:0;padding:0;border:0;background:transparent;box-shadow:none;cursor:pointer;pointer-events:auto;-webkit-app-region:no-drag";
        cover.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            revealed = previous;
            refresh();
        });
        document.body.append(cover);
    }
    positionCover();
}

const queueRefresh = () => FluxDispatcher.wait(refresh);

export default definePlugin({
    name: "Mc5mrStreamGuard",
    description: "Blurs the whole private conversation, including the header and profile sidebar, during your Discord stream. Click anywhere inside it to reveal.",
    enabledByDefault: true,
    authors: [{ name: "Mc5mr", id: 523157034141745153n }],
    flux: {
        CHANNEL_SELECT: queueRefresh,
        STREAM_CREATE: queueRefresh,
        STREAM_DELETE: queueRefresh,
        CONNECTION_OPEN: queueRefresh
    },
    start() {
        running = true;
        style = document.createElement("style");
        style.textContent = `[${attribute}="covered"] { filter: blur(18px) !important; clip-path: inset(0); user-select: none !important; }
            [${attribute}="covered"], [${attribute}="covered"] * { pointer-events: none !important; }`;
        document.head.append(style);
        resizeObserver = new ResizeObserver(positionCover);
        observer = new MutationObserver(refresh);
        observer.observe(document.body, { childList: true, subtree: true });
        window.addEventListener("resize", positionCover);
        window.addEventListener("scroll", positionCover, true);
        refresh();
    },
    stop() {
        running = false;
        observer?.disconnect();
        resizeObserver?.disconnect();
        observer = undefined;
        resizeObserver = undefined;
        window.removeEventListener("resize", positionCover);
        window.removeEventListener("scroll", positionCover, true);
        previous = revealed = "";
        clearTarget();
        style?.remove();
        style = undefined;
    }
});

