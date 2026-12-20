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
        clearInterval(view?.poll);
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
        if (owner && owner !== account()) {
            engine?.stopLocal();
            if (on("ShareCover"))
                void window.ArtocordNative?.coverStage?.(null).catch(() => {});
        }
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
    async function stage() {
        const id = owner;
        const blob = await db.get(key("image"));
        if (!blob) throw Error("اختر صورة في ShareCover أولًا");
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = 1600;
        canvas.height = 900;
        const ctx = canvas.getContext("2d"),
            scale = Math.min(1600 / bitmap.width, 900 / bitmap.height);
        ctx.fillRect(0, 0, 1600, 900);
        ctx.drawImage(
            bitmap,
            (1600 - bitmap.width * scale) / 2,
            (900 - bitmap.height * scale) / 2,
            bitmap.width * scale,
            bitmap.height * scale,
        );
        bitmap.close();
        const png = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/png"),
        );
        const bytes = new Uint8Array(await png.arrayBuffer());
        if (id !== owner || !on("ShareCover")) return;
        if (!window.ArtocordNative?.coverStage)
            throw Error("تحتاج نسخة سطح المكتب");
        await window.ArtocordNative.coverStage(bytes);
        notice("شارك نافذة KyveCover بنفسك. لم يتم تغيير بثك الحالي.");
    }
    function coverButton(panel) {
        const button = btn(
            panel,
            engine?.covered
                ? "استعادة البث"
                : engine?.sharing
                  ? "عرض الصورة"
                  : "فتح نافذة KyveCover",
            () =>
                engine?.sharing || engine?.covered
                    ? photo(!!engine?.covered)
                    : stage(),
        );
        button.dataset.cover = "1";
        const view = views.get(panel);
        if (view)
            view.poll = setInterval(() => {
                button.textContent = engine?.covered
                    ? "استعادة البث"
                    : engine?.sharing
                      ? "عرض الصورة"
                      : "فتح نافذة KyveCover";
            }, 700);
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
        btn(panel, "إكمال بالرد", () => {
            if (!sessions.has(mode)) throw Error("أنشئ دعوة جديدة أولًا");
            return sessions.get(mode).finish(code.value);
        });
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
                    panel.querySelector("[data-report]")?.remove();
                    add(
                        panel,
                        "p",
                        issues.join("\n") || "لم يظهر تعارض معروف",
                    ).dataset.report = "1";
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
                    "للبث المكتبي شارك نافذة KyveCover من ديسكورد. اضغط Space داخلها لاختيار نافذة، ثم Space أو Esc لإرجاع الصورة. لا تتحول المشاركة الجارية تلقائيًا. لا يُكتم الصوت.",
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
            if (["KyveStudio", "EchoStudio"].includes(name)) {
                const status = add(panel, "p");
                const input = add(panel, "select");
                input.setAttribute("aria-label", "مصدر المايك");
                add(input, "option", "مايك ويندوز الأساسي").value = "default";
                const sink = add(panel, "select");
                sink.setAttribute("aria-label", "مخرج الصوت");
                add(sink, "option", "معاينة بالسماعة • 8 ثوانٍ").value = "";
                async function devices() {
                    const list =
                        await navigator.mediaDevices?.enumerateDevices();
                    if (!list || !input.isConnected) return;
                    for (const d of list) {
                        if (
                            !d.deviceId ||
                            ["communications", "default"].includes(d.deviceId)
                        )
                            continue;
                        const select =
                            d.kind === "audioinput" && !engine?.virtual(d)
                                ? input
                                : d.kind === "audiooutput" && engine?.virtual(d)
                                  ? sink
                                  : null;
                        if (!select) continue;
                        let o = [...select.options].find(
                            (n) => n.value === d.deviceId,
                        );
                        if (!o) {
                            o = add(select, "option");
                            o.value = d.deviceId;
                        }
                        o.textContent = d.label || "مايك " + o.index;
                    }
                }
                void devices().catch(() => {});
                const run = btn(panel, "تجربة المايك", async () => {
                    if (engine?.local) {
                        engine.stopLocal();
                        paint();
                        return;
                    }
                    const current = engine;
                    run.disabled = true;
                    try {
                        await current.route(input.value, sink.value);
                        if (!run.isConnected && !current.routed)
                            current.stopLocal();
                        await devices();
                    } finally {
                        run.disabled = false;
                        paint();
                    }
                });
                function paint() {
                    if (!engine) return;
                    status.textContent = engine.local
                        ? (engine.routed
                              ? "إرسال للكيبل من "
                              : "معاينة محلية من ") + engine.local
                        : engine.mic
                          ? "التأثير على مايك WebRTC"
                          : "لا يوجد إرسال WebRTC نشط";
                    input.disabled = sink.disabled = !!engine.local;
                    run.textContent = engine.local
                        ? "إيقاف الصوت المحلي"
                        : sink.value
                          ? "إرسال إلى الكيبل"
                          : "تجربة المايك";
                }
                sink.onchange = paint;
                paint();
                view.poll = setInterval(paint, 500);
                add(
                    panel,
                    "p",
                    "استخدم سماعة رأس للمعاينة. لويندوز اختر مخرج الكيبل الافتراضي هنا ومدخله في ديسكورد. الإرسال للكيبل مستمر حتى توقفه.",
                );
            }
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
        root.id = "kyve177";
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
        if (k === "ShareCover")
            void window.ArtocordNative?.coverStage?.(null).catch(() => {});
        if (k === "KyveStudio" || k === "EchoStudio") engine?.stopLocal();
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
