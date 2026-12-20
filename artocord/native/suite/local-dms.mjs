// SPDX-License-Identifier: GPL-3.0-or-later
import { groups } from "./group.mjs";
import { theme } from "./menus.mjs";

// Never create a network channel or reuse Discord's message composer.
export function localDMs(host, key, on, notice, add, btn, earn, clearPanel) {
    let rail,
        page,
        native,
        prior,
        resize,
        url,
        frame,
        selected,
        cache = [],
        controller;
    const ar = () => on("ArabicPlus");
    const t = (en, sa) => (ar() ? sa : en);
    const selector = '[class*="privateChannels_"]';
    function close() {
        resize?.disconnect();
        if (native) native.inert = prior;
        native = null;
        page?.remove();
        page = null;
        selected = undefined;
        rail?.shadowRoot
            .querySelectorAll("[aria-current]")
            .forEach((b) => b.removeAttribute("aria-current"));
    }
    function paint() {
        if (!rail) return;
        const shadow = rail.shadowRoot;
        shadow.replaceChildren();
        add(
            shadow,
            "style",
            theme +
                `
  :host{display:block;flex:none;max-height:28vh;overflow:auto;scrollbar-width:thin;padding:4px 8px}
  button{display:flex;width:100%;align-items:center;gap:10px;text-align:start;margin:1px 0;background:none;font-size:14px;padding:7px;color:var(--interactive-normal,#bcc1d0)}
  button:hover,button[aria-current]{background:var(--background-modifier-selected,#343744);color:white}
  img,i{width:32px;height:32px;border-radius:50%;object-fit:cover;background:#5060aa;display:grid;place-items:center;flex:none;font-style:normal}
  span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  small{display:block;font-size:11px;color:var(--text-muted,#a2adbf)}
  button:first-of-type{font-size:12px;justify-content:space-between}
  `,
        );
        const list = add(shadow, "div");
        list.dir = ar() ? "rtl" : "ltr";
        const create = btn(list, t("Local groups", "قروبات محلية"), () =>
            open(-1),
        );
        add(create, "strong", "+");
        cache.forEach((r, i) => {
            const item = btn(list, "", () => open(i));
            if (i === selected) item.setAttribute("aria-current", "page");
            if (r.photo?.startsWith("data:image/png;base64,"))
                add(item, "img").src = r.photo;
            else add(item, "i", r.title.slice(0, 1));
            const label = add(item, "span");
            label.textContent = r.title;
            add(
                label,
                "small",
                String(r.ids.length + 1) + t(" members", " أعضاء"),
            );
        });
    }
    function refresh() {
        cache = [];
        try {
            const data = JSON.parse(localStorage.getItem(key()) || "[]");
            if (Array.isArray(data)) cache = data;
        } catch {}
        paint();
    }
    function position() {
        if (!native || !page) return;
        const r = native.getBoundingClientRect();
        Object.assign(page.style, {
            left: r.left + "px",
            top: r.top + "px",
            width: r.width + "px",
            height: r.height + "px",
        });
    }
    function open(i) {
        if (!rail?.isConnected || !on("FakeGroup")) return false;
        const nav = rail.parentElement;
        let content =
            document.querySelector("#mc5mr-voice-page") ||
            [
                ...document.querySelectorAll(
                    '#app-mount main,#app-mount [class*="chat_"],#app-mount [class*="peopleColumn_"],#app-mount [class*="chatContent_"]',
                ),
            ].find(
                (n) =>
                    !n.contains(nav) &&
                    !nav.contains(n) &&
                    n.offsetWidth > 180 &&
                    n.offsetHeight > 150,
            );
        if (!content) return false;
        while (
            content.parentElement &&
            content.parentElement.id !== "app-mount" &&
            !content.parentElement.contains(nav) &&
            content.parentElement.offsetWidth >= content.offsetWidth &&
            content.parentElement.offsetHeight >= content.offsetHeight
        )
            content = content.parentElement;
        close();
        clearPanel();
        url = location.href;
        native = content;
        prior = native.inert;
        native.inert = true;
        page = add(document.body, "div");
        page.id = "kyve-local-chat";
        page.style.cssText =
            "position:fixed;z-index:99;background:var(--background-primary,#1a1c23);overflow:auto";
        const shadow = page.attachShadow({ mode: "open" });
        add(
            shadow,
            "style",
            theme +
                `
  .local{height:100%;display:flex;flex-direction:column;padding:0 18px 16px;gap:10px}
  .local header{height:48px;flex:none;padding:0;display:flex;align-items:center;justify-content:space-between}
  .local .groups{flex:1;min-height:260px;display:flex;flex-direction:column}
  .local :is(.gList,.gLog){flex:1;height:auto;background:transparent}
  .local .gLog .gRow{margin:6px 0;font-size:16px}
  .local .gLog .gRow:hover{background:#858ea30d}
  .local .gLog button:not(:focus){opacity:.4}
  .local .gLog img,.local .gLog i{width:40px;height:40px}
  .local .groups>.gRow:last-child input{padding:14px;background:var(--channeltextarea-background,#282c38)}
  `,
        );
        const box = add(shadow, "div");
        box.className = "local";
        const head = add(box, "header");
        add(head, "strong", t("Local group · only you", "قروب محلي · عندك بس"));
        btn(head, "×", close);
        const stop = (e) => {
            e.stopPropagation();
            if (e.type === "keydown" && e.key === "Escape") close();
        };
        for (const event of ["keydown", "keyup", "keypress", "paste"])
            shadow.addEventListener(event, stop);
        position();
        resize = new ResizeObserver(position);
        resize.observe(content);
        resize.observe(nav);
        groups(box, host, key(), ar(), notice, add, btn, earn, {
            index: i,
            save: refresh,
            select: (index) => {
                selected = index;
                paint();
            },
        });
        shadow.querySelector("input[type=text]")?.focus();
        return true;
    }
    function sync() {
        frame = 0;
        const nav = document.querySelector(selector);
        if (page && (url !== location.href || !native?.isConnected || !nav))
            close();
        if (!nav) {
            rail?.remove();
            rail = null;
            return;
        }
        if (rail?.parentElement === nav) return;
        rail?.remove();
        rail = document.createElement("div");
        rail.id = "kyve-local-rooms";
        rail.attachShadow({ mode: "open" });
        const search = nav.querySelector('[class*="searchBar_"]');
        if (search?.parentElement === nav) search.after(rail);
        else nav.prepend(rail);
        refresh();
    }
    function start(signal) {
        controller = signal;
        const observer = new MutationObserver((records) => {
            if (frame || signal.aborted) return;
            if (
                rail?.isConnected &&
                (!page || (native?.isConnected && url === location.href))
            )
                return;
            if (
                !rail &&
                !records.some((r) =>
                    [...r.addedNodes].some(
                        (n) =>
                            n.nodeType === 1 &&
                            (n.matches(selector) || n.querySelector(selector)),
                    ),
                )
            )
                return;
            frame = requestAnimationFrame(sync);
        });
        observer.observe(
            document.querySelector("#app-mount") || document.body,
            { childList: true, subtree: true },
        );
        window.addEventListener("resize", position, { signal });
        window.addEventListener("popstate", close, { signal });
        document.addEventListener(
            "click",
            (e) => {
                if (
                    page &&
                    !e.composedPath().includes(rail) &&
                    e.target.closest?.("a[href]," + selector)
                )
                    close();
            },
            { capture: true, signal },
        );
        signal.addEventListener("abort", () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
            frame = 0;
            close();
            rail?.remove();
            rail = null;
            cache = [];
        });
        sync();
    }
    return {
        start,
        open,
        refresh,
        reset() {
            close();
            if (controller && !controller.aborted) refresh();
        },
    };
}
