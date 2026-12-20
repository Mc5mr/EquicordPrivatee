// SPDX-License-Identifier: GPL-3.0-or-later
const stages = {
    bass: "Bass",
    mid: "Mid",
    vocal: "Vocal",
    treble: "Treble",
    compressor: "Compression",
    echo: "Echo",
};
const effects = ["البيس", "الميد", "الفوكال", "الحدّة", "الضغط", "الصدى"];
const defaults = ["#141822", "#212839", "#6673eb"];
export function validOrder(order) {
    const keys = Object.keys(stages);
    return Array.isArray(order) &&
        order.length === keys.length &&
        keys.every((k) => order.includes(k))
        ? [...order]
        : keys;
}
const preview = ["FakeGroup", "FakeTyping", "FakeVoiceRoom"];
const badges = {
    theme: ["Theme designer", "مصمم ثيمات"],
    mix: ["First mix", "أول خلطة صوت"],
    chain: ["Sound engineer", "مهندس صوت"],
    stage: ["Take a seat", "خذ لك كرسي"],
    sketch: ["Painter", "رسّام"],
    demo: ["Scene designer", "مخرج المشهد"],
};
export function extras({ on, key, common, add, btn, notice, config, update }) {
    const t = (en, ar) => (on("ArabicPlus") ? ar : en);
    let sheet,
        badgesView,
        painterActive = false;
    function read(k, fallback) {
        try {
            return JSON.parse(localStorage.getItem(key(k))) ?? fallback;
        } catch {
            return fallback;
        }
    }
    function write(k, v) {
        try {
            localStorage.setItem(key(k), JSON.stringify(v));
            return true;
        } catch {
            notice(t("Could not save", "ما قدرنا نحفظ"));
            return false;
        }
    }
    function earn(id) {
        if (!on("KyveAchievements")) return;
        const earned = read("achievements", {});
        if (earned[id]) return;
        if (write("achievements", { ...earned, [id]: Date.now() })) {
            notice("★ " + t(...badges[id]));
            badgesView?.();
        }
    }
    function colors() {
        const c = read("palette", defaults);
        return defaults.map((v, i) =>
            /^#[0-9a-f]{6}$/i.test(c[i]) ? c[i] : v,
        );
    }
    function apply(c) {
        if (!sheet) return;
        sheet.textContent =
            "#app-mount,#app-mount :is(.theme-dark,.theme-light,[class*=theme-]){" +
            [
                "background-primary",
                "background-base-low",
                "background-base-lower",
                "background-secondary",
                "background-tertiary",
                "background-base-lowest",
                "background-surface-high",
                "brand-500",
                "brand-experiment",
                "button-filled-brand-background",
            ]
                .map(
                    (k, i) =>
                        "--" +
                        k +
                        ":" +
                        c[i < 3 ? 0 : i < 7 ? 1 : 2] +
                        "!important",
                )
                .join(";") +
            "}";
    }
    function loadLab() {
        config.order = validOrder(read("chain", []));
        config.labEcho = read("labEcho", false) === true;
    }
    function stopPaint() {
        if (painterActive)
            window.ArtocordNative?.paintScreen?.(false).catch(() => {});
        painterActive = false;
    }
    function reset() {
        stopPaint();
        if (sheet) apply(colors());
        if (on("KyveSoundLab")) loadLab();
    }
    function start(name, signal) {
        if (name === "KyveThemes") {
            sheet = add(document.head, "style");
            apply(colors());
            signal.addEventListener("abort", () => {
                sheet.remove();
                sheet = null;
            });
        }
        if (name === "KyveSoundLab") loadLab();
        if (name === "SharePainter")
            signal.addEventListener("abort", stopPaint);
    }
    function populate(name, panel, view) {
        if (name === "KyveThemes") {
            const fields = colors().map((value, i) => {
                const l = add(
                    panel,
                    "label",
                    t(
                        ["Background", "Panels", "Accent"][i],
                        ["الخلفية", "القوايم", "لون الأزرار"][i],
                    ),
                );
                const input = add(l, "input");
                input.type = "color";
                input.value = value;
                input.oninput = () => apply(fields.map((f) => f.value));
                return input;
            });
            btn(panel, t("Save theme", "احفظ الثيم"), () => {
                const c = fields.map((f) => f.value);
                if (write("palette", c)) {
                    apply(c);
                    earn("theme");
                }
            });
            btn(panel, t("Reset colors", "رجّع الألوان"), () => {
                fields.forEach((f, i) => (f.value = defaults[i]));
                apply(defaults);
                write("palette", defaults);
            });
            view.release = () => apply(colors());
        }
        if (name === "KyveAchievements") {
            const box = add(panel, "div");
            function render() {
                const got = read("achievements", {});
                box.replaceChildren();
                const list = Object.entries(badges);
                add(
                    box,
                    "strong",
                    list.filter(([k]) => got[k]).length + " / " + list.length,
                );
                for (const [id, label] of list) {
                    const row = add(
                        box,
                        "p",
                        (got[id] ? "★ " : "◇ ") + t(...label),
                    );
                    if (got[id])
                        row.title = new Date(got[id]).toLocaleDateString();
                }
            }
            badgesView = render;
            render();
            view.release = () => {
                if (badgesView === render) badgesView = null;
            };
        }
        if (name === "SharePainter") {
            add(
                panel,
                "p",
                t(
                    "Share the full display. Put the cursor on that display. Esc exits drawing.",
                    "شارك الشاشة كاملة وحط الماوس عليها. اضغط Esc عشان تطلع من الرسم.",
                ),
            );
            btn(panel, t("Draw on display", "ارسم على الشاشة"), async () => {
                if (!window.ArtocordNative?.paintScreen)
                    throw Error(t("Desktop required", "تحتاج نسخة الكمبيوتر"));
                painterActive = true;
                await window.ArtocordNative.paintScreen(true, on("ArabicPlus"));
                if (painterActive) earn("sketch");
            });
            btn(panel, t("Close overlay", "سكّر الرسم"), stopPaint);
        }
        if (name === "KyveSoundLab") {
            const chainBox = add(panel, "div");
            chainBox.className = "chainBox";
            const box = add(chainBox, "div");
            function move(i, j) {
                if (i === j || j < 0 || j >= config.order.length) return;
                const chain = [...config.order];
                chain.splice(j, 0, ...chain.splice(i, 1));
                config.order = chain;
                write("chain", chain);
                update();
                draw();
                earn("chain");
            }
            let from;
            function draw() {
                box.replaceChildren();
                config.order.forEach((id, i) => {
                    const row = add(box, "div");
                    row.style.cssText =
                        "display:flex;align-items:center;gap:6px;cursor:grab;border-bottom:1px solid #8884";
                    row.draggable = true;
                    row.ondragstart = (e) => {
                        from = i;
                        e.dataTransfer.setData("text/plain", id);
                    };
                    row.ondragend = () => (from = undefined);
                    row.ondragover = (e) => e.preventDefault();
                    row.ondrop = (e) => {
                        e.preventDefault();
                        if (Number.isInteger(from)) move(from, i);
                        from = undefined;
                    };
                    add(
                        row,
                        "span",
                        "⠿ " +
                            (i + 1) +
                            " · " +
                            t(
                                stages[id],
                                effects[Object.keys(stages).indexOf(id)],
                            ),
                    ).style.flex = "1";
                    btn(row, "↑", () => move(i, i - 1)).disabled = i === 0;
                    btn(row, "↓", () => move(i, i + 1)).disabled =
                        i === config.order.length - 1;
                });
            }
            draw();
            const toggle = add(
                add(
                    chainBox,
                    "label",
                    t("Enable echo in this chain", "شغّل الصدى بالخلطة"),
                ),
                "input",
            );
            toggle.type = "checkbox";
            toggle.checked = config.labEcho;
            toggle.onchange = () => {
                config.labEcho = toggle.checked;
                write("labEcho", config.labEcho);
                update();
            };
            if (on("EchoStudio"))
                add(
                    chainBox,
                    "p",
                    t(
                        "EchoStudio also enables echo.",
                        "الصدى شغّال بعد من إضافة صدى المايك.",
                    ),
                );
        }
        if (name === "KyveStage") stage(panel, view);
        if (preview.includes(name)) demo(name, panel, view);
    }
    function stage(panel, view) {
        const room = add(panel, "div");
        room.style.cssText =
            "height:232px;overflow:hidden;position:relative;perspective:540px;border-radius:14px;background:radial-gradient(ellipse at bottom,#495582,#151728 78%)";
        const scene = add(room, "div");
        scene.style.cssText =
            "position:absolute;left:50%;top:49%;transform-style:preserve-3d";
        const floor = add(scene, "div");
        floor.style.cssText =
            "position:absolute;inset:-158px auto auto -158px;width:316px;height:316px;border:2px solid #8ba6ff88;border-radius:50%;background:radial-gradient(circle,#292e4e 38%,#6574b7 39%,#242a46 40%,#121628 71%);transform:translateY(45px) rotateX(90deg)";
        const status = add(panel, "p"),
            turn = add(panel, "input");
        turn.type = "range";
        turn.min = "-180";
        turn.max = "180";
        turn.value = "0";
        turn.dir = "ltr";
        turn.style.width = "100%";
        turn.setAttribute("aria-label", t("Rotate room", "لفّ الجلسة"));
        const selected = common.SelectedChannelStore,
            voice = common.VoiceStateStore;
        let signature = "",
            seats = [],
            offset = 0,
            frame;
        function rotate() {
            scene.style.transform =
                "rotateX(-21deg) rotateY(" + turn.value + "deg)";
            for (const [el, angle] of seats)
                el.style.transform =
                    "rotateY(" +
                    angle +
                    "deg) translateZ(114px) rotateY(" +
                    (-angle - Number(turn.value)) +
                    "deg) rotateX(21deg)";
        }
        turn.oninput = () => {
            rotate();
            if (seats.length) earn("stage");
        };
        const next = btn(panel, t("Next seats", "باقي الجلسة"), () => {
            offset += 8;
            render();
        });
        function render() {
            const id =
                selected?.getVoiceChannelId?.() ??
                voice?.getVoiceStateForUser?.(
                    common.UserStore?.getCurrentUser?.()?.id,
                )?.channelId;
            const states = id && voice?.getVoiceStatesForChannel?.(id);
            const all = Array.from(
                states?.values?.() ?? Object.values(states || {}),
            ).filter((v) => v?.userId);
            if (offset >= all.length) offset = 0;
            next.hidden = all.length <= 8;
            const people = all.slice(offset, offset + 8).map((v) => {
                const user = common.UserStore?.getUser?.(v.userId);
                return [
                    user?.globalName || user?.username || "…",
                    user?.getAvatarURL?.(undefined, 64),
                    v.selfMute || v.mute,
                ];
            });
            const key = JSON.stringify([id, offset, all.length, people]);
            if (signature === key) return;
            signature = key;
            status.textContent = all.length
                ? (common.ChannelStore?.getChannel?.(id)?.name || "Voice") +
                  " · " +
                  all.length
                : t("Join a voice room", "ادخل روم فويس أول");
            for (const [el] of seats) el.remove();
            seats = people.map(([name, url, mute], i) => {
                const el = add(scene, "div");
                el.style.cssText =
                    "position:absolute;left:-31px;top:-28px;width:62px;text-align:center;line-height:1.3;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
                if (url) {
                    const img = add(el, "img");
                    img.src = url;
                    img.alt = "";
                    img.style.cssText =
                        "display:block;width:38px;height:38px;border-radius:50%;border:2px solid #9cbcff;margin:auto";
                }
                add(el, "span", (mute ? "🔇 " : "") + name);
                return [el, (360 * i) / people.length];
            });
            rotate();
        }
        const schedule = () => {
            if (!frame)
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    render();
                });
        };
        const stores = [selected, voice, common.UserStore];
        for (const store of stores) store?.addChangeListener?.(schedule);
        view.release = () => {
            cancelAnimationFrame(frame);
            for (const store of stores) store?.removeChangeListener?.(schedule);
        };
        render();
    }
    function demo(name, panel, view) {
        const group = name === "FakeGroup",
            typing = name === "FakeTyping";
        const card = add(panel, "div");
        card.style.cssText =
            "border:1px dashed #dba45b;background:#181a25;border-radius:12px;padding:14px";
        add(card, "strong", t("LOCAL DEMO", "تجريبي · عندك بس")).style.color =
            "#ffc985";
        const data = read("demo." + name, {});
        function input(label, value, limit) {
            const field = add(add(card, "label", label), "input");
            field.maxLength = limit;
            field.value = String(value).slice(0, limit);
            field.dir = "auto";
            return field;
        }
        const title = input(
            t("Name", "الاسم"),
            data.title ?? t("Coffee club", "جلسة قهوة"),
            40,
        );
        let photo;
        if (group) {
            photo = add(card, "img");
            photo.alt = "";
            photo.style.cssText =
                "width:56px;height:56px;border-radius:50%;object-fit:cover";
            if (data.avatar?.startsWith("data:image/png;base64,"))
                photo.src = data.avatar;
            else photo.hidden = true;
            const pick = add(card, "input");
            pick.type = "file";
            pick.accept = "image/png,image/jpeg,image/webp";
            pick.onchange = async () => {
                const f = pick.files[0];
                if (!f) return;
                if (f.size > 3000000)
                    return notice(t("3 MB max", "حد الصورة ٣ ميغا"));
                try {
                    const img = await createImageBitmap(f, {
                        resizeWidth: 96,
                        resizeHeight: 96,
                    });
                    const c = document.createElement("canvas");
                    c.width = c.height = 96;
                    c.getContext("2d").drawImage(img, 0, 0);
                    img.close();
                    if (!card.isConnected) return;
                    photo.src = c.toDataURL();
                    photo.hidden = false;
                    saveDemo();
                } catch {
                    notice(t("Invalid image", "الصورة ما انفتحت"));
                }
            };
        }
        const members = input(
            t("Names separated by commas", "الأسماء وبينها فاصلة"),
            data.members ??
                read("demo.FakeGroup", {}).members ??
                "نجم، غيم، بدر",
            220,
        );
        const box = add(card, "div");
        const people = () =>
            members.value
                .split(/[,،]/)
                .map((v) => v.trim().slice(0, 28))
                .filter(Boolean)
                .slice(0, 12);
        function saveDemo() {
            write("demo." + name, {
                title: title.value,
                members: members.value,
                avatar: photo?.getAttribute("src"),
            });
        }
        let timer;
        view.release = () => clearTimeout(timer);
        function draw() {
            clearTimeout(timer);
            box.replaceChildren();
            const list = people();
            add(box, "h3", title.value + " · " + list.length);
            if (!list.length) return;
            if (typing || group) {
                const who = add(box, "select");
                for (const p of list) add(who, "option", p);
                const log = add(box, "div");
                if (group) {
                    const msg = add(box, "input");
                    msg.maxLength = 180;
                    msg.placeholder = t("Local message", "رسالة تجريبية");
                    btn(box, t("Preview", "اعرض"), () => {
                        if (!msg.value.trim()) return;
                        if (log.childElementCount >= 20)
                            log.firstChild.remove();
                        add(log, "p", who.value + " · " + msg.value);
                        msg.value = "";
                        earn("demo");
                    });
                }
                if (typing || on("FakeTyping")) {
                    const secs = add(box, "input");
                    secs.type = "number";
                    secs.min = "1";
                    secs.max = "30";
                    secs.value = "5";
                    secs.setAttribute("aria-label", t("Seconds", "ثواني"));
                    const line = add(box, "p");
                    btn(box, t("Simulate typing", "جرّب الكتابة"), () => {
                        clearTimeout(timer);
                        line.textContent =
                            who.value + t(" is typing…", " يكتب الحين…");
                        timer = setTimeout(
                            () => (line.textContent = ""),
                            1000 *
                                Math.min(
                                    30,
                                    Math.max(1, Number(secs.value) || 5),
                                ),
                        );
                        earn("demo");
                    });
                }
            } else
                list.forEach((p, i) => {
                    const row = add(box, "div");
                    add(row, "b", p + " ");
                    const mute = btn(row, "🎙️", () => {
                        mute.textContent =
                            mute.textContent === "🎙️" ? "🔇" : "🎙️";
                        earn("demo");
                    });
                    btn(row, "↑", () => {
                        [list[i - 1], list[i]] = [p, list[i - 1]];
                        members.value = list.join("، ");
                        saveDemo();
                        draw();
                    }).disabled = !i;
                });
        }
        title.onchange = members.onchange = () => {
            saveDemo();
            draw();
            earn("demo");
        };
        draw();
    }
    return { populate, start, reset, earn };
}
