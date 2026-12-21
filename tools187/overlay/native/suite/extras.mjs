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
const preview = ["FakeTyping", "FakeVoiceRoom"];
const badges = {
    theme: ["Theme designer", "مصمم ثيمات"],
    mix: ["First mix", "أول خلطة صوت"],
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
    async function draw(){
                if (!window.ArtocordNative?.paintScreen)
                    throw Error(t("Desktop required", "تحتاج نسخة الكمبيوتر"));
                painterActive = true;
                await window.ArtocordNative.paintScreen(true, on("ArabicPlus"));
                if (painterActive) earn("sketch");
            }
    function stopPaint() {
        if (painterActive)
            window.ArtocordNative?.paintScreen?.(false).catch(() => {});
        painterActive = false;
    }
    function reset() {
        stopPaint();
        if (sheet) apply(colors());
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
            btn(panel, t("Draw on display", "ارسم على الشاشة"), draw);
            btn(panel, t("Close overlay", "سكّر الرسم"), stopPaint);
        }
        if (preview.includes(name)) demo(name, panel, view);
    }
    function demo(name, panel, view) {
        const typing = name === "FakeTyping";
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
        const members = input(
            t("Names separated by commas", "الأسماء وبينها فاصلة"),
            data.members ?? "نجم، غيم، بدر",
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
            if (typing) {
                const who = add(box, "select");
                for (const p of list) add(who, "option", p);
                const log = add(box, "div");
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
    return { populate, start, reset, earn, draw };
}
