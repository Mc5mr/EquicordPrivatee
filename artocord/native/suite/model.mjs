// SPDX-License-Identifier: GPL-3.0-or-later
export const descriptions = {
    KyveThemes: "Theme editor",
    SharePainter: "Draw over your shared screen",
    KyveSoundLab: "Reorder microphone effects",
    KyveStage: "Voice room in 3D",
    KyveAchievements: "Local achievement badges",
    FakeGroup: "Local group simulation",
    FakeTyping: "DM typing indicator for 60 seconds and local preview",
    FakeVoiceRoom: "Local voice room simulation",

    AvatarDock: "اضغط صورة حسابك لتنفيذ أوامر الإضافات المفعلة مباشرة.",
    KeyboardFix:
        "حوّل التحديد أو مسودة السطر الواحد بين العربية والإنجليزية باستخدام Ctrl+Shift+F8 أو Alt+Shift+K.",
    KyveStudio:
        "تحكم بترددات المايك والضغط في مسارات WebRTC المدعومة. فعّل قبل الاتصال.",
    EchoStudio: "اضبط صدى مايكك. فعّل قبل الاتصال لمسار WebRTC.",
    KyveIsland: "شريط حالة للمكالمة والموسيقى وآخر تنبيه.",
    QuickPanel: "اختصارات المايك والسماعة وصورة الانتظار.",
    ArabicPlus: "اتجاه تلقائي وتحسين قراءة النص العربي.",
    PluginDoctor: "فحص الإضافات عند الطلب والتنبيه للتعارضات المحتملة.",
    KyveGlass: "خلفيات زجاجية خفيفة قابلة للتعديل.",
    MiniCall: "لوحة مكالمة صغيرة قابلة للسحب.",
    SmoothAnimations: "تحريك القوائم عند الفتح مع احترام تقليل الحركة.",
    ShareZoom: "Alt وعجلة الماوس للتكبير، اسحب للتحريك واضغط مرتين للإرجاع.",
    ShareCover:
        "تبديل مصدر فيديو البث الجاري إلى صورة انتظار ثم استعادة المصدر الأصلي.",
    KyveLink:
        "اقتران مباشر مع صديق على الشبكة المحلية للتفاعل وتبادل إعدادات الصوت.",
    KyveDeck: "اقتران مؤقت مع لوحة الجوال على نفس الشبكة للتحكم بالصوت.",
};
const latin = "`qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const arabic = "ذضصثقفغعهخحجدشسيبلاتنمكطئءؤرلاىةوزظ";
const keys = arabic.replace("رلا", "ر#");
export function convert(value) {
    const reverse = /[ء-ي]/.test(value);
    const from = reverse ? keys : latin,
        to = reverse ? latin : keys;
    return (reverse ? value.replaceAll("لا", "\u0000") : value)
        .split("")
        .map((c) => {
            if (reverse && c === "\u0000") return "b";
            if (reverse && c === "#") return c;
            const i = from.indexOf(c.toLowerCase());
            return i < 0 ? c : !reverse && to[i] === "#" ? "لا" : to[i];
        })
        .join("");
}
export const ranges = {
    bass: [-12, 12, 0],
    treble: [-12, 12, 0],
    mid: [-12, 12, 0],
    compression: [0, 30, 0],
    delay: [40, 700, 180],
    echo: [0, 65, 20],
    feedback: [0, 70, 22],
    glass: [0, 16, 6],
    motion: [60, 280, 140],
    vocal: [-9, 9, 0],
    bassHz: [60, 260, 170],
};
export function sanitize(raw = {}) {
    return Object.fromEntries(
        Object.entries(ranges).map(([key, [min, max, d]]) => [
            key,
            Number.isFinite(raw?.[key])
                ? Math.min(max, Math.max(min, raw[key]))
                : d,
        ]),
    );
}
export function report(plugins, enabled, display = (id) => id) {
    const issues = [];
    for (const [name, p] of Object.entries(plugins)) {
        if (!enabled[name]?.enabled) continue;
        if (p.started === false)
            issues.push(display(name) + " — ما اشتغل، جرّب تعيد التشغيل");
        for (const dep of p.dependencies || [])
            if (
                !plugins[dep] ||
                (!enabled[dep]?.enabled && !plugins[dep]?.required)
            )
                issues.push(display(name) + " ← " + display(dep));
    }
    for (const group of [
        ["ShareCover", "Mc5mrShareFreeze"],
        ["KyveStudio", "BetterMicrophone"],
        ["EchoStudio", "ProdHallowStereo"],
        ["SmoothAnimations", "NoAnimations"],
        ["SmoothAnimations", "DisableAnimations"],
        ["SmoothAnimations", "Mc5mrDisableAnimations"],
    ])
        if (group.every((k) => enabled[k]?.enabled))
            issues.push("تداخل محتمل · " + group.map(display).join(" + "));
    return issues;
}

export function cableInput(label, devices) {
    const cable = label?.match(/\b(CABLE(?:-[A-Z])?) Input\b/i)?.[1];
    if (!cable) return;
    const pattern = new RegExp("\\b" + cable + " Output\\b", "i");
    const matches = Object.values(devices ?? {}).filter(
        (d) =>
            d?.id &&
            !["default", "communications"].includes(d.id) &&
            pattern.test(d.name),
    );
    if (matches.length === 1) return matches[0];
}
