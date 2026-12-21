import definePlugin, { OptionType } from "@utils/types";
import { definePluginSettings } from "@api/Settings";

const settings = definePluginSettings({
    enabled: {
        type: OptionType.BOOLEAN,
        description: "تشغيل البلوقن | Enable the plugin",
        default: true
    },
    onlyWhenSharingDiscord: {
        type: OptionType.BOOLEAN,
        description: "يشتغل فقط إذا كنت تشارك ديسكورد | Only apply when sharing Discord",
        default: true
    },
    restoreOnLeaveDm: {
        type: OptionType.BOOLEAN,
        description: "يرجع كل شيء مثل ما كان إذا طلعت من الـ DM | Restore UI when leaving the DM",
        default: true
    },
    hideEntireDm: {
        type: OptionType.BOOLEAN,
        description: "إخفاء كامل واجهة الـ DM | Hide the entire DM view",
        default: false
    },
    hideDmSidebar: {
        type: OptionType.BOOLEAN,
        description: "إخفاء قائمة الـ DM الجانبية (Direct Messages) | Hide DM sidebar (Direct Messages list)",
        default: true
    },
    hideUserNames: {
        type: OptionType.BOOLEAN,
        description: "إخفاء أسماء الأشخاص داخل الـ DM | Hide user names in the DM",
        default: true
    },
    hideAvatars: {
        type: OptionType.BOOLEAN,
        description: "إخفاء الصور الشخصية داخل الـ DM | Hide avatars in the DM",
        default: true
    },
    blurMode: {
        type: OptionType.BOOLEAN,
        description: "طمس المحتوى بدل إخفائه | Blur content instead of hiding it",
        default: true
    }
});

let styleEl: HTMLStyleElement | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let observer: MutationObserver | null = null;
let lastPath = "";
let lastShareState = false;
let applied = false;

const C = {
    hidden: "vc-dm-hidden",
    blur: "vc-dm-blur",
    hideName: "vc-hide-dm-name",
    hideAvatar: "vc-hide-dm-avatar",
    hideSidebar: "vc-hide-dm-sidebar"
};

function injectStyles() {
    if (styleEl) return;

    styleEl = document.createElement("style");
    styleEl.textContent = `
        .${C.hidden} {
            opacity: 0 !important;
            pointer-events: none !important;
            user-select: none !important;
        }

        .${C.blur} {
            filter: blur(16px) !important;
            pointer-events: none !important;
            user-select: none !important;
            transition: filter 0.2s ease;
        }

        .${C.hideName} {
            color: transparent !important;
            text-shadow: none !important;
        }

        .${C.hideAvatar} img,
        .${C.hideAvatar} svg,
        .${C.hideAvatar} canvas {
            opacity: 0 !important;
            visibility: hidden !important;
        }

        .${C.hideSidebar} {
            opacity: 0 !important;
            pointer-events: none !important;
            user-select: none !important;
        }
    `;
    document.head.appendChild(styleEl);
}

function isScreenSharing(): boolean {
    return !!(
        document.querySelector('[aria-label*="Stop Streaming"]') ||
        document.querySelector('[aria-label*="Stop Sharing"]') ||
        document.querySelector('[aria-label*="Stop screen sharing"]')
    );
}

function isDm(): boolean {
    return /^\/channels\/@me\/\d+/.test(window.location.pathname);
}

function getCurrentDmId(): string | null {
    return window.location.pathname.match(/\/channels\/@me\/(\d+)/)?.[1] ?? null;
}

function clearClasses() {
    document.querySelectorAll<HTMLElement>(
        `.${C.hidden}, .${C.blur}, .${C.hideName}, .${C.hideAvatar}, .${C.hideSidebar}`
    ).forEach(el => {
        el.classList.remove(C.hidden, C.blur, C.hideName, C.hideAvatar, C.hideSidebar);
    });
}

// محتوى الـ DM الرئيسي
function getTargetMain(): HTMLElement | null {
    if (settings.store.hideEntireDm) {
        return document.querySelector("main") as HTMLElement | null;
    }

    return (
        document.querySelector('[data-list-id="chat-messages"]')?.parentElement as HTMLElement | null ||
        document.querySelector("main") as HTMLElement | null
    );
}

// قائمة الـ DM الجانبية (Direct Messages) + أعضاء السيرفر
function getSidebarTarget(): HTMLElement | null {
    // قائمة الـ DM في الشريط الأيسر
    const dmList =
        document.querySelector('[data-list-id="private-channels"]') as HTMLElement | null ||
        document.querySelector('[class*="privateChannels"]') as HTMLElement | null ||
        document.querySelector('[class*="scrollerBase"][class*="channel"]') as HTMLElement | null;

    if (dmList) return dmList;

    // قائمة الأعضاء في السيرفر (يمين)
    const members =
        document.querySelector('[class*="membersWrap"]') as HTMLElement | null;
    if (members) return members;

    // أي sidebar عام
    return (
        document.querySelector('[class*="sidebar"]') as HTMLElement | null ||
        document.querySelector('[class*="people"]') as HTMLElement | null
    );
}

// محاولة بسيطة للتأكد أننا نتعامل مع واجهة Discord/الشات
function isDiscordShare(): boolean {
    if (!settings.store.onlyWhenSharingDiscord) return true;

    const goLiveButton =
        document.querySelector('[aria-label*="Screen"]') ||
        document.querySelector('[aria-label*="Go Live"]');

    return !!goLiveButton;
}

function applyPrivacy() {
    const dmId = getCurrentDmId();
    if (!dmId) return;

    const main = getTargetMain();
    if (!main) return;

    // إخفاء أو طمس الواجهة الرئيسية
    if (settings.store.hideEntireDm) {
        main.classList.remove(C.hidden, C.blur);
        main.classList.add(settings.store.blurMode ? C.blur : C.hidden);
    } else {
        main.classList.remove(C.hidden, C.blur);
        if (settings.store.blurMode) {
            main.classList.add(C.blur);
        } else {
            main.classList.add(C.hidden);
        }

        // إخفاء قائمة الـ DM الجانبية
        if (settings.store.hideDmSidebar) {
            const sidebar = getSidebarTarget();
            if (sidebar) sidebar.classList.add(C.hideSidebar);
        }

        // إخفاء الأسماء
        if (settings.store.hideUserNames) {
            document.querySelectorAll<HTMLElement>(
                '[class*="name"], [class*="username"], [data-text-variant]'
            ).forEach(el => el.classList.add(C.hideName));
        }

        // إخفاء الصور الشخصية
        if (settings.store.hideAvatars) {
            document.querySelectorAll<HTMLElement>('img[src], svg, canvas').forEach(el => {
                const parent = el.closest<HTMLElement>('[class*="avatar"], li, [class*="wrapper"], [class*="content"]');
                (parent ?? el).classList.add(C.hideAvatar);
            });
        }
    }

    applied = true;
}

function restorePrivacy() {
    if (!settings.store.restoreOnLeaveDm) return;
    clearClasses();
    applied = false;
}

function updatePrivacy() {
    if (!settings.store.enabled) {
        restorePrivacy();
        return;
    }

    const sharing = isScreenSharing();
    const path = window.location.pathname;

    const changed = sharing !== lastShareState || path !== lastPath;
    lastShareState = sharing;
    lastPath = path;

    if (!sharing) {
        // إذا ما فيه شير، رجّع الواجهة
        restorePrivacy();
        return;
    }

    // إذا مو في DM، لا تطبّق الخصوصية
    if (!isDm()) {
        restorePrivacy();
        return;
    }

    const main = getTargetMain();
    const sidebar = getSidebarTarget();

    // لو ما قدر يلقى عناصر الـ DM، رجّع الواجهة (مثلاً أنت فاتح نافذة ثانية بعيد عن شاشة الشير)
    if (!main && !sidebar) {
        restorePrivacy();
        return;
    }

    // إذا مفعّل خيار "فقط مع ديسكورد" وما تحقق الشرط، رجّع الواجهة
    if (!isDiscordShare()) {
        restorePrivacy();
        return;
    }

    // هنا فقط نطبّق الإخفاء
    applyPrivacy();
}

export default definePlugin({
    name: "DMPrivacy",
    description: "يخفي واجهة الـ DM وقت مشاركة الشاشة ويرجعها بعدين. | Hides the DM UI while screen sharing and restores it afterward.",
    authors: [
        { name: "3nzyh" },
        { name: "10 or rz30" },
        { name: "r3r1" }
    ],
    source: "https://github.com/yourusername/DMPrivacy",
    settings,

    start() {
        injectStyles();

        interval = setInterval(updatePrivacy, 500);

        observer = new MutationObserver(() => updatePrivacy());
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true
        });

        updatePrivacy();
    },

    stop() {
        if (interval) clearInterval(interval);
        interval = null;

        observer?.disconnect();
        observer = null;

        clearClasses();

        styleEl?.remove();
        styleEl = null;

        lastPath = "";
        lastShareState = false;
        applied = false;
    }
});
