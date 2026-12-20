// SPDX-License-Identifier: GPL-3.0-or-later
export const descriptions = {
    AvatarDock: "اختر من صورة حسابك الأزرار التي تظهر في الشريط السفلي. فعّل إضافات الأزرار المطلوبة أولًا.",
    KeyboardFix:
        "حوّل النص المحدد بين لوحة العربية 101 والإنجليزية باستخدام Alt+Shift+K.",
    KyveStudio:
        "تحكم بترددات المايك والضغط في مسارات WebRTC المدعومة. فعّل قبل الاتصال.",
    EchoStudio: "صدى قابل للضبط على مايك WebRTC. فعّل قبل الاتصال.",
    KyveIsland: "شريط حالة للمكالمة والموسيقى وآخر تنبيه.",
    QuickPanel: "اختصارات المايك والسماعة وصورة الانتظار.",
    ArabicPlus: "اتجاه تلقائي وتحسين قراءة النص العربي.",
    PluginDoctor: "فحص الإضافات عند الطلب والتنبيه للتعارضات المحتملة.",
    KyveGlass: "خلفيات زجاجية خفيفة قابلة للتعديل.",
    MiniCall: "لوحة مكالمة صغيرة قابلة للسحب.",
    SmoothAnimations: "تحريك القوائم عند الفتح مع احترام تقليل الحركة.",
    ShareZoom: "Alt وعجلة الماوس للتكبير، اسحب للتحريك واضغط مرتين للإرجاع.",
    ShareCover: "صورة انتظار من جهازك لمسار بث WebRTC المدعوم. فعّل قبل الشير.",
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
export function report(plugins, enabled) {
    const issues = [];
    for (const [name, p] of Object.entries(plugins)) {
        if (!enabled[name]?.enabled) continue;
        if (p.started === false)
            issues.push(name + " — غير مشغّل، قد يحتاج إعادة تشغيل");
        for (const dep of p.dependencies || [])
            if (
                !plugins[dep] ||
                (!enabled[dep]?.enabled && !plugins[dep]?.required)
            )
                issues.push(name + " ← " + dep);
    }
    for (const group of [
        ["ShareCover", "Mc5mrShareFreeze"],
        ["KyveStudio", "BetterMicrophone"],
        ["EchoStudio", "ProdHallowStereo"],
        ["SmoothAnimations", "NoAnimations"],
    ])
        if (group.every((k) => enabled[k]?.enabled))
            issues.push("تداخل محتمل · " + group.join(" + "));
    return issues;
}
