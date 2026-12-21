// SPDX-License-Identifier: GPL-3.0-or-later
import { names, packs } from "./names.mjs";
export const label = (key) => (Object.hasOwn(names, key) ? names[key] : key);
export const help = {
    KyveThemes: "اختر ألوان الخلفية والقوايم والأزرار واحفظها على حسابك.",
    SharePainter:
        "شارك الشاشة كاملة وافتح الرسم على نفس الشاشة. تأكد من اللي يتفرج إن الرسم ظاهر. اقفل بـ Esc.",
    KyveAchievements: "جرّب أدواتك وافتح شارات تنحفظ عندك على هالجهاز.",
    FakeTyping: "زر الخاص يبيّن إنك تكتب لمدة دقيقة. اضغطه مرة ثانية للإيقاف. التجربة هنا محلية.",
    FakeVoiceRoom: "رتّب شخصياتك وبدّل حالة المايك بدون اتصال فعلي.",

    AvatarDock: "اضغط على أفتارك وبتلقى أزرار الفويس اللي مشغّلها.",
    KeyboardFix:
        "كتبت والكيبورد مقلوب؟ اضغط Ctrl+Shift+F8 أو Alt+Shift+K. إذا ما حدّدت شي بيتحوّل السطر كله.",
    KyveStudio: "عدّل البيس وحدّة صوتك وضغط المايك. شغّلها قبل ما تدخل الفويس.",
    KyveIsland: "شف رومك ووش تسمع وآخر منشن جاك بشريط واحد.",
    QuickPanel: "اكتم مايكك أو سماعتك وبدّل صورة الشير من هنا.",
    ArabicPlus:
        "خلّ أسامي الإضافات وقوايمها بالعربي، وابحث عنها بالعربي أو الإنجليزي.",
    PluginDoctor: "شيّك وش ناقص إضافاتك ووش ممكن يتعارض معها.",
    KyveGlass: "خلّ خلفية القوايم زجاجية واضبط التغبيش على كيفك.",
    MiniCall: "اسحب لوحة المكالمة وحطها بالمكان اللي يناسبك.",
    SmoothAnimations:
        "اضبط سرعة فتح القوايم. إذا مقلّل الحركة بجهازك ما راح تتحرك.",
    ShareZoom: "اضغط Alt وحرّك بكرة الماوس. اسحب عشان تتنقل ودبل كلك عشان ترجع.",
    ShareCover: "حط صورة مكان الشير وارجع لشاشتك متى ما بغيت.",
    KyveLink: "اربط مع خويك بنفس الشبكة وشارك ضبط الصوت.",
    KyveDeck: "تحكّم بالصوت من جوالك وأنت على نفس الشبكة.",
    VoiceReplayBuffer:
        "احفظ آخر جزء من صوت المكالمة. تأكد إن اللي معك موافقين قبل التسجيل.",
    FriendsInVoice: "شف ربعك بأي روم وادخل معهم أو احفظ الروم عندك.",
    Mc5mrFakeVoiceDetector:
        "ينبّهك لو ظهر كلام مع الميوت. ما يثبت إن الشخص يسمعك.",
    Mc5mrShareFreeze: "جمّد صورة الشير وارجع للبث وقت ما تبي.",
    Mc5mrUpdates: "شيّك إذا فيه تحديث جديد للبرنامج.",
    Mc5mrResources: "شف كم يستهلك البرنامج من جهازك.",
    Mc5mrClientDiagnostics: "شيّك على حالة البرنامج عشان تعرف وين المشكلة.",
    Mc5mrZeroWidthSanitizer: "نظّف النص من الحروف اللي ما تبان.",
    ArabicUI: "يعرّب أجزاء من ديسكورد. شغّله وأعد تشغيل البرنامج مرّة.",
    BetterMicrophone: "يعطيك خيارات زيادة لضبط المايك على الكمبيوتر.",
    BetterScreenshare: "عدّل جودة الشير وعدد الفريمات.",
    VoiceLock: "خلّك على الروم اللي اخترته.",
    SavedTexts: "احفظ الكلام اللي تكرره عشان تلقاه بسرعة.",
    Mc5mrAFK: "اضبط وش يصير إذا تركت الجهاز فترة.",
    Mc5mrChatControls: "رتّب أدوات الشات على كيفك.",
    Mc5mrCommands: "تلقى أوامر إضافية تستخدمها بالشات.",
    Mc5mrFirstMessageGuard: "ينبّهك وأنت ترسل أول رسالة.",
    Mc5mrServerVoiceLab: "جرّب خيارات صوت السيرفر من هنا.",
    Mc5mrShareClientConfig: "اضبط خيارات مشاركة الشاشة عندك.",
    Mc5mrStreamGuard: "راجع إعدادات حماية البث قبل تشغّل الشير.",
    Mc5mrDisableAnimations: "إذا الحركات تزعجك، طفّها من هنا.",
    GameActivityToggle: "اختر إذا تبي لعبتك تطلع بحالتك أو لا.",
    FollowList: "رتّب قائمة اللي تتابعهم.",
    SharePerms: "شيّك على صلاحيات مشاركة الشاشة.",
    ChatGrid: "رتّب محادثاتك جنب بعض.",
    CustomStreamPreview: "غيّر المعاينة اللي تطلع للشير.",
    CustomLoadingLogo: "حط شعارك وقت ما يفتح البرنامج.",
    BetterFormattingRedux: "نسّق كلامك من شريط أدوات الكتابة.",
    MessageReminders: "خلّ البرنامج يذكّرك برسالة بعدين.",
    MessageTags: "حط وسم على الرسالة عشان تلقاها بسرعة.",
    DraftList: "شف الرسايل اللي كتبتها ولسه ما أرسلتها.",
    ChannelNotes: "اكتب لك ملاحظة لكل روم.",
    Calculator: "احسب اللي تبيه بدون ما تطلع من ديسكورد.",
    QuietHours: "حدّد متى تبي ترتاح من التنبيهات.",
    DisableAnimations: "طفّ الحركات اللي تطلع بالواجهة.",
    CopyArabicText: "انسخ الكلام العربي من الشات.",
    VoiceCount: "شف كم واحد داخل الفويس.",
    VoiceVUMeters: "شف مستوى الصوت بالفويس.",
    MessageTimestamps: "اضبط كيف يطلع وقت الرسايل.",
    ScreenShareAlert: "ينبّهك إذا شغّلت الشير.",
    BetterNotesBox: "اكتب ملاحظاتك وارجع لها متى ما بغيت.",
};
const words = {
    "فعّل الإضافة من قائمة الإضافات لاستخدامها.":
        "شغّل الإضافة من القائمة عشان تستخدمها.",
    "اختر صورة حتى 5 MB": "اختَر صورة حجمها ٥ ميغا أو أقل",
    "إرسال إلى الكيبل": "ارسل الصوت للكيبل",
    "تجربة المايك": "جرّب المايك",
    "تحديث الأجهزة": "حدّث الأجهزة",
    "اختيار الكيبل في ديسكورد": "خلّ الكيبل مايك ديسكورد",
    "إيقاف الصوت المحلي": "وقّف الصوت المحلي",
    "معاينة بالسماعة • 8 ثوانٍ": "اسمع صوتك • ٨ ثواني",
    "المؤشر يقيس الصوت محليًا. عند تغيير مدخل ديسكورد يبقى مختارًا حتى تعيده يدويًا.":
        "المؤشر يبيّن الصوت عندك بس. إذا غيّرت مايك ديسكورد، رجّعه بنفسك إذا خلصت.",
    "استخدم سماعة رأس للمعاينة. لويندوز اختر مخرج الكيبل الافتراضي هنا ومدخله في ديسكورد. الإرسال للكيبل مستمر حتى توقفه.":
        "البس سماعتك قبل تجرّب. اختَر مخرج الكيبل هنا ومدخله بديسكورد. الصوت بيستمر لين توقفه.",
    "ابدأ الشير ثم بدّل الصورة من هنا. لا تصغّر نافذة الصورة. الصوت مستمر. تأكد من المشاهد قبل عرض محتوى خاص.":
        "شغّل الشير وبدّل الصورة من هنا. لا تصغّر نافذتها، الصوت بيكمل. اسأل اللي يتفرج وش يشوف قبل تفتح شي خاص.",
    "عرض الصورة داخل الشير": "حط الصورة بالشير",
    "استعادة البث": "رجّع الشير",
    "دعوة جديدة": "سوّ دعوة",
    "قطع الاتصال": "افصل",
    "قبول وإنشاء رد": "اقبل وجهّز الرد",
    "إرسال إعدادات الصوت": "ارسل ضبط الصوت",
    "إكمال بالرد": "كمّل الربط",
    نسخ: "انسخ",
    الجهير: "البيس",
    "الترددات المتوسطة": "الميد",
    "الترددات العالية": "الحدّة",
    "ضبابية الخلفية": "تغبيش الخلفية",
    "مدة الحركة": "وقت الحركة",

    "User Settings": "إعدادات حسابك",
    "App Settings": "إعدادات البرنامج",
    "My Account": "حسابي",
    "Voice & Video": "الصوت والكاميرا",
    Video: "الكاميرا",
    Notifications: "التنبيهات",
    Language: "اللغة",
    Accessibility: "سهولة الاستخدام",
    Chat: "الشات",
    "Activity Privacy": "خصوصية النشاط",
    Themes: "الثيمات",
    Updater: "التحديثات",
    "Backup & Restore": "نسخ واسترجاع",
    Profiles: "البروفايلات",
    Devices: "الأجهزة",
    Connections: "الحسابات المربوطة",
    Friends: "الأصدقاء",
    Online: "أونلاين",
    Pending: "الطلبات",
    Blocked: "المحظورين",
    "Add Friend": "أضف خوي",
    "Direct Messages": "الخاص",
    All: "الكل",
    New: "جديد",
    Mute: "اكتم المايك",
    Unmute: "افتح المايك",
    Deafen: "اكتم السماعة",
    Undeafen: "افتح السماعة",
    Disconnect: "اطلع من الاتصال",
    "Share Your Screen": "شغّل الشير",
    "Stop Streaming": "وقف الشير",
    "Voice Connected": "متصل بالفويس",
    "Voice Hub tabs": "تبويبات الفويس",
    Microphone: "المايك",
    "Input Volume": "صوت المايك",
    "Output Volume": "صوت السماعة",
    "Input Mode": "طريقة التحدث",
    "Voice Activity": "بالصوت",
    "Push to Talk": "اضغط عشان تتكلم",
    "Noise Suppression": "عزل الإزعاج",
    "Echo Cancellation": "إلغاء الصدى",
    Enable: "شغّل",
    Disable: "طفّ",
    On: "شغّال",
    Off: "طافي",
    Apply: "طبّق",
    Restart: "أعد التشغيل",
    "Restart Required": "لازم تعيد التشغيل",
    Required: "مطلوب",
    Favorites: "المفضلة",
    "User Plugins": "إضافاتك",
    "Total Plugins": "كل الإضافات",
    Configure: "اضبط",
    Edit: "عدّل",
    Remove: "شيل",
    Add: "أضف",
    Import: "استورد",
    Export: "صدّر",
    Clear: "امسح",
    Test: "جرّب",
    Preview: "معاينة",
    Advanced: "متقدّم",
    Show: "أظهر",
    Hide: "أخفِ",
    Always: "دايم",
    Never: "أبد",
    None: "بدون",
    Custom: "مخصص",
    Quality: "الجودة",
    Resolution: "الدقة",
    "Frame Rate": "الفريمات",
    Duration: "المدة",
    "Save Clip": "احفظ المقطع",
    Recording: "يسجّل",
    Hotkey: "الاختصار",
    "Keyboard Shortcut": "اختصار الكيبورد",
    "Check for Updates": "شيّك على التحديثات",
    "Plugin Management": "إدارة الإضافات",
    Plugins: "الإضافات",
    Settings: "الإعدادات",
    "Search for a plugin...": "وش الإضافة اللي تدور عليها؟",
    "Filter by Type": "فلتر حسب النوع",
    "Filter by Tags": "فلتر حسب الوسم",
    "Show All": "الكل",
    "Show Enabled": "اللي شغّلتها",
    "Show Disabled": "اللي طفيتها",
    "Show UserPlugins": "إضافاتك",
    "Show New": "الجديدة",
    "Show Favorites": "المفضلة",
    "Show API Plugins": "إضافات الربط",
    "Show Vencord": "فينكورد",
    "Show Equicord": "إيكويكورد",
    "No plugins meet the search criteria.": "ما لقينا إضافة بهالاسم.",
    "There are no settings for this plugin.": "هالإضافة ما لها إعدادات.",
    "Press the cog wheel or info icon to get more info on a plugin":
        "اضغط الترس أو علامة المعلومات عشان تعرف أكثر.",
    "Plugins with a cog wheel have settings you can modify!":
        "اللي عليها ترس تقدر تعدّل إعداداتها.",
    "Restart required!": "لازم تعيد التشغيل",
    "Restart Now": "أعد التشغيل الحين",
    "This plugin is required by:": "هالإضافات تحتاجها",
    "Mc5mr edition author": "صاحب نسخة Mc5mr",
    Save: "احفظ",
    "Save Changes": "احفظ التغييرات",
    Cancel: "إلغاء",
    Close: "سكّر",
    Reset: "رجّع الافتراضي",
    "Reset Settings": "رجّع الإعدادات",
    Enabled: "شغّال",
    Disabled: "طافي",
    Default: "الافتراضي",
    Search: "بحث",
    Copy: "انسخ",
    General: "عام",
    Appearance: "الشكل",
    Audio: "الصوت",
    Volume: "مستوى الصوت",
    "Input Device": "المايك",
    "Output Device": "السماعة",
    Keybinds: "الاختصارات",
    "Font for Arabic UI text": "وش الخط اللي تبيه للعربي؟",
    "Discord default": "خط ديسكورد",
    "Friends in Voice": "ربعك بالفويس",
    "In voice": "بالفويس",
    "My list": "قائمتي",
    Alerts: "التنبيهات",
    "Quiet rooms": "رومات هادية",
    "Status signals": "إشارات الحالة",
    Log: "السجل",
    Privacy: "الخصوصية",
    "All rooms": "كل الرومات",
    Join: "ادخل",
    Joined: "أنت هنا",
    Locked: "مقفّل",
    "Open chat": "افتح الشات",
    "Copy link": "انسخ الرابط",
    Note: "ملاحظة",
    LIVE: "يبث",
    FRIEND: "خويك",
    "Here because of:": "موجود عشان",
    "OFFLINE · VOICE": "أوفلاين · بالفويس",
    "friends in voice": "من ربعك بالفويس",
    "Replay Buffer": "إعادة الصوت",
    Start: "شغّل",
    Stop: "وقّف",
    Delete: "احذف",
};
export const wording = (value) =>
    Object.hasOwn(words, value) ? words[value] : value;
const scope =
    '.vc-addon-card:has(.vc-plugins-info-button),[role="tablist"] [role="tab"],[class*="panels_"] button,[class*="panels_"] [role="button"],[class*="sidebar_"] [role="tab"],.vc-settings-tab,.vc-plugins-filter-controls,' +
    ".vc-plugins-grid,.vc-plugins-ui-elements,.vc-plugins-info-card,.vc-plugins-stats-container,.vc-plugins-settings,.vc-plugin-modal-header,.vc-plugin-modal-info,.vc-settings-modal-content,.vc-plugins-restart-button,.mv-home-link,.mv-top,.mv-room footer button,.mv-room-info>span:first-child,.mv-room b,.mv-room button,.vc-vrb-panel";
const skip =
    "textarea,.vc-plugin-modal-author,[data-user-id],[contenteditable],[data-slate-editor],code,pre,[id^=message-content-],.mv-room-title,.mv-note,.vc-addon-author";
export function arabic(host, signal) {
    const restore = [],
        originals = new WeakMap(),
        phrases = new Map(Object.entries(words));
    for (const [id, plugin] of Object.entries(host.Plugins?.plugins ?? {})) {
        if (!Object.hasOwn(names, id)) continue;
        const previous = plugin.searchTerms;
        if (previous != null && !Array.isArray(previous)) continue;
        const terms = [...(previous || []), names[id]];
        if (
            Object.isExtensible(plugin) &&
            Object.getOwnPropertyDescriptor(plugin, "searchTerms")?.writable !==
                false
        ) {
            try {
                plugin.searchTerms = terms;
                restore.push(() => {
                    if (plugin.searchTerms !== terms) return;
                    if (previous === undefined) delete plugin.searchTerms;
                    else plugin.searchTerms = previous;
                });
            } catch {}
        }
        const desc =
            help[id] ||
            packs[id]?.description ||
            (names[id].startsWith("إخفاء ")
                ? "يخفي " + names[id].slice(6) + " من واجهتك."
                : null);
        if (desc && typeof plugin.description === "string")
            phrases.set(plugin.description.trim(), desc);
        for (const [key, value] of Object.entries(packs[id]?.settings ?? {})) {
            const option = plugin.settings?.def?.[key] ?? plugin.options?.[key];
            if (
                typeof option?.description === "string" &&
                typeof value === "string"
            )
                phrases.set(option.description.trim(), value);
        }
    }
    function update(node, attr) {
        const el = attr ? node : node.parentElement;
        if (!el || el.closest(skip)) return;
        const raw = attr ? el.getAttribute(attr) : node.data;
        const key = raw?.trim();
        if (!key) return;
        if (
            !attr &&
            el.closest('[class*="panels_"]') &&
            !el.closest(".vc-vrb-panel")
        )
            return;
        if (
            attr &&
            el.matches("input") &&
            attr !== "placeholder" &&
            attr !== "aria-label"
        )
            return;
        const title = el.closest(".vc-addon-title,.vc-plugin-modal-header h1");
        const value = title
            ? label(key)
            : (phrases.get(key) ??
              (el.closest(
                  ".vc-plugins-settings,.vc-plugins-grid,.vc-plugin-modal-info",
              ) && Object.hasOwn(names, key)
                  ? names[key]
                  : null));
        if (!value || value === key) return;
        const result = raw.replace(key, () => value);
        let entries = originals.get(node);
        if (!entries) originals.set(node, (entries = new Map()));
        if (entries.get(attr)?.result === raw) return;
        entries.set(attr, { raw, result });
        if (attr) el.setAttribute(attr, result);
        else node.data = result;
    }
    function walk(root) {
        if (root.nodeType === 3) return update(root);
        if (root.nodeType !== 1 || root.matches(skip)) return;
        for (const attr of ["placeholder", "aria-label", "title"])
            if (root.hasAttribute(attr)) update(root, attr);
        for (const node of root.childNodes) walk(node);
    }
    function scan(root) {
        const el = root.nodeType === 3 ? root.parentElement : root;
        if (el?.closest?.(skip)) return;
        if (el?.closest?.(scope)) walk(root);
        else root.querySelectorAll?.(scope).forEach(walk);
    }
    const pending = new Set();
    let frame = 0;
    function enqueue(node) {
        pending.add(node);
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            for (const root of pending) {
                if (!root.isConnected) continue;
                let parent = root.parentNode;
                while (parent && !pending.has(parent)) parent = parent.parentNode;
                if (!parent) scan(root);
            }
            pending.clear();
        });
    }
    const observer = new MutationObserver((records) => {
        let lastContainer, ignored;
        for (const r of records) {
            if (lastContainer !== r.target) {
                lastContainer = r.target;
                ignored = r.target.nodeType === 1 &&
                    !!r.target.closest('[data-list-id="chat-messages"],[id^="chat-messages-"],[data-slate-editor]');
            }
            if (ignored) continue;
            if (!r.target.isConnected) continue;
            if (r.type === "attributes") {
                const el = r.target;
                if (
                    phrases.has(el.getAttribute(r.attributeName)?.trim()) &&
                    el.closest(scope)
                )
                    update(el, r.attributeName);
            } else if (r.type === "childList") {
                for (const n of r.addedNodes) {
                    if (n.nodeType === 1 && n.id.startsWith("message-content-"))
                        continue;
                    if (n.isConnected && (n.nodeType === 1 || n.nodeType === 3)) enqueue(n);
                }
            } else if (
                originals.get(r.target)?.get(undefined)?.result !==
                r.target.data
            )
                enqueue(r.target);
        }
    });
    function pause() {
        observer.disconnect();
        cancelAnimationFrame(frame);
        frame = 0;
        pending.clear();
    }
    // While hidden, record only the first mutation. An unchanged tab needs no rescan.
    let dirty = true;
    const hiddenObserver = new MutationObserver(() => {
        dirty = true;
        hiddenObserver.disconnect();
    });
    function resume() {
        dirty ||= pending.size > 0 || observer.takeRecords().length > 0 || hiddenObserver.takeRecords().length > 0;
        hiddenObserver.disconnect();
        pause();
        if (document.hidden) {
            if (!dirty) hiddenObserver.observe(document.body, {
                childList:true, subtree:true, characterData:true,
                attributeFilter:["placeholder","aria-label","title"]
            });
            return;
        }
        if (dirty) scan(document);
        dirty = false;
        observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["placeholder", "aria-label", "title"],
        });
    }
    resume();
    document.addEventListener("visibilitychange", resume, {signal});
    signal.addEventListener(
        "abort",
        () => {
            hiddenObserver.disconnect();
            pause();
            for (const undo of restore) undo();
            function revert(node) {
                for (const [attr, { raw, result }] of originals.get(node) ??
                    []) {
                    if (attr && node.getAttribute(attr) === result)
                        node.setAttribute(attr, raw);
                    if (!attr && node.data === result) node.data = raw;
                }
                for (const child of node.childNodes) revert(child);
            }
            document.querySelectorAll(scope).forEach(revert);
        },
        { once: true },
    );
}
