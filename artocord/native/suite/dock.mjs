// SPDX-License-Identifier: GPL-3.0-or-later
const names = {
    VoiceLock: "تثبيت الروم",
    FollowList: "إدارة الفولو",
    GameActivityToggle: "نشاط الألعاب",
    VoiceReplayBuffer: "Replay Buffer",
    FakeMute: "فيك ميوت",
    FakeMuteDeaf: "فيك ميوت ودفن",
    FakeDeaf: "فيك دفن",
    FakeCamera: "فيك كاميرا",
    BetterScreenshare: "إعدادات الشير",
    BetterMicrophone: "إعدادات المايك",
};
const dockOrder = [
    "BetterMicrophone",
    "BetterScreenshare",
    "FakeMute",
    "FakeDeaf",
    "FakeMuteDeaf",
    "FakeCamera",
];
const rules = `
[data-kyve-collapsed]{display:none!important}
.vc-vrb-icon-button[data-kyve-collapsed]{display:flex!important;position:absolute!important;opacity:0!important;pointer-events:none!important;width:1px!important;height:1px!important;overflow:hidden!important}
.vc-mc5mr-voice-dock[data-kyve-grid]{grid-template-columns:repeat(auto-fit,minmax(30%,1fr));}
.kyve-avatar-trigger{display:grid;place-items:center;width:30px;height:30px;flex:0 0 30px;align-self:center;border-radius:50%;padding:2px;cursor:pointer;background:transparent;color:var(--interactive-normal,#ddd)}
.kyve-avatar-trigger:is(:hover,:focus-visible,[aria-expanded=true]){box-shadow:0 0 0 2px #8794ff}
.kyve-avatar-trigger img{width:26px;height:26px;border-radius:50%}
`;
export function dock(host, account, on, add, theme) {
    const common = host.Webpack.Common;
    // Preserve the native controls and their own menus, hotkeys and tooltips.
    for (const id of Object.keys(names)) {
        if (id === "BetterMicrophone" || id === "BetterScreenshare") continue;
        const plugin = host.Plugins?.plugins?.[id],
            original = plugin?.userAreaButton;
        if (!original?.render) continue;
        plugin.userAreaButton = {
            ...original,
            render(props) {
                const h = common.React.createElement;
                return on("AvatarDock")
                    ? h(
                          "span",
                          {
                              "data-kyve-control": id,
                              style: { display: "contents" },
                          },
                          h(original.render, props),
                      )
                    : h(original.render, props);
            },
        };
    }
    let opened, observer, style, trigger, frame, owner;

    const marked = new Set();

    function restore() {
        for (const n of marked) {
            n.removeAttribute("data-kyve-collapsed");
            n.removeAttribute("data-kyve-grid");
        }
        marked.clear();
    }
    function hide(n, hidden) {
        marked.add(n);
        n.toggleAttribute("data-kyve-collapsed", hidden);
    }
    function action(node) {
        const selector =
            'button,[role="button"],[role="switch"],[role="checkbox"],[tabindex="0"]';
        return node?.matches(selector)
            ? node
            : node?.querySelector(selector) || node?.firstElementChild;
    }
    function scan() {
        const found = new Map();
        if (!trigger?.isConnected || !style) return found;
        const group =
            trigger.closest('[class*="buttons_"]') || trigger.parentElement;
        const grid = group.querySelector(".vc-mc5mr-voice-dock");
        for (const n of group.querySelectorAll("[data-kyve-control]")) {
            const id = n.dataset.kyveControl;
            if (!n.firstElementChild) continue;
            if (grid && dockOrder.includes(id)) {
                hide(n, true);
                continue;
            }
            found.set(id, n);
        }
        if (grid) {
            const cells = Array.from(grid.children);
            for (const [i, n] of cells.entries()) {
                const id =
                    dockOrder.find(
                        (k) => names[k] === n.getAttribute("aria-label"),
                    ) || dockOrder[i];
                if (id) found.set(id, n);
            }
            marked.add(grid);
            grid.setAttribute("data-kyve-grid", "");
            hide(
                grid,
                cells.length > 0 &&
                    cells.every((n) => [...found.values()].includes(n)),
            );
        }
        const replay = document.querySelector(
            '[data-voice-replay-buffer="button"] .vc-vrb-icon-button',
        );
        if (replay) found.set("VoiceReplayBuffer", replay);
        for (const n of found.values()) hide(n, true);
        for (const n of marked) if (!n.isConnected) marked.delete(n);
        return found;
    }
    function close() {
        opened?.abort();
        opened = null;
        trigger?.setAttribute("aria-expanded", "false");
    }
    function toggle() {
        if (opened) return close();
        const found = scan();
        opened = new AbortController();
        const { signal } = opened;
        trigger.setAttribute("aria-expanded", "true");
        const hostNode = add(document.body, "div");
        hostNode.id = "kyve-avatar-menu";
        signal.addEventListener("abort", () => hostNode.remove());
        const shadow = hostNode.attachShadow({ mode: "open" });
        add(
            shadow,
            "style",
            theme +
                `
        section{top:auto;right:auto;width:min(251px,calc(100vw - 16px));padding:8px;max-height:calc(100dvh - 80px)}
        strong{display:block;padding:5px 9px}p{font-size:12px;margin:0 9px 7px}
        button{display:flex;align-items:center;gap:10px;margin:1px 0;background:transparent;width:100%;font-size:14px;padding:8px 10px;text-align:start}
        button[aria-pressed=true]{background:#7381ff22;color:#acb8ff}
        button:disabled{opacity:.48;cursor:default;background:none}
        svg{width:18px;height:18px;flex:none}small{margin-inline-start:auto;font-size:12px}
        `,
        );
        const list = add(shadow, "section");
        list.setAttribute("role", "dialog");
        list.setAttribute("aria-label", "أزرار الحساب");
        add(list, "strong", "أزرار الحساب");

        for (const [id, title] of Object.entries(names)) {
            const node = found.get(id);
            const row = add(list, "button");
            const svg = node?.querySelector("svg");
            if (svg) {
                const copy = svg.cloneNode(true);
                copy.setAttribute("aria-hidden", "true");
                row.append(copy);
            }
            add(row, "span", title);
            const target = action(node);
            const disabled =
                !target || target.matches(':disabled,[aria-disabled="true"]');
            row.disabled = disabled;
            row.title = id;
            const state =
                target?.getAttribute("aria-checked") ??
                target?.getAttribute("aria-pressed");
            if (disabled) add(row, "small", "غير مفعّل");
            else if (state === "true" || state === "false") {
                row.setAttribute("aria-pressed", state);
                add(row, "small", state === "true" ? "مفعّل" : "متوقف");
            }
            row.onclick = () => {
                const current = action(scan().get(id));
                close();
                if (
                    !current?.isConnected ||
                    current.matches(':disabled,[aria-disabled="true"]')
                )
                    return;
                current.click();
            };
        }
        function place() {
            const r = trigger.getBoundingClientRect();
            list.style.left =
                Math.max(
                    8,
                    Math.min(innerWidth - list.offsetWidth - 8, r.left - 8),
                ) + "px";
            list.style.bottom =
                Math.min(
                    innerHeight - list.offsetHeight - 8,
                    innerHeight - r.top + 8,
                ) + "px";
        }
        place();
        list.querySelector("button:enabled")?.focus({ preventScroll: true });
        document.addEventListener(
            "pointerdown",
            (e) => {
                if (
                    !e.composedPath().includes(hostNode) &&
                    !trigger.contains(e.target)
                )
                    close();
            },
            { capture: true, signal },
        );
        window.addEventListener("resize", close, { signal });
        document.addEventListener(
            "keydown",
            (e) => {
                if (e.key === "Escape") {
                    e.stopPropagation();
                    close();
                    trigger?.focus();
                }
                if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
                const rows = [...list.querySelectorAll("button:enabled")];
                if (!rows.length) return;
                e.preventDefault();
                rows[
                    (rows.indexOf(shadow.activeElement) +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        rows.length) %
                        rows.length
                ].focus();
            },
            { capture: true, signal },
        );
    }
    function sync() {
        if (!style || !trigger) return;
        if (owner !== account()) {
            close();
            owner = account();
        }
        const user = common.UserStore?.getCurrentUser?.();
        const url = user?.getAvatarURL?.(null, 64, false);
        if (url && trigger.firstChild?.src !== url) {
            const img = document.createElement("img");
            img.alt = "";
            img.src = url;
            trigger.replaceChildren(img);
        } else if (!url) trigger.textContent = user?.username?.[0] || "☰";
        scan();
    }
    function attach(el) {
        close();
        observer?.disconnect();
        restore();
        trigger = el;
        if (!el || !style) return;
        sync();
        observer = new MutationObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(scan);
        });
        observer.observe(
            el.closest('[class*="panels_"]') ||
                el.closest('[class*="buttons_"]') ||
                el.parentElement,
            { childList: true, subtree: true },
        );
    }
    const icon = () => common.React.createElement("span", null, "☰");
    return {
        button: {
            icon,
            priority: -90,
            render: () =>
                common.React.createElement("button", {
                    className: "kyve-avatar-trigger",
                    ref: attach,
                    onClick: toggle,
                    title: "أزرار الحساب",
                    "aria-label": "أزرار الحساب",
                    "aria-expanded": false,
                }),
        },
        start(signal) {
            style = add(document.head, "style", rules);
            owner = null;
            if (trigger) attach(trigger);
            common.UserStore?.addChangeListener?.(sync);
            signal.addEventListener("abort", () => {
                common.UserStore?.removeChangeListener?.(sync);
                cancelAnimationFrame(frame);
                attach(null);
                style.remove();
                style = null;
            });
        },
    };
}
