// SPDX-License-Identifier: GPL-3.0-or-later
import { dock } from "./dock.mjs";
import { descriptions, ranges, sanitize, report } from "./model.mjs";
import { keyboard, zoom, drag } from "./ui.mjs";
import { media } from "./media.mjs";
import { header, theme, units } from "./menus.mjs";
import { peer } from "./peer.mjs";
export function suite(host) {
    const active = new Map(),
        on = (k) => active.has(k),
        common = host.Webpack.Common,
        db = host.Api.DataStore;
    const config = sanitize(),
        sessions = new Map();
    let root,
        popupEvents,
        panel,
        island,
        mini,
        toast,
        timer,
        style,
        engine,
        owner,
        serial = 0,
        noticeText = "",
        echoSaved = 20;
    const account = () => common.UserStore?.getCurrentUser?.()?.id || "guest";
    const key = (k) => "kyve175." + owner + "." + k;
    const save = () =>
        db
            .set(key("controls"), { ...config })
            .catch(() => notice("تعذر الحفظ"));
    function add(parent, tag, label = "", fn) {
        const n = document.createElement(tag);
        n.textContent = label;
        parent.append(n);
        if (fn)
            n.onclick = () =>
                Promise.resolve()
                    .then(fn)
                    .catch((e) => notice(e.message || "تعذّر التنفيذ"));
        return n;
    }
    const btn = (parent, label, fn) => add(parent, "button", label, fn);
    function notice(msg) {
        if (!root) return;
        clearTimeout(timer);
        toast.textContent = msg;
        toast.hidden = false;
        timer = setTimeout(() => {
            toast.hidden = true;
        }, 4200);
    }
    function css() {
        style.textContent =
            (on("ArabicPlus")
                ? '[id^="message-content-"],[data-slate-editor=true]{unicode-bidi:plaintext;text-align:match-parent}[id^="message-content-"]:lang(ar),[id^="message-content-"]{line-height:1.55;font-family:var(--font-primary),Tahoma,Arial,sans-serif}'
                : "") +
            (on("KyveGlass")
                ? "#app-mount :is([role=menu],[role=dialog] > div:first-child,[class^=panels_]){background-color:rgba(26,27,38,.83);backdrop-filter:blur(" +
                  config.glass +
                  "px)}"
                : "") +
            (on("SmoothAnimations")
                ? "@media(prefers-reduced-motion:no-preference){@keyframes ky175in{from{opacity:0;translate:0 4px}}#app-mount :is([role=menu],[role=dialog]){animation:ky175in " +
                  config.motion +
                  "ms ease-out}}"
                : "");
    }
    function audio(action) {
        const controls = host.Webpack.findByProps?.(
            "toggleSelfMute",
            "toggleSelfDeaf",
        );
        if (!controls) throw Error("التحكم غير متاح");
        if (action === "mute") controls.toggleSelfMute();
        else controls.toggleSelfDeaf();
    }
    function status() {
        const id = common.SelectedChannelStore?.getVoiceChannelId?.();
        const room = common.ChannelStore?.getChannel?.(id)?.name || "مكالمة";
        const state =
            (common.MediaEngineStore?.isSelfMute?.() ? " · مكتوم" : "") +
            (common.MediaEngineStore?.isSelfDeaf?.() ? " · صامت" : "");
        if (mini) {
            mini.hidden = !id;
            mini.firstChild.textContent = room + state;
        }
        if (island) {
            const song = common.PresenceStore?.getActivities?.(account())?.find(
                (a) => a.type === 2,
            );
            island.textContent =
                noticeText ||
                [id ? room + state : "Kyve", song?.details]
                    .filter(Boolean)
                    .join("  ♫  ");
        }
    }
    const views = new Map();
    function dispose(box) {
        const view = views.get(box);
        if (view?.preview) URL.revokeObjectURL(view.preview);
        views.delete(box);
        box.replaceChildren();
    }
    function clearPanel() {
        popupEvents?.abort();
        dispose(panel);
        panel.hidden = true;
    }
    function updateViews() {
        for (const [box, view] of [...views]) {
            if (box !== panel) populate(view.name, box);
        }
    }
    function settings(name) {
        const React = common.React;
        const ref = React.useRef(null);
        React.useLayoutEffect(() => {
            const el = ref.current;
            const shadow = el.shadowRoot || el.attachShadow({ mode: "open" });
            shadow.replaceChildren();
            add(shadow, "style", theme);
            const box = add(shadow, "article");
            populate(name, box);
            return () => dispose(box);
        }, [name]);
        return React.createElement("div", { ref, "data-kyve-settings": name });
    }
    function open(name, anchor) {
        if (!root || !on(name)) return;
        const same = views.get(panel)?.name === name;
        clearPanel();
        if (same) return;
        panel.hidden = false;
        populate(name, panel);
        const rect = anchor?.getBoundingClientRect();
        panel.style.right =
            Math.max(
                10,
                Math.min(
                    innerWidth - panel.offsetWidth - 10,
                    innerWidth - (rect?.right ?? innerWidth - 14),
                ),
            ) + "px";
        popupEvents = new AbortController();
        const opts = { capture: true, signal: popupEvents.signal };
        document.addEventListener(
            "pointerdown",
            (e) => {
                const path = e.composedPath();
                if (!path.includes(panel) && !path.includes(anchor))
                    clearPanel();
            },
            opts,
        );
        document.addEventListener(
            "keydown",
            (e) => {
                if (e.key === "Escape") {
                    e.stopPropagation();
                    clearPanel();
                    anchor?.focus();
                }
            },
            opts,
        );
        window.addEventListener("resize", clearPanel, opts);
        panel.querySelector("button")?.focus();
    }
    function disconnect(k) {
        sessions.get(k)?.stop();
        sessions.delete(k);
    }
    function reset() {
        const token = ++serial;
        owner = account();
        for (const k of sessions.keys()) disconnect(k);
        Object.assign(config, sanitize());
        echoSaved = 20;
        clearPanel();
        updateViews();
        css();
        engine?.update();
        void db
            .get(key("controls"))
            .then((raw) => {
                if (token === serial && root) {
                    Object.assign(config, sanitize(raw));
                    updateViews();
                    engine?.update();
                    css();
                }
            })
            .catch(() => {});
    }
    function coverButton(panel) {
        const button = btn(
            panel,
            engine?.covered ? "استعادة البث" : "عرض الصورة",
            () => photo(!!engine?.covered),
        );
        button.dataset.cover = "1";
    }
    function photo(restore = false) {
        if (!on("ShareCover")) throw Error("فعّل ShareCover");
        const id = owner;
        return db
            .get(key("image"))
            .then((blob) => {
                if (id !== owner || !engine) throw Error("تغيّر الحساب");
                if (restore !== engine.covered) throw Error("تغيرت حالة الشير");
                return engine.toggle(blob);
            })
            .then((visible) => {
                for (const box of views.keys())
                    for (const b of box.querySelectorAll("[data-cover]"))
                        b.textContent = visible ? "استعادة البث" : "عرض الصورة";
                notice(
                    visible
                        ? "تم تبديل مسار الفيديو، تحقق من المشاهد"
                        : "عاد البث",
                );
            });
    }
    function links(mode, panel) {
        const deck = mode === "KyveDeck";
        add(
            panel,
            "p",
            "نفس الشبكة · تبادل الأكواد بقناة خاصة مع جهاز موثوق فقط. تتضمن معلومات اتصال محلية وتنتهي الدعوة خلال ٣ دقائق.",
        );
        const code = add(panel, "textarea");
        code.placeholder = "دعوة أو رد";
        code.dir = "ltr";
        const label = add(panel, "p", sessions.has(mode) ? "جلسة موجودة" : "");
        const create = () => {
            disconnect(mode);
            let p;
            p = peer(
                mode,
                (msg) => {
                    if (
                        sessions.get(mode) !== p ||
                        !on(mode) ||
                        owner !== account()
                    )
                        return;
                    if (deck) {
                        const store = common.MediaEngineStore;
                        if (
                            msg.action === "mute" &&
                            store?.isSelfMute?.() === false
                        )
                            audio("mute");
                        if (
                            msg.action === "deaf" &&
                            store?.isSelfDeaf?.() === false
                        )
                            audio("deaf");
                        if (msg.action === "cover" && engine && !engine.covered)
                            void photo().catch((e) => notice(e.message));
                        if (
                            on("EchoStudio") &&
                            ["wet", "dry"].includes(msg.action)
                        ) {
                            if (config.echo) echoSaved = config.echo;
                            config.echo = msg.action === "wet" ? echoSaved : 0;
                            engine?.update();
                        }
                    } else if (msg.action === "wave")
                        notice("👋 تحية من الطرف المقترن");
                    else if (
                        msg.action === "preset" &&
                        confirm("تطبيق إعدادات الصوت من الطرف المقترن؟")
                    ) {
                        const values = sanitize(msg.values);
                        for (const k of Object.keys(values).slice(0, 7))
                            config[k] = values[k];
                        engine?.update();
                        save();
                        notice("تم تطبيق الصوت");
                    }
                },
                (s) => {
                    label.textContent = s;
                    notice(mode + " · " + s);
                    if (s === "مغلق" && sessions.get(mode) === p)
                        sessions.delete(mode);
                },
            );
            sessions.set(mode, p);
            return p;
        };
        btn(panel, "دعوة جديدة", async () => {
            code.value = await create().offer();
            code.select();
        });
        if (!deck)
            btn(panel, "قبول وإنشاء رد", async () => {
                code.value = await create().answer(code.value);
                code.select();
            });
        btn(panel, "نسخ", () => navigator.clipboard.writeText(code.value));
        btn(panel, "إكمال بالرد", () => sessions.get(mode).finish(code.value));
        btn(panel, "قطع الاتصال", () => disconnect(mode));
        if (!deck) {
            btn(panel, "👋", () => sessions.get(mode).send({ action: "wave" }));
            btn(panel, "إرسال إعدادات الصوت", () =>
                sessions.get(mode).send({ action: "preset", values: config }),
            );
        }
    }
    function populate(name, panelBox) {
        const popup = panelBox === panel;
        dispose(panelBox);
        const view = { name };
        views.set(panelBox, view);
        panelBox.dataset.plugin = name;
        if (!on(name)) {
            add(panelBox, "p", "فعّل الإضافة من قائمة الإضافات لاستخدامها.");
            return;
        }
        {
            const panel = panelBox;
            if (popup) {
                panel.setAttribute("aria-label", name);
                const head = add(panel, "header");
                add(head, "strong", name);
                btn(head, "×", clearPanel).setAttribute("aria-label", "إغلاق");
            }
            add(panel, "p", descriptions[name]);
            if (name === "QuickPanel" || name === "MiniCall") {
                btn(panel, "المايك", () => audio("mute"));
                btn(panel, "السماعة", () => audio("deaf"));
                if (on("ShareCover")) coverButton(panel);
            }
            if (name === "PluginDoctor")
                btn(panel, "افحص الآن", () => {
                    const issues = report(
                        host.Plugins.plugins,
                        host.Api.Settings.SettingsStore.plain.plugins,
                    );
                    add(panel, "p", issues.join("\n") || "لم يظهر تعارض معروف");
                });
            if (["KyveDeck", "KyveLink"].includes(name)) links(name, panel);
            if (name === "ShareCover") {
                const image = add(panel, "img");
                function show(blob) {
                    if (!image.isConnected || !blob) return;
                    if (view.preview) URL.revokeObjectURL(view.preview);
                    image.src = view.preview = URL.createObjectURL(blob);
                }
                void db.get(key("image")).then(show);
                const picker = add(panel, "input");
                picker.type = "file";
                picker.accept = "image/png,image/jpeg,image/webp";
                picker.onchange = async () => {
                    const f = picker.files[0];
                    if (!f) return;
                    if (
                        !/^image\/(png|jpeg|webp)$/.test(f.type) ||
                        f.size > 5 * 1024 * 1024
                    )
                        return notice("اختر صورة حتى 5 MB");
                    try {
                        const bitmap = await createImageBitmap(f);
                        bitmap.close();
                        if (!picker.isConnected) return;
                        await db.set(key("image"), f);
                        show(f);
                    } catch {
                        notice("تعذّر حفظ الصورة");
                    }
                };
                add(
                    panel,
                    "p",
                    "لا يخفي الصوت. تأكد من المشاهد. تعطيل الإضافة يعيد الصورة الحية.",
                );
                coverButton(panel);
            }
            const controls =
                {
                    KyveStudio: ["bass", "mid", "treble", "compression"],
                    EchoStudio: ["delay", "feedback", "echo"],
                    KyveGlass: ["glass"],
                    SmoothAnimations: ["motion"],
                }[name] || [];
            if (["KyveStudio", "EchoStudio"].includes(name))
                add(
                    panel,
                    "p",
                    engine?.mic
                        ? "مرتبط بمسار المايك"
                        : "لا يوجد مسار مدعوم نشط",
                );
            for (const k of controls) {
                const [title, unit] = units[k];
                const label = add(panel, "label", title),
                    value = add(label, "bdi", config[k] + " " + unit),
                    slider = add(panel, "input");
                value.dir = "ltr";
                slider.setAttribute("aria-label", title);
                slider.type = "range";
                slider.min = ranges[k][0];
                slider.max = ranges[k][1];
                slider.value = config[k];
                slider.dir = "ltr";
                slider.oninput = () => {
                    config[k] = Number(slider.value);
                    value.textContent = slider.value + " " + unit;
                    css();
                    engine?.update();
                };
                slider.onchange = save;
            }
        }
    }
    function init() {
        root = add(document.body, "div");
        root.id = "kyve176";
        const shadow = root.attachShadow({ mode: "open" });
        add(shadow, "style", theme);
        style = add(document.head, "style");
        panel = add(shadow, "section");
        panel.setAttribute("role", "dialog");
        toast = add(shadow, "output");
        toast.hidden = true;
        common.UserStore?.addChangeListener?.(changed);
        reset();
    }
    function changed() {
        if (owner !== account()) reset();
    }
    function refresh() {
        clearPanel();
        css();
        const need = ["KyveStudio", "EchoStudio", "ShareCover"].some(on);
        if (!need) {
            engine?.stop();
            engine = null;
        } else {
            engine ??= media(on, config, notice);
            engine.update();
        }
        updateViews();
        if (!active.size) {
            ++serial;
            clearTimeout(timer);
            common.UserStore?.removeChangeListener?.(changed);
            root.remove();
            style.remove();
            root = null;
        }
    }
    const avatar = dock(host, account, on, add, theme);
    function start(k) {
        if (on(k)) return;
        if (!root) init();
        const controller = new AbortController(),
            { signal } = controller;
        active.set(k, controller);
        if (k === "AvatarDock") avatar.start(signal);
        if (k === "KeyboardFix")
            window.addEventListener("keydown", keyboard, {
                capture: true,
                signal,
            });
        if (k === "ShareZoom") zoom(signal);
        if (k === "KyveIsland" || k === "MiniCall") {
            if (k === "KyveIsland") {
                island = add(root.shadowRoot, "div", "Kyve");
                island.className = "island";
                const notify = () => {
                    noticeText = "رسالة موجهة لك";
                    status();
                    clearTimeout(timeout);
                    timeout = setTimeout(() => {
                        noticeText = "";
                        status();
                    }, 3000);
                };
                let timeout;
                const receive = (e) => {
                    if (e.message?.mentions?.some((u) => u.id === account()))
                        notify();
                };
                common.FluxDispatcher?.subscribe?.("MESSAGE_CREATE", receive);
                signal.addEventListener("abort", () => {
                    common.FluxDispatcher?.unsubscribe?.(
                        "MESSAGE_CREATE",
                        receive,
                    );
                    clearTimeout(timeout);
                    noticeText = "";
                    island.remove();
                    island = null;
                });
            } else {
                mini = add(root.shadowRoot, "aside");
                drag(add(mini, "div"), mini);
                btn(mini, "مايك", () => audio("mute"));
                btn(mini, "سماعة", () => audio("deaf"));
                signal.addEventListener("abort", () => {
                    mini.remove();
                    mini = null;
                });
            }
            const listener = () => status();
            for (const store of [
                common.SelectedChannelStore,
                common.MediaEngineStore,
                k === "KyveIsland" && common.PresenceStore,
            ]) {
                store?.addChangeListener?.(listener);
                signal.addEventListener("abort", () =>
                    store?.removeChangeListener?.(listener),
                );
            }
            status();
        }
        refresh();
    }
    function stop(k) {
        if (!on(k)) return;
        disconnect(k);
        active.get(k).abort();
        active.delete(k);
        refresh();
    }
    return Object.entries(descriptions).map(([name, description]) => ({
        name,
        description,
        authors: [{ name: "Mc5mr", id: 523157034141745153n }],
        enabledByDefault: false,
        settingsAboutComponent: () => settings(name),
        headerBarButton: header(name, common, host.Api, open),
        userAreaButton: name === "AvatarDock" ? avatar.button : undefined,
        start: () => start(name),
        stop: () => stop(name),
    }));
}
