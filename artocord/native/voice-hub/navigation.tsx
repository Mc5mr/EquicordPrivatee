/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { createRoot, NavigationRouter, React } from "@webpack/common";

const ROUTE = "/channels/@me?mc5mr-voice-hub=1", TAB_ID = "mc5mr-voice-home", PAGE_ID = "mc5mr-voice-page";
const CONTENT = 'main,[class*="peopleColumn_"],[class*="chat_"]';
export function createHomePage(render: () => React.ReactNode, onClose: () => void) {
    let enabled = false, selected = false, root: ReturnType<typeof createRoot> | undefined;
    let page: HTMLElement | undefined, covered: HTMLElement | undefined, oldInert = false;
    let tab: HTMLElement | undefined, sidebar: HTMLElement | undefined, observer: MutationObserver | undefined;
    let resize: ResizeObserver | undefined, frame = 0, lastURL = "";
    const onRoute = () => location.pathname === "/channels/@me" && new URLSearchParams(location.search).get("mc5mr-voice-hub") === "1";
    function release() {
        resize?.disconnect(); resize = undefined;
        root?.unmount(); root = undefined; page?.remove(); page = undefined;
        if (covered) { covered.classList.remove("mv-covered"); covered.inert = oldInert; covered = undefined; }
    }
    function nativeContent(): HTMLElement | undefined {
        if (!sidebar) return;
        const edge = sidebar.getBoundingClientRect().right;
        const valid = (node: HTMLElement) => {
            const r = node.getBoundingClientRect();
            return node.id !== PAGE_ID && !node.closest("#" + PAGE_ID) && !node.contains(sidebar!) && !sidebar!.contains(node) && r.left >= edge - 2 && r.width > 200;
        };
        let best: HTMLElement | undefined, area = 0;
        for (const candidate of document.querySelectorAll<HTMLElement>(CONTENT)) {
            if (!valid(candidate)) continue;
            let node = candidate;
            while (node.parentElement && node.parentElement.id !== "app-mount" && valid(node.parentElement)) node = node.parentElement;
            const r = node.getBoundingClientRect(), size = r.width * r.height;
            if (r.height > 200 && size > area) { best = node; area = size; }
        }
        return best;
    }
    function position() {
        if (!page || !covered?.isConnected) return;
        const r = covered.getBoundingClientRect();
        // A fixed portal never becomes a flex/grid item in Discord's native layout.
        Object.assign(page.style, { left: r.left + "px", top: Math.max(0, r.top) + "px", width: r.width + "px", height: Math.min(r.height, innerHeight - Math.max(0, r.top)) + "px" });
    }
    function ensureTab() {
        sidebar = document.querySelector<HTMLElement>('[class*="privateChannels_"]') ?? undefined;
        if (!sidebar) { tab?.remove(); tab = undefined; return; }
        const links = Array.from(sidebar.querySelectorAll<HTMLAnchorElement>('a[href^="/quest"],a[href^="/store"],a[href^="/shop"],a[href^="/library"],a[href="/channels/@me"]'));
        const quest = links.find(a => /\/(?:quest-home|quests)(?:[/?#]|$)/.test(a.getAttribute("href") ?? ""));
        const last = quest ?? [...links].reverse().find(a => /^\/(?:store|shop|library)(?:[/?#]|$)/.test(a.getAttribute("href") ?? ""));
        if (!last && !links.length) return;
        const anchor = last ?? links[0];
        const row = anchor.closest<HTMLElement>('li,[class*="friendsButtonContainer_"],[class*="channel_"]:not([class*="dm_"])') ?? anchor;
        if (!tab?.isConnected || tab.parentElement !== row.parentElement) {
            tab?.remove(); tab = document.createElement(row.tagName === "LI" ? "li" : "div"); tab.id = TAB_ID; tab.className = "mv-home-row";
            const link = document.createElement("a"); link.href = ROUTE; link.className = "mv-home-link"; link.setAttribute("aria-label", "Friends in Voice");
            const icon = document.createElement("span"); icon.className = "mv-home-icon"; icon.textContent = "♫"; icon.setAttribute("aria-hidden", "true");
            const name = document.createElement("span"); name.textContent = "Friends in Voice"; link.append(icon, name);
            link.addEventListener("click", event => { if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); open(); });
            tab.append(link); row.after(tab);
        }
        tab.querySelector("a")?.setAttribute("aria-current", selected ? "page" : "false");
    }
    function reconcile() {
        frame = 0; if (!enabled) return;
        lastURL = location.href;
        const next = onRoute();
        if (!next && selected) { selected = false; release(); onClose(); } else selected = next;
        ensureTab();
        if (!selected) return;
        const content = nativeContent(); if (!content) { if (covered && !covered.isConnected) release(); return; }
        if (content === covered && page?.isConnected) { position(); return; }
        release(); covered = content; oldInert = content.inert; content.inert = true; content.classList.add("mv-covered");
        page = document.createElement("main"); page.id = PAGE_ID; page.className = "mv-embedded"; page.setAttribute("aria-label", "Friends in Voice"); page.tabIndex = -1;
        (document.querySelector("#app-mount") ?? document.body).append(page); position();
        resize = new ResizeObserver(position); resize.observe(content); if (sidebar) resize.observe(sidebar);
        root = createRoot(page); root.render(render());
    }
    function schedule() { if (enabled && !frame) frame = requestAnimationFrame(reconcile); }
    function changed(records: MutationRecord[]) {
        // Message, avatar, speaking and card mutations do not trigger layout scans.
        if (lastURL !== location.href || (tab && !tab.isConnected) || (sidebar && !sidebar.isConnected) || (selected && (!covered?.isConnected || !page?.isConnected))) { schedule(); return; }
        if (tab?.isConnected && sidebar?.isConnected) return;
        if (!location.pathname.startsWith('/channels/@me')) return;
        const relevant = records.some(record => {
            if (record.target instanceof Element && record.target.closest("#" + PAGE_ID + ",#" + TAB_ID)) return false;
            const navigation = '[class*="privateChannels_"],a[href^="/quest-home"],a[href^="/quests"]';
            return Array.from(record.addedNodes).some(node => node instanceof HTMLElement && node.id !== PAGE_ID && node.id !== TAB_ID && !node.closest("#" + PAGE_ID) && (node.matches(navigation) || !!node.querySelector(navigation)));
        });
        if (relevant) schedule();
    }
    function nativeClick(event: MouseEvent) {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("#" + PAGE_ID + ",#" + TAB_ID)) return;
        const link = target?.closest<HTMLAnchorElement>('a[href]');
        if (selected && link && !event.ctrlKey && !event.metaKey) { selected = false; release(); onClose(); }
        if (link) schedule();
    }
    function open() { if (!enabled) return; selected = true; NavigationRouter.transitionTo(ROUTE); schedule(); }
    return {
        open, refresh: schedule,
        close() { if (onRoute()) NavigationRouter.transitionTo("/channels/@me"); selected = false; release(); onClose(); schedule(); },
        start() { enabled = true; observer = new MutationObserver(changed); observer.observe(document.querySelector("#app-mount") ?? document.body, { childList: true, subtree: true }); window.addEventListener("popstate", schedule); window.addEventListener("resize", schedule); document.addEventListener("click", nativeClick, true); schedule(); },
        stop() { enabled = false; observer?.disconnect(); observer = undefined; if (frame) cancelAnimationFrame(frame); frame = 0; window.removeEventListener("popstate", schedule); window.removeEventListener("resize", schedule); document.removeEventListener("click", nativeClick, true); release(); tab?.remove(); tab = undefined; sidebar = undefined; selected = false; onClose(); }
    };
}
