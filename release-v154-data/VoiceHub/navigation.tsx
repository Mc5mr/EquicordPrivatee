/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { createRoot, NavigationRouter, React } from "@webpack/common";

const ROUTE = "/channels/@me?mc5mr-voice-hub=1", TAB_ID = "mc5mr-voice-home", PAGE_ID = "mc5mr-voice-page";
export function createHomePage(render: () => React.ReactNode, onClose: () => void) {
    let enabled = false, selected = false, root: ReturnType<typeof createRoot> | undefined;
    let page: HTMLElement | undefined, covered: HTMLElement | undefined, oldInert = false;
    let tab: HTMLElement | undefined, observer: MutationObserver | undefined, frame = 0;
    const onRoute = () => location.pathname === "/channels/@me" && new URLSearchParams(location.search).get("mc5mr-voice-hub") === "1";
    function release() {
        root?.unmount(); root = undefined; page?.remove(); page = undefined;
        if (covered) { covered.classList.remove("mv-covered"); covered.inert = oldInert; covered = undefined; }
    }
    function nativeContent(): HTMLElement | undefined {
        const sidebar = document.querySelector<HTMLElement>('[class*="privateChannels_"]');
        if (!sidebar) return;
        let child: HTMLElement | null = sidebar;
        // Find the native content sibling without touching either left sidebar or the account panel.
        while (child?.parentElement && child.parentElement.id !== "app-mount") {
            const siblings = Array.from(child.parentElement.children), index = siblings.indexOf(child);
            const match = siblings.slice(index + 1).find(node => node instanceof HTMLElement && node.id !== PAGE_ID && (node.matches('main,[class*="peopleColumn_"],[class*="chat_"]') || node.querySelector('main,[class*="peopleColumn_"],[class*="chat_"]')));
            if (match instanceof HTMLElement) return match;
            child = child.parentElement;
        }
    }
    function ensureTab() {
        const sidebar = document.querySelector<HTMLElement>('[class*="privateChannels_"]');
        if (!sidebar) { tab?.remove(); tab = undefined; return; }
        const links = Array.from(sidebar.querySelectorAll<HTMLAnchorElement>('a[href]'));
        const quest = links.find(a => /\/(?:quest-home|quests)(?:[/?#]|$)/.test(a.getAttribute("href") ?? ""));
        const last = quest ?? [...links].reverse().find(a => /^\/(?:store|shop|library)(?:[/?#]|$)/.test(a.getAttribute("href") ?? ""));
        if (!last) return;
        const row = last.closest<HTMLElement>('li,[class*="friendsButtonContainer_"],[class*="channel_"]:not([class*="dm_"])') ?? last;
        if (!tab?.isConnected || tab.parentElement !== row.parentElement) {
            tab?.remove(); tab = document.createElement(row.tagName === "LI" ? "li" : "div"); tab.id = TAB_ID; tab.className = "mv-home-row";
            const link = document.createElement("a"); link.href = ROUTE; link.className = "mv-home-link"; link.setAttribute("aria-label", "Friends in Voice");
            const icon = document.createElement("span"); icon.className = "mv-home-icon"; icon.textContent = "♬"; icon.setAttribute("aria-hidden", "true");
            const name = document.createElement("span"); name.textContent = "Friends in Voice"; link.append(icon, name);
            link.addEventListener("click", event => { if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); open(); });
            tab.append(link); row.after(tab);
        }
        tab.querySelector("a")?.setAttribute("aria-current", selected ? "page" : "false");
    }
    function reconcile() {
        frame = 0; if (!enabled) return;
        const next = onRoute();
        if (!next && selected) { selected = false; release(); onClose(); }
        else selected = next;
        ensureTab();
        if (!selected) return;
        const content = nativeContent();
        if (!content) return;
        if (content === covered && page?.isConnected) return;
        release(); covered = content; oldInert = content.inert; content.inert = true; content.classList.add("mv-covered");
        page = document.createElement("main"); page.id = PAGE_ID; page.className = "mv-embedded"; page.setAttribute("aria-label", "Friends in Voice"); page.tabIndex = -1;
        content.after(page); root = createRoot(page); root.render(render());
    }
    function schedule() { if (enabled && !frame) frame = requestAnimationFrame(reconcile); }
    function changed(records: MutationRecord[]) {
        // Ignore our own cards, speaking badges and tab attributes. Native route/layout changes are coalesced.
        if (records.some(record => !(record.target instanceof Element) || !record.target.closest("#" + PAGE_ID + ",#" + TAB_ID))) schedule();
    }
    function nativeClick(event: MouseEvent) {
        const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
        if (selected && link && !link.closest("#" + PAGE_ID + ",#" + TAB_ID) && !event.ctrlKey && !event.metaKey) {
            selected = false; release(); onClose();
        }
        schedule();
    }
    function open() { if (!enabled) return; selected = true; NavigationRouter.transitionTo(ROUTE); schedule(); }
    return {
        open,
        refresh: schedule,
        close() { if (onRoute()) NavigationRouter.transitionTo("/channels/@me"); selected = false; release(); onClose(); schedule(); },
        start() { enabled = true; observer = new MutationObserver(changed); observer.observe(document.querySelector("#app-mount") ?? document.body, { childList: true, subtree: true }); window.addEventListener("popstate", schedule); document.addEventListener("click", nativeClick, true); schedule(); },
        stop() { enabled = false; observer?.disconnect(); observer = undefined; if (frame) cancelAnimationFrame(frame); frame = 0; window.removeEventListener("popstate", schedule); document.removeEventListener("click", nativeClick, true); release(); tab?.remove(); tab = undefined; selected = false; onClose(); }
    };
}
