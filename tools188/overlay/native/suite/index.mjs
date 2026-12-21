// SPDX-License-Identifier: GPL-3.0-or-later
import { dmControls } from "./dm.mjs";
import { matchInput, selectInput } from "./mic.mjs";
import { extras } from "./extras.mjs";
import { nativeCover, desktopStream } from "./share.mjs";
import { arabic, help, wording, label as arabicName } from "./arabic.mjs";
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
    const say = (text) => (on("ArabicPlus") ? wording(text) : text);
    const titleFor = (id) => (on("ArabicPlus") ? arabicName(id) : id);
    const textFor = (id) =>
        on("ArabicPlus") ? (help[id] ?? descriptions[id]) : descriptions[id];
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
    const dm = dmControls(host, notice, on, account);
    const key = (k) => "kyve175." + owner + "." + k;
    const dirty = new Set();
    let loading = false,
        deferredSave = false;
    const save = () => {
        if (loading) {
            deferredSave = true;
            return;
        }
        return db
            .set(key("controls"), sanitize(config))
            .catch(() => notice("تعذر الحفظ"));
    };
    function add(parent, tag, label = "", fn) {
        const n = document.createElement(tag);
        n.textContent = say(label);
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
    const tools = extras({
        on,
        key,
        common,
        add,
        btn,
        notice,
        config,
        titleFor,
        update: () => engine?.update(),
    });
    function css() {
        style.textContent =
            (on("ArabicPlus")
                ? '[id^="message-content-"],[data-slate-editor=true]{unicode-bidi:plaintext;text-align:match-parent}[id^="message-content-"]:lang(ar),[id^="message-content-"]{line-height:1.55;font-family:var(--font-primary),Tahoma,Arial,sans-serif}'
                : "") +
            (on("KyveGlass")
                ? "html:not([data-kyve-lite]) #app-mount :is([role=menu],[role=dialog] > div:first-child,[class^=panels_]){background-color:rgba(26,27,38,.83);backdrop-filter:blur(" +
                  config.glass +
                  "px)}"
                : "") +
            (on("SmoothAnimations")
                ? "@media(prefers-reduced-motion:no-preference){@keyframes ky175in{from{opacity:0;translate:0 4px}}html:not([data-kyve-lite]) #app-mount :is([role=menu],[role=dialog]){animation:ky175in " +
                  config.motion +
                  "ms ease-out}}"
                : "");
    }
    function audio(action) {
        const controls =
            common.MediaEngineActions?.toggleSelfMute &&
            common.MediaEngineActions?.toggleSelfDeaf
                ? common.MediaEngineActions
                : host.Webpack.findByProps?.(
                      "toggleSelfMute",
                      "toggleSelfDeaf",
                  );
        if (!controls) throw Error("التحكم غير متاح");
        if (action === "mute") controls.toggleSelfMute();
        else controls.toggleSelfDeaf();
    }
    let statusFrame = 0, statusUsers = 0;
    function scheduleStatus() {
        if (document.hidden || statusFrame) return;
        statusFrame = requestAnimationFrame(() => {
            statusFrame = 0;
            status();
        });
    }
    function trackStatus(k, signal) {
        const stores = [common.SelectedChannelStore, common.MediaEngineStore];
        if (++statusUsers === 1) {
            for (const store of stores) store?.addChangeListener?.(scheduleStatus);
            document.addEventListener("visibilitychange", scheduleStatus);
        }
        if (k === "KyveIsland") common.PresenceStore?.addChangeListener?.(scheduleStatus);
        signal.addEventListener("abort", () => {
            if (k === "KyveIsland") common.PresenceStore?.removeChangeListener?.(scheduleStatus);
            if (--statusUsers) return;
            for (const store of stores) store?.removeChangeListener?.(scheduleStatus);
            document.removeEventListener("visibilitychange", scheduleStatus);
            cancelAnimationFrame(statusFrame);
            statusFrame = 0;
        }, {once:true});
    }
    function status() {
        if (document.hidden || (!island && !mini)) return;
        const id = common.SelectedChannelStore?.getVoiceChannelId?.();
        const room = common.ChannelStore?.getChannel?.(id)?.name || "مكالمة";
        const state =
            (common.MediaEngineStore?.isSelfMute?.() ? " · مكتوم" : "") +
            (common.MediaEngineStore?.isSelfDeaf?.() ? " · صامت" : "");
        if (mini) {
            if (mini.hidden !== !id) mini.hidden = !id;
            if (id && mini.firstChild.textContent !== room + state)
                mini.firstChild.textContent = room + state;
        }
        if (island) {
            const song = common.PresenceStore?.getActivities?.(account())?.find(
                (a) => a.type === 2,
            );
            const text =
                noticeText ||
                [id ? room + state : "Kyve", song?.details]
                    .filter(Boolean)
                    .join("  ♫  ");
            if (island.textContent !== text) island.textContent = text;
        }
    }
    const views = new Map();
    function dispose(box) {
        const view = views.get(box);
        if (view?.preview) URL.revokeObjectURL(view.preview);
        clearInterval(view?.poll);
        view?.cleanup?.();
        view?.release?.();
        views.delete(box);
        box.replaceChildren();
    }
    function clearPanel() {
        if (!panel) return;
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
        if (name === "SharePainter") {
            clearPanel();
            return tools.draw().catch(e => notice(e.message));
        }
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
        dirty.clear();
        dm.stop();
        cancelPending();
        if (owner && owner !== account()) {
            void restoreInput().catch((e) => notice(e.message));
            noticeText = "";
            status();
            engine?.stopLocal();
            closeOverlay();
            if (on("ShareCover")) desktop.stop();
        }
        owner = account();
        tools.reset();
        for (const k of sessions.keys()) disconnect(k);
        Object.assign(config, sanitize());
        echoSaved = 20;
        clearPanel();
        updateViews();
        css();
        engine?.update();
        loading = true;
        deferredSave = false;
        void db
            .get(key("controls"))
            .then((raw) => {
                if (token === serial && root) {
                    for (const [k, v] of Object.entries(sanitize(raw)))
                        if (!dirty.has(k)) config[k] = v;
                    updateViews();
                    engine?.update();
                    css();
                }
            })
            .catch(() => {})
            .finally(() => {
                if (token !== serial) return;
                loading = false;
                if (deferredSave) save();
            });
    }
    let linkedInput;
    async function restoreInput() {
        const prior = linkedInput;
        linkedInput = null;
        if (
            prior?.original &&
            mediaStore()?.getInputDeviceId?.() === prior.current
        )
            await selectInput(host, mediaStore(), {
                id: prior.original,
                name: "المايك السابق",
            });
    }
    const mediaStore = () =>
        common.MediaEngineStore ?? host.Webpack.findStore?.("MediaEngineStore");
    const pendingShare = () =>
        !!mediaStore()?.getGoLiveSource?.()?.desktopSource?.id &&
        !desktop.available &&
        !engine?.sharing;
    const desktop = nativeCover(
        () =>
            desktopStream(
                common.MediaEngineStore ??
                    host.Webpack.findStore?.("MediaEngineStore"),
                account(),
            ),
        (bytes) => window.ArtocordNative.coverStage(bytes),
        notice,
    );
    function covered() {
        return desktop.covered || !!engine?.covered;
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
        return bytes;
    }
    let queued = null;
    function cancelPending() {
        clearInterval(queued?.timer);
        queued = null;
    }
    async function queuePhoto() {
        if (queued) {
            cancelPending();
            notice("ألغيت انتظار الصورة");
            return;
        }
        if (!pendingShare() || covered()) return photo(covered());
        const source = mediaStore()?.getGoLiveSource?.()?.desktopSource?.id;
        const uid = owner;
        if (!(await db.get(key("image")))) throw Error("اختر صورة أول");
        if (queued || uid !== owner || !on("ShareCover")) return;
        const deadline = Date.now() + 60000;
        const timer = setInterval(() => {
            if (
                !on("ShareCover") ||
                owner !== uid ||
                mediaStore()?.getGoLiveSource?.()?.desktopSource?.id !==
                    source ||
                Date.now() >= deadline
            ) {
                cancelPending();
                notice("انتهى الانتظار بدون تبديل الصورة");
                return;
            }
            if (!switching && (desktop.available || engine?.sharing)) {
                cancelPending();
                void photo(false).catch((e) => notice(e.message));
            }
        }, 350);
        queued = { timer };
        notice("الصورة بانتظار اتصال البث. شاشتك للحين ظاهرة.");
    }
    const screenId = () => mediaStore()?.getGoLiveSource?.()?.desktopSource?.id;
    let overlay = null;
    function closeOverlay() {
        if (overlay)
            void window.ArtocordNative.coverStage(null).catch(() => {});
    }
    async function showOverlay(target) {
        if (switching || covered() || overlay) return;
        cancelPending();
        switching = true;
        const uid = owner;
        let timer;
        try {
            const bytes = await stage();
            if (!bytes || uid !== owner || !on("ShareCover")) return;
            if (target !== "manual" && screenId() !== target)
                throw Error("تغيّرت شاشة الشير");
            overlay = target;
            timer = setInterval(() => {
                if (
                    uid !== owner ||
                    !on("ShareCover") ||
                    (target !== "manual" && target !== screenId())
                )
                    closeOverlay();
            }, 500);
            await window.ArtocordNative.coverStage(bytes, target);
        } finally {
            clearInterval(timer);
            overlay = null;
            switching = false;
        }
    }
    function coverButton(panel) {
        const paint = () => {
            if (document.hidden) return;
            if (overlay) {
                button.disabled = false;
                button.textContent = "سكّر الصورة · Esc";
                return;
            }
            if (
                !covered() &&
                screenId()?.startsWith("screen:") &&
                !engine?.sharing
            ) {
                button.textContent = "غطّ شاشة الشير عندك بالصورة · Esc للرجوع";
                button.disabled = switching;
                return;
            }
            const waiting = !covered() && pendingShare();
            const caption = say(
                queued
                    ? "إلغاء انتظار الصورة · الشاشة ما زالت ظاهرة"
                    : covered()
                      ? "استعادة البث"
                      : waiting
                        ? "عرض الصورة أول ما يتصل البث"
                        : "عرض الصورة داخل الشير",
            );
            if (button.textContent !== caption) button.textContent = caption;
            button.disabled = switching;
        };
        const button = btn(panel, "", async () => {
            if (overlay) return closeOverlay();
            const id = screenId();
            if (!covered() && id?.startsWith("screen:") && !engine?.sharing)
                await showOverlay(id);
            else await queuePhoto();
            paint();
        });
        button.dataset.cover = "1";
        paint();
        const view = views.get(panel);
        if (view)
            view.poll = setInterval(() => {
                if (!document.hidden) paint();
            }, 500);
    }
    let switching = false;
    async function photo(restore = false) {
        if (!on("ShareCover") || !engine || switching) return;
        if (restore !== covered()) throw Error("تغيرت حالة الشير");
        switching = true;
        try {
            const id = owner;
            let visible;
            if (desktop.covered) visible = await desktop.toggle();
            else if (engine.covered) visible = await engine.toggle();
            else if (desktop.available && !engine.sharing) {
                const bytes = await stage();
                if (id !== owner || !on("ShareCover") || !bytes) return;
                visible = await desktop.toggle(bytes);
            } else if (engine.sharing) {
                const blob = await db.get(key("image"));
                if (id !== owner || !on("ShareCover") || !engine?.sharing)
                    return;
                visible = await engine.toggle(blob);
            } else if (pendingShare())
                throw Error(
                    "الشير قائم لكن اتصال الإرسال غير جاهز. جرّب بعد دخول مشاهد.",
                );
            else
                throw Error(
                    "لم أجد شيرًا صادرًا مدعومًا. ابدأ مشاركة شاشة أو نافذة ثم جرّب.",
                );
            notice(
                visible
                    ? "طُلب تبديل مصدر الشير. تأكد من الصورة عند المشاهد."
                    : "طُلب استرجاع البث",
            );
        } finally {
            switching = false;
        }
    }
    function links(mode, panel) {
        const deck = mode === "KyveDeck";
        add(
            panel,
            "p",
            "نفس الشبكة · تبادل الأكواد بقناة خاصة مع جهاز موثوق فقط. تتضمن معلومات اتصال محلية وتنتهي الدعوة خلال ٣ دقائق.",
        );
        if (deck)
            add(
                panel,
                "p",
                "افتح KyveDeck.html على الجوال، والصق الدعوة ثم أعد الرد هنا.",
            );
        const code = add(panel, "textarea");
        code.placeholder = "دعوة أو رد";
        code.dir = "ltr";
        const label = add(panel, "p", sessions.get(mode)?.status || "");
        label.dataset.session = mode;
        function send(payload) {
            const p = sessions.get(mode);
            if (!p) throw Error("أكمل الاقتران أولًا");
            p.send(payload);
        }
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
                        if (msg.action === "cover" && engine && !covered())
                            void photo().catch((e) => notice(e.message));
                        if (
                            on("EchoStudio") &&
                            ["wet", "dry"].includes(msg.action)
                        ) {
                            dirty.add("echo");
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
                        for (const k of Object.keys(values).filter(
                            (k) => !["glass", "motion"].includes(k),
                        )) {
                            dirty.add(k);
                            config[k] = values[k];
                        }
                        engine?.update();
                        save();
                        notice("تم تطبيق الصوت");
                    }
                },
                (s) => {
                    if (sessions.get(mode) !== p) return;
                    p.status = s;
                    for (const box of views.keys()) {
                        const text = box.querySelector(
                            "[data-session=" + mode + "]",
                        );
                        if (text) text.textContent = s;
                    }
                    notice(titleFor(mode) + " · " + s);
                    if (s === "مغلق" && sessions.get(mode) === p)
                        sessions.delete(mode);
                },
            );
            p.status = "بانتظار الاقتران";
            label.textContent = p.status;
            sessions.set(mode, p);
            return p;
        };
        async function pair(task) {
            const session = create();
            try {
                const result = await task(session);
                if (sessions.get(mode) !== session || !code.isConnected) return;
                code.value = result;
                code.select();
            } catch (err) {
                if (sessions.get(mode) !== session) return;
                disconnect(mode);
                throw err;
            }
        }
        btn(panel, "دعوة جديدة", async () => {
            await pair((p) => p.offer());
        });
        if (!deck)
            btn(panel, "قبول وإنشاء رد", async () => {
                await pair((p) => p.answer(code.value));
            });
        btn(panel, "نسخ", () => navigator.clipboard.writeText(code.value));
        btn(panel, "إكمال بالرد", () => {
            if (!sessions.has(mode)) throw Error("أنشئ دعوة جديدة أولًا");
            return sessions.get(mode).finish(code.value);
        });
        btn(panel, "قطع الاتصال", () => disconnect(mode));
        if (!deck) {
            btn(panel, "👋", () => send({ action: "wave" }));
            btn(panel, "إرسال إعدادات الصوت", () =>
                send({ action: "preset", values: sanitize(config) }),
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
                panel.setAttribute("aria-label", titleFor(name));
                const head = add(panel, "header");
                add(head, "strong", titleFor(name));
                btn(head, "×", clearPanel).setAttribute("aria-label", "إغلاق");
            }
            add(panel, "p", textFor(name));
            tools.populate(name, panel, view);
            if (name === "QuickPanel" || name === "MiniCall") {
                const mic = btn(panel, "", () => audio("mute")),
                    deaf = btn(panel, "", () => audio("deaf"));
                const store = common.MediaEngineStore;
                const paint = () => {
                    mic.textContent = store?.isSelfMute?.()
                        ? "فتح المايك"
                        : "كتم المايك";
                    deaf.textContent = store?.isSelfDeaf?.()
                        ? "فتح السماعة"
                        : "كتم السماعة";
                };
                paint();
                store?.addChangeListener?.(paint);
                view.cleanup = () => store?.removeChangeListener?.(paint);
                if (on("ShareCover")) coverButton(panel);
            }
            if (name === "PluginDoctor" && window.ArtocordNative?.usage) {
                const out = add(panel, "p");
                const measure = btn(
                    panel,
                    on("ArabicPlus")
                        ? "قِس استهلاك البرنامج"
                        : "Measure app usage",
                    async () => {
                        measure.disabled = true;
                        try {
                            const { rows, corePercent } =
                                await window.ArtocordNative.usage();
                            const ar = on("ArabicPlus");
                            out.textContent =
                                (ar
                                    ? "المعالج بالنسبة لنواة وحدة "
                                    : "CPU relative to one core ") +
                                (corePercent == null
                                    ? "—"
                                    : corePercent + "%") +
                                "\n" +
                                rows
                                    .map(
                                        (r) =>
                                            ((ar &&
                                                {
                                                    Browser: "البرنامج",
                                                    GPU: "الرسم",
                                                    Tab: "الواجهة",
                                                    Utility: "الخدمات",
                                                }[r.name]) ||
                                                r.name) +
                                            " · " +
                                            (r.resident / 1024).toFixed(1) +
                                            " MiB",
                                    )
                                    .join("\n") +
                                (ar
                                    ? "\nبعض الذاكرة مشتركة بين العمليات."
                                    : "\nMemory may be shared between processes.");
                        } finally {
                            measure.disabled = false;
                        }
                    },
                );
            }
            if (name === "PluginDoctor")
                btn(panel, "شيّك الحين", () => {
                    const issues = report(
                        host.Plugins.plugins,
                        host.Api.Settings?.SettingsStore?.plain?.plugins ??
                            host.Api.Settings?.Settings?.plugins ??
                            {},
                        titleFor,
                    );
                    panel.querySelector("[data-report]")?.remove();
                    add(
                        panel,
                        "p",
                        issues.join("\n") || "ما لقينا تعارض معروف",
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
                    "إذا تشارك الشاشة كاملة، الصورة تغطّيها عندك بعد. اضغط Esc عشان ترجع. لو تشارك تطبيق وما تغيّر البث، افتح نافذة الصورة واختر KyveCover من تغيير نافذة الشير بديسكورد. تأكّد من المشاهد قبل تعرض شي خاص.",
                );
                coverButton(panel);
                btn(panel, "افتح نافذة KyveCover للمشاركة اليدوية", () => {
                    if (covered()) throw Error("ارجع للبث الأصلي أول");
                    return showOverlay("manual");
                });
            }
            const controls =
                {
                    KyveStudio: [
                        "bass",
                        "bassHz",
                        "mid",
                        "vocal",
                        "treble",
                        "compression",
                    ],
                    KyveGlass: ["glass"],
                    SmoothAnimations: ["motion"],
                }[name] || [];
            if (["KyveStudio"].includes(name)) {
                const status = add(panel, "p");
                status.className = "signal";
                const input = add(panel, "select");
                input.setAttribute("aria-label", "مصدر المايك");
                add(input, "option", "مايك ويندوز الأساسي").value = "default";
                const sink = add(panel, "select");
                sink.setAttribute("aria-label", "مخرج الصوت");
                add(sink, "option", "معاينة بالسماعة • 8 ثوانٍ").value = "";
                const audioKey = key("audioDevices");
                let desired = { input: "default", output: "" },
                    generation = 0;
                try {
                    desired =
                        JSON.parse(localStorage.getItem(audioKey)) || desired;
                } catch {}
                function remember() {
                    desired = { input: input.value, output: sink.value };
                    try {
                        localStorage.setItem(audioKey, JSON.stringify(desired));
                    } catch {}
                }
                const selected = add(panel, "p");
                selected.dir = "auto";
                async function devices() {
                    const seq = ++generation;
                    const list =
                        await navigator.mediaDevices?.enumerateDevices();
                    if (
                        !list ||
                        !input.isConnected ||
                        seq !== generation ||
                        !engine
                    )
                        return;
                    input.options.length = sink.options.length = 1;
                    for (const d of list) {
                        if (!d.deviceId || d.deviceId === "default") continue;
                        const select =
                            d.kind === "audioinput"
                                ? input
                                : d.kind === "audiooutput" && engine.virtual(d)
                                  ? sink
                                  : null;
                        if (!select) continue;
                        const o = add(
                            select,
                            "option",
                            d.label || "مايك " + select.options.length,
                        );
                        o.value = d.deviceId;
                        o.dir = "auto";
                        o.title = o.textContent;
                    }
                    for (const [el, id] of [
                        [input, desired.input],
                        [sink, desired.output],
                    ]) {
                        if ([...el.options].some((o) => o.value === id))
                            el.value = id;
                    }
                    paint();
                }
                const refreshDevices = () =>
                    devices().catch(() => notice("تعذّر قراءة أجهزة الصوت"));
                input.onchange = () => {
                    remember();
                    paint();
                };
                navigator.mediaDevices?.addEventListener?.(
                    "devicechange",
                    refreshDevices,
                );
                view.cleanup = () =>
                    navigator.mediaDevices?.removeEventListener?.(
                        "devicechange",
                        refreshDevices,
                    );
                void refreshDevices();
                btn(panel, "تحديث الأجهزة", async () => {
                    const probe = await navigator.mediaDevices.getUserMedia({
                        audio: true,
                        video: false,
                    });
                    probe.getTracks().forEach((t) => t.stop());
                    await refreshDevices();
                });
                const run = btn(panel, "تجربة المايك", async () => {
                    if (engine?.local) {
                        engine.stopLocal();
                        await restoreInput();
                        paint();
                        return;
                    }
                    const current = engine;
                    run.disabled = true;
                    try {
                        const output = sink.value;
                        await current.route(input.value, output);
                        if (
                            output &&
                            current.routed &&
                            engine === current &&
                            current.sink === output
                        )
                            await selectCable();
                        if (!run.isConnected && !current.routed)
                            current.stopLocal();
                        await devices();
                    } finally {
                        run.disabled = false;
                        paint();
                    }
                });
                const meter = add(panel, "meter");
                meter.max = 1;
                meter.setAttribute(
                    "aria-label",
                    "مستوى الصوت المحلي بعد التأثيرات",
                );
                async function selectCable() {
                    const store = mediaStore();
                    const label = sink.selectedOptions[0]?.textContent || "";
                    const device = matchInput(store, sink.value, label, true);
                    if (!device) {
                        notice(
                            "الكيبل شغّال محليًا. اختَر " +
                                label.replace(/ Input/i, " Output") +
                                " أو مدخل الميكسر المناسب في ديسكورد",
                        );
                        return;
                    }
                    const original = store?.getInputDeviceId?.();
                    await selectInput(host, store, device);
                    if (original && original !== device.id)
                        linkedInput = { original, current: device.id };
                    if (!engine?.routed) {
                        await restoreInput();
                        return;
                    }
                    notice("ربطنا ديسكورد بـ " + device.name);
                }
                const connect = btn(
                    panel,
                    "طبّق المايك على ديسكورد",
                    async () => {
                        if (engine?.routed) return selectCable();
                        if (sink.value) {
                            run.click();
                            return;
                        }
                        const device = matchInput(
                            mediaStore(),
                            input.value,
                            input.selectedOptions[0]?.textContent,
                            false,
                        );
                        await selectInput(host, mediaStore(), device);
                        notice("تم اختيار " + device.name);
                    },
                );
                connect.className = "primary";
                add(
                    panel,
                    "p",
                    "للفلاتر في فويس ديسكورد اختَر مايكك ثم مخرج الكيبل. للاستخدام المباشر بدون كيبل اضغط تطبيق المايك.",
                ).className = "hint";
                function paint() {
                    if (!engine) return;
                    const level = engine.peak;
                    if (meter.value !== level) meter.value = level;
                    connect.hidden = !!sink.value;
                    connect.disabled = !!engine.local || run.disabled;
                    if (engine.routed) connect.hidden = true;
                    const activeInput =
                        input.selectedOptions[0]?.textContent || "";
                    if (selected.textContent !== activeInput)
                        selected.textContent = activeInput;
                    const message = engine.local
                        ? (engine.routed
                              ? "إرسال للكيبل من "
                              : "معاينة محلية من ") + engine.local
                        : engine.mic
                          ? "التأثير على مايك WebRTC"
                          : "جاهز · اختَر المايك والمخرج";
                    if (status.textContent !== message)
                        status.textContent = message;
                    input.disabled = sink.disabled = !!engine.local;
                    const caption = say(
                        engine.local
                            ? "إيقاف الصوت المحلي"
                            : sink.value
                              ? "تشغيل الكيبل وربطه بديسكورد"
                              : "تجربة المايك",
                    );
                    if (run.textContent !== caption) run.textContent = caption;
                }
                sink.onchange = () => {
                    remember();
                    paint();
                };
                paint();
                view.poll = setInterval(() => {
                    if (!document.hidden) paint();
                }, 500);
            }
            const audio = ["KyveStudio"].includes(name);
            const rack = audio ? add(panel, "div") : panel;
            if (audio) rack.className = "rack";
            for (const k of controls) {
                const [title, unit] = units[k];
                const label = add(rack, "label", title),
                    value = add(label, "bdi", config[k] + " " + unit),
                    slider = add(label, "input");
                value.dir = "ltr";
                slider.setAttribute("aria-label", say(title));
                slider.type = "range";
                slider.min = ranges[k][0];
                slider.max = ranges[k][1];
                slider.value = config[k];
                slider.dir = "ltr";
                slider.oninput = () => {
                    dirty.add(k);
                    config[k] = Number(slider.value);
                    value.textContent = slider.value + " " + unit;
                    if (audio) engine?.update();
                    else css();
                };
                slider.onchange = () => {
                    if (!["glass", "motion"].includes(k)) tools.earn("mix");
                    save();
                };
            }
            if (audio) {
                const ar = on("ArabicPlus");
                const sections = [
                    ["route", ar ? "المايك والمخرج" : "Devices"],
                    ["mix", ar ? "الفلاتر" : "Filters"],
                ];
                const tabs = add(panel, "nav");
                const cards = {};
                for (const [id, title] of sections) {
                    const card = (cards[id] = add(panel, "div"));
                    card.className = "page " + id;
                    const tab = btn(tabs, title, () => show(id));
                    tab.dataset.tab = id;
                }
                for (const child of [...panel.children]) {
                    if (child === tabs || child.matches("header,.page"))
                        continue;
                    if (child === rack) cards.mix.append(child);
                    else if (child.classList.contains("chainBox"))
                        cards.chain.append(child);
                    else cards.route.append(child);
                }
                const devices = cards.route;
                const [mic, sink] = devices.querySelectorAll("select");
                for (const [field, text] of [
                    [mic, ar ? "مصدر المايك" : "Microphone"],
                    [sink, ar ? "مسار الصوت" : "Output"],
                ]) {
                    const l = add(devices, "label", text);
                    field.before(l);
                    l.append(field);
                }
                const signal = devices.querySelector(".signal");
                devices.insertBefore(
                    devices.querySelector("meter"),
                    signal.nextSibling,
                );
                function show(id) {
                    for (const [key, card] of Object.entries(cards))
                        card.hidden = key !== id;
                    for (const tab of tabs.children)
                        tab.setAttribute(
                            "aria-pressed",
                            String(tab.dataset.tab === id),
                        );
                }
                show("route");
            }
        }
    }
    function init() {
        root = add(document.body, "div");
        root.id = "kyve178";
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
        const need = ["KyveStudio", "ShareCover"].some(on);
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
            root = panel = toast = style = popupEvents = null;
        }
    }
    const avatar = dock(host, account, on, add, theme);
    function start(k) {
        if (on(k)) return;
        if (!root) init();
        const controller = new AbortController(),
            { signal } = controller;
        active.set(k, controller);
        tools.start(k, signal);
        if (k === "ArabicPlus") arabic(host, signal);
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
            trackStatus(k, signal);
            status();
        }
        refresh();
    }
    function stop(k) {
        if (!on(k)) return;
        disconnect(k);
        if (k === "FakeTyping") dm.stop();
        if (k === "ShareCover") {
            cancelPending();
            closeOverlay();
        }
        if (k === "ShareCover") desktop.stop();
        // media.update keeps the shared route alive while either effect is active.
        active.get(k).abort();
        active.delete(k);
        if (!["KyveStudio"].some(on))
            void restoreInput().catch((e) => notice(e.message));
        refresh();
    }
    return Object.entries(descriptions).map(([name, description]) => ({
        name,
        description,
        authors: [{ name: "Mc5mr", id: 523157034141745153n }],
        enabledByDefault: false,
        chatBarButton: dm.button(name),
        ...(name === "FakeTyping"
            ? { dependencies: ["ChatInputButtonAPI"] }
            : {}),
        settingsAboutComponent: () => settings(name),
        headerBarButton: header(name, common, host.Api, open, titleFor),
        userAreaButton: name === "AvatarDock" ? avatar.button : undefined,
        start: () => start(name),
        stop: () => stop(name),
    }));
}
