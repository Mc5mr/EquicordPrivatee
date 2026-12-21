import definePlugin from "@utils/types";
import { Devs } from "@utils/constants";

/*
 * FullishArabicUi
 * تعريب موسّع لواجهة ديسكورد/إكويكورد:
 * - يمشي على كل النصوص في DOM
 * - أي نص مطابق لمفتاح في MAP يستبدله بالعربي
 * ملاحظة: خلي لغة Discord على English (US) عشان النصوص تطابق القاموس.
 */

const MAP: Record<string, string> = {
    // شريط اليسار والـ Tabs
    "Home": "الرئيسية",
    "Friends": "الأصدقاء",
    "Direct Messages": "الرسائل الخاصة",
    "Nitro": "نيترو",
    "Inbox": "الوارد",
    "Threads": "السلاسل",
    "Activity": "النشاط",
    "Active Now": "نشط الآن",

    // شاشة تسجيل الدخول (login screen)
    "Go back": "رجوع",
    "Welcome back!": "مرحبًا بعودتك!",
    "We're so excited to see you again!": "سعداء جدًا برؤيتك مرة أخرى!",
    "Email or Phone Number": "البريد الإلكتروني أو رقم الجوال",
    "Password": "كلمة المرور",
    "Forgot your password?": "هل نسيت كلمة المرور؟",
    "Log In": "تسجيل الدخول",
    "Need an account?": "ما عندك حساب؟",
    "Register": "سجّل الآن",
    "Log in with QR Code": "تسجيل الدخول عبر رمز QR",
    "Scan this with the Discord mobile app to log in instantly.": "امسح هذا باستخدام تطبيق ديسكورد على الجوال لتسجيل الدخول فورًا.",
    "Or, sign in with passkey": "أو قم بتسجيل الدخول بمفتاح أمني",

    // قوائم الفرند
    "Pending": "معلّقة",
    "Message Requests": "طلبات الرسائل",
    "Message Requste": "طلبات الرسائل",
    "Shop": "المتجر",
    "Quests": "المهام",
    "Online": "متصل",
    "Onilne": "متصل",
    "All Friends": "كل الأصدقاء",
    "Received": "الواردة",
    "Sent": "المرسلة",

    // منيو الشخص والملفات الشخصية
    "Message": "رسالة",
    "Start a Call": "بدء مكالمة",
    "Add Note": "إضافة ملاحظة",
    "Only visible to you": "مرئية لك فقط",
    "Add Friend Nickname": "إضافة لقب للصديق",
    "Invite to Server": "دعوة إلى سيرفر",
    "Remove Friend": "إزالة صديق",
    "Ignore": "تجاهل",
    "Block": "حظر",
    "Report User Profile": "الإبلاغ عن ملف المستخدم",
    "View Full Profile": "عرض الملف الشخصي الكامل",
    "Switch Accounts": "تبديل الحسابات",
    "Manage Accounts": "إدارة الحسابات",
    "Edit Profile": "تعديل الملف الشخصي",
    "Set Custom Status": "تعيين حالة مخصصة",
    "Edit Custom Status": "تعديل الحالة المخصصة",
    "Clear Status": "مسح الحالة",

    // خيارات إضافية للقنوات
    "Pin Channel to Top": "تثبيت القناة في الأعلى",
    "Copy Link": "نسخ الرابط",
    "Open Chat": "فتح الدردشة",
    "Hide Names": "إخفاء الأسماء",
    "Permissions": "الصلاحيات",
    "Duplicate Channel": "تكرار القناة",
    "Create Voice Channel": "إنشاء قناة صوتية",
    "Delete Channel": "حذف القناة",
    "Jump To First Message": "الانتقال إلى أول رسالة",
    "Jump To Last Message": "الانتقال إلى آخر رسالة",
    "Voice Tools": "أدوات الصوت",
    "Pin voice channel": "تثبيت القناة الصوتية",
    "Pull list (0)": "قائمة السحب (0)",
    "Follow list (3)": "قائمة المتابعة (3)",
    "Freeze list (0)": "قائمة التجميد (0)",

    // نوافذ تأكيد الحظر/الاتصال
    "Block User": "حظر المستخدم",
    "Are you sure you want to block": "هل أنت متأكد أنك تريد حظر",
    "Blocking this user will remove them from your friends list, prevent them from messaging or calling you directly, and hide their messages in shared servers.": "سيؤدي حظر هذا المستخدم إلى إزالته من قائمة أصدقائك، ومنعه من مراسلتك أو الاتصال بك مباشرة، وإخفاء رسائله في السيرفرات المشتركة.",
    "Unblock User": "إلغاء حظر المستخدم",
    "Are you sure you want to unblock": "هل أنت متأكد أنك تريد إلغاء حظر",
    "They will be able to send you messages and server invites, and see your status. They will not be automatically re-added to your friends list.": "سيكون بإمكانهم إرسال الرسائل ودعوات السيرفر إليك ورؤية حالتك، ولن تتم إعادتهم تلقائيًا إلى قائمة أصدقائك.",
    "Disconnect?": "قطع الاتصال؟",
    "Are you sure you want to disconnect?": "هل أنت متأكد أنك تريد قطع الاتصال؟",
    "Stop Streaming?": "إيقاف البث؟",
    "Are you sure you want to stop streaming?": "هل أنت متأكد أنك تريد إيقاف البث؟",

    // إعدادات الخصوصية والأمان
    "Allow direct messages from server members": "السماح بالرسائل الخاصة من أعضاء السيرفر",
    "This setting is applied when you join a new server. It does not change your settings for existing servers.": "يتم تطبيق هذا الإعداد عند انضمامك إلى سيرفر جديد، ولا يغيّر إعداداتك للسيرفرات الحالية.",
    "Enable message requests from server members you may not know": "تفعيل طلبات الرسائل من أعضاء السيرفر الذين قد لا تعرفهم",
    "Receive message requests from members of servers you are in. If disabled, you can still receive message requests from friends or users who have your direct contact information.": "تلقي طلبات الرسائل من أعضاء السيرفرات التي تتواجد فيها. إذا عطلت هذا الخيار، فستستمر في تلقي طلبات الرسائل من الأصدقاء أو المستخدمين الذين لديهم معلومات اتصالك مباشرة.",

    // أدوات وأزرار الاتصال الصوتي/المرئي
    "Pop Out": "فصل النافذة",
    "Full Screen": "ملء الشاشة",
    "Invite": "دعوة",
    "More Options": "المزيد من الخيارات",
    "Invite to Voice": "دعوة للمحادثة الصوتية",
    "Grid view": "عرض الشبكة",
    "Turn On Camera": "تشغيل الكاميرا",
    "Turn Off Camera": "إيقاف الكاميرا",
    "Share Your Screen": "مشاركة الشاشة",
    "Stop Streaming": "إيقاف البث",
    "You do not have permissions to use Activities in this channel.": "لا تملك الصلاحيات لاستخدام الأنشطة في هذه القناة.",
    "You do not have permissions to turn on your camera in this channel.": "لا تملك الصلاحيات لتشغيل الكاميرا في هذه القناة.",
    "Mute Yourself": "كتم الميكروفون",
    "Unmute Yourself": "إلغاء كتم الميكروفون",
    "Deafen Yourself": "إسكات نفسك",
    "Undeafen Yourself": "إلغاء الإسكات عن نفسك",

    // إعدادات الصوت/الفيديو المتقدمة
    "Echo Cancellation": "إلغاء صدى الصوت",
    "Advanced Voice Settings": "إعدادات الصوت المتقدمة",
    "Advanced Video Settings": "إعدادات الفيديو المتقدمة",
    "Voice Diagnostics": "تشخيصات الصوت",
    "Show Non-Video Participants": "إظهار المشاركين بدون فيديو",
    "Hide Non-Video Participants": "إخفاء المشاركين بدون فيديو",
    "Change Layout": "تغيير طريقة العرض",
    "Focus view": "عرض التركيز",
    "Grid": "شبكة",
    "Focus": "تركيز",
    "Screen Share Quality": "جودة مشاركة الشاشة",
    "Stream Quality": "جودة البث",
    "Resolution": "الدقة",
    "Frame Rate": "معدل الإطارات",

    // منيو الشخص – إضافات البلوقنات
    "Copy User ID": "نسخ معرف المستخدم",
    "Copy user ID": "نسخ معرف المستخدم",
    "Copy ID": "نسخ المعرف",
    "Copy User URL": "نسخ رابط المستخدم",
    "Copy user URL": "نسخ رابط المستخدم",
    "Copy User Mention": "نسخ منشن المستخدم",
    "Copy user Mention": "نسخ منشن المستخدم",
    "Copy Username": "نسخ اسم المستخدم",
    "Copy Profile Colors": "نسخ ألوان الملف الشخصي",
    "View Avatar": "عرض الصورة الرمزية",
    "View Reviews": "عرض التقييمات",
    "View Raw": "عرض البيانات الخام",
    "View Raw Variant": "عرض النسخة الخام",
    "View Voice Logs": "عرض سجلات الصوت",
    "Message Logger": "مسجل الرسائل",
    "Open Logs For User": "فتح السجلات لهذا المستخدم",
    "Open Loges For User": "فتح السجلات لهذا المستخدم",
    "Blacklist User": "إضافة المستخدم للقائمة السوداء",
    "Whitelist User": "إضافة المستخدم للقائمة البيضاء",
    "Stalk User": "متابعة المستخدم",
    "Disable": "تعطيل",

    // عناصر شريط الرسائل وقائمة الزائد (+)
    "Open": "فتح",
    "Message @...": "رسالة @...",
    "Upload a File": "رفع ملف",
    "Create Poll": "إنشاء تصويت",
    "Use Apps": "استخدام التطبيقات",
    "Send Voice Message": "إرسال رسالة صوتية",

    // فئات ألعاب البوتات والأنشطة
    "Bot Games": "ألعاب البوتات",
    "Action Games": "ألعاب الأكشن",

    // صفحة الاتصالات والربط (Connections)
    "Add accounts to your profile": "إضافة حسابات إلى ملفك الشخصي",
    "This information will not be shared outside of Discord without your permission, and is used in accordance with Discord’s Privacy Policy.": "لن يتم مشاركة هذه المعلومات خارج ديسكورد دون إذنك، وتُستخدم وفقًا لسياسة الخصوصية الخاصة بديسكورد.",
    "NO CONNECTIONS": "لا توجد اتصالات بعد",
    "Connect your accounts to unlock special Discord integrations": "اربط حساباتك لفتح تكاملات ديسكورد الخاصة",
    "Connect your Bluesky Account": "ربط حساب Bluesky الخاص بك",
    "Verify your Bluesky account and show it off on your profile!": "تحقق من حساب Bluesky الخاص بك واعرضه في ملفك الشخصي!",
    "Handle": "المعرّف",

    // إعدادات الإشعارات العامّة والأصوات
    "Enable Desktop Notifications": "تفعيل إشعارات سطح المكتب",
    "If you’re looking for per-channel or per-server notifications, right-click the desired server icon and select Notification Settings.": "إذا كنت تبحث عن إشعارات مخصصة لقناة أو سيرفر معين، فانقر بزر الماوس الأيمن على أيقونة السيرفر المطلوبة ثم اختر إعدادات الإشعارات.",
    "Enable Taskbar Flashing": "تفعيل وميض شريط المهام",
    "Flashes the app in your taskbar when you have new notifications.": "يُومض التطبيق في شريط المهام عند وجود إشعارات جديدة.",
    "Notify me when...": "أعلمني عندما...",
    "People I know start streaming in small servers": "يبدأ أشخاص أعرفهم بالبث في سيرفرات صغيرة",
    "Friends update their profile": "يحدّث الأصدقاء ملفاتهم الشخصية",
    "Someone reacts to my messages": "يتفاعل شخص ما مع رسائلي",
    "All Messages": "كل الرسائل",
    "Only Direct Messages": "الرسائل الخاصة فقط",
    "Never": "أبدًا",
    "New Message": "رسالة جديدة",
    "Preview Sound": "معاينة الصوت",
    "New Message in the channel I’m currently reading": "رسالة جديدة في القناة التي أقرأها حاليًا",
    "Incoming Ring": "رنين مكالمة واردة",
    "Disable All Notification Sounds": "تعطيل جميع أصوات الإشعارات",
    "Disables all notification sounds, including voice & video sound effects. Your individual sound preferences will be saved and restored if you turn this on.": "يعطّل جميع أصوات الإشعارات، بما في ذلك مؤثرات الصوت والفيديو. سيتم حفظ تفضيلاتك الصوتية الفردية واستعادتها إذا فعّلت هذا الخيار.",
    "Related Settings": "إعدادات ذات صلة",
    "Enable/disable sounds that play when you’re in a call, like Mute, Unmute, Deafen, and more.": "تفعيل أو تعطيل الأصوات التي تعمل أثناء المكالمة، مثل كتم الصوت وإلغاء الكتم والإسكات وغير ذلك.",

    // إشعارات البريد الإلكتروني والشارات
    "Badges": "الشارات",
    "Enable Unread Message Badge": "تفعيل شارة الرسائل غير المقروءة",
    "Shows a red badge on the app icon when you have unread messages.": "يُظهر شارة حمراء على أيقونة التطبيق عند وجود رسائل غير مقروءة.",
    "Email": "البريد الإلكتروني",
    "Communication Emails": "رسائل التواصل",
    "Receive emails for missed calls, messages, and message digests.": "تلقي رسائل بريد إلكتروني للمكالمات الفائتة والرسائل وملخصات الرسائل.",
    "Social Emails": "رسائل البريد الاجتماعي",
    "Receive emails for friend requests, new friend suggestions, and events in your server.": "تلقي رسائل بريد إلكتروني لطلبات الصداقة واقتراحات الأصدقاء الجديدة والفعاليات في سيرفرك.",
    "Announcements and Update Emails": "رسائل الإعلانات والتحديثات",
    "Receive emails about product updates, our newest features, improvements and bug fixes.": "تلقي رسائل بريد إلكتروني حول تحديثات المنتج وأحدث الميزات والتحسينات وإصلاح الأخطاء.",
    "Tip Emails": "رسائل النصائح والإرشادات",
    "Receive emails with helpful advice on how to use Discord and information on lesser known features.": "تلقي رسائل بريد إلكتروني تحتوي على نصائح مفيدة حول كيفية استخدام ديسكورد ومعلومات عن الميزات الأقل شهرة.",
    "Recommendations Emails": "رسائل التوصيات",
    "Receive emails with recommended servers and suggested events.": "تلقي رسائل بريد إلكتروني تحتوي على السيرفرات الموصى بها والفعاليات المقترحة.",
    "Unsubscribe from all marketing emails": "إلغاء الاشتراك في جميع رسائل البريد التسويقية",
    "This includes any emails about product updates, new features, tips on using Discord, and recommendations on new servers, events or stage channels.": "يتضمن ذلك أي رسائل بريد إلكتروني حول تحديثات المنتج والميزات الجديدة ونصائح استخدام ديسكورد والتوصيات بشأن السيرفرات الجديدة أو الفعاليات أو قنوات المسرح.",
    "Unsubscribe": "إلغاء الاشتراك",

    // إعدادات الإشعارات المتقدمة
    "Hide Advanced Notification Settings": "إخفاء إعدادات الإشعارات المتقدمة",
    "Mobile Notification Delay": "تأخير إشعارات الجوال",
    "Discord won’t send push notifications to your mobile device while you’re active on your computer. Use this setting to choose how long you need to be inactive on desktop before mobile notifications start again.": "لن يرسل ديسكورد إشعارات دفع إلى جهازك المحمول طالما أنك نشط على الكمبيوتر. استخدم هذا الإعداد لتحديد المدة التي يجب أن تكون فيها غير نشط على سطح المكتب قبل أن تبدأ إشعارات الجوال مرة أخرى.",
    "1 minute": "دقيقة واحدة",
    "Allow playback and usage of /tts command": "السماح بتشغيل واستخدام أمر /tts",
    "Using the /tts command speaks your message out loud. Turn this off if you prefer to see /tts messages as text only. You can control the speed of playback on the accessibility page.": "يؤدي استخدام أمر /tts إلى نطق رسالتك بصوت مسموع. أوقف هذا الخيار إذا كنت تفضّل رؤية رسائل /tts كنص فقط. يمكنك التحكم في سرعة التشغيل من صفحة إمكانية الوصول.",
    "Speak all messages out loud": "نطق جميع الرسائل بصوت مسموع",
    "Speaks messages out loud, even if they weren’t using the /tts command.": "ينطق الرسائل بصوت مسموع حتى لو لم تكن تستخدم أمر /tts.",
    "For all channels": "لكل القنوات",
    "Only for currently selected channel": "فقط للقناة المحددة حاليًا",

    // واجهة إكويكورد الرئيسية والإجراءات السريعة
    "Support the Project": "دعم المشروع",
    "Please consider supporting the development of Equicord by donating!": "يرجى دعم تطوير إكويكورد عن طريق التبرع!",
    "Donate": "تبرع",
    "Contributions": "المساهمات",
    "Thank you for contributing!": "شكرًا لك على مساهمتك!",
    "Since you've contributed to Equicord you now have a cool new badge!": "بما أنك ساهمت في إكويكورد، لديك الآن شارة جديدة رائعة!",
    "See what you've contributed to": "شاهد ما ساهمت به",
    "Quick Actions": "إجراءات سريعة",
    "Common actions you might want to perform. These shortcuts give you quick access to frequently used features without navigating through menus.": "إجراءات شائعة قد ترغب في القيام بها. تمنحك هذه الاختصارات وصولًا سريعًا إلى الميزات المستخدمة بكثرة دون التنقل في القوائم.",
    "Notification Log": "سجل الإشعارات",
    "Edit QuickCSS": "تعديل QuickCSS",
    "Relaunch Discord": "إعادة تشغيل ديسكورد",
    "Open Settings Folder": "فتح مجلد الإعدادات",
    "View Source Code": "عرض الكود المصدري",
    "Configure how Equicord behaves and integrates with Discord. These settings affect the Discord client’s appearance and behavior.": "تكوين كيفية تصرف إكويكورد وتكامله مع ديسكورد. تؤثر هذه الإعدادات على مظهر عميل ديسكورد وسلوكه.",
    "You can customize where this settings section appears in Discord’s settings menu by configuring the Settings Plugin.": "يمكنك تخصيص مكان ظهور قسم الإعدادات هذا في قائمة إعدادات ديسكورد عبر تكوين إضافة الإعدادات.",

    // إعدادات عميل إكويكورد المتقدمة
    "Enable Custom CSS": "تفعيل CSS المخصص",
    "Load custom CSS from the QuickCSS editor. This allows you to customize Discord's appearance with your own styles.": "تحميل CSS مخصص من محرر QuickCSS، مما يتيح لك تخصيص مظهر ديسكورد بأسلوبك.",
    "Enable React Developer Tools": "تفعيل أدوات مطوّر React",
    "Enable the React Developer Tools extension for debugging Discord's React components. Useful for plugin development.": "تفعيل امتداد أدوات مطوّر React لتصحيح مكوّنات React في ديسكورد، مفيد لتطوير الإضافات.",
    "Use Windows' native title bar instead of Discord's custom one": "استخدام شريط عنوان Windows الأصلي بدل شريط ديسكورد المخصص",
    "Replace Discord's custom title bar with the standard Windows title bar. This may improve compatibility with some window management tools.": "استبدال شريط عنوان ديسكورد المخصص بشريط عنوان Windows القياسي، مما قد يحسّن التوافق مع بعض أدوات إدارة النوافذ.",
    "Enable Window Transparency": "تفعيل شفافية النافذة",
    "Make the Discord window transparent. A theme that supports transparency is required or this will do nothing.": "جعل نافذة ديسكورد شفافة. يلزم وجود ثيم يدعم الشفافية وإلا لن يحدث شيء.",
    "This will stop the window from being resizable and prevents you from snapping the window to screen edges.": "سيمنع هذا تغيير حجم النافذة ويمنع محاذاتها لحواف الشاشة.",
    "Disable Minimum Window Size": "تعطيل الحد الأدنى لحجم النافذة",
    "Allow the Discord window to be resized smaller than its default minimum size. Useful for tiling window managers or small screens.": "السماح بتصغير نافذة ديسكورد إلى أقل من الحد الأدنى الافتراضي، مفيد لمديري النوافذ أو الشاشات الصغيرة.",
    "Register Ctrl+Q as shortcut to close Discord": "تسجيل Ctrl+Q كاختصار لإغلاق ديسكورد",
    "Add Ctrl+Q as a keyboard shortcut to close Discord. This provides an alternative to Alt+F4 for quickly closing the application.": "إضافة Ctrl+Q كاختصار لوحة مفاتيح لإغلاق ديسكورد، كبديل سريع لـ Alt+F4.",
    "Settings for Notifications sent by Vencord. This does NOT include Discord notifications (messages, etc)": "إعدادات الإشعارات المرسلة بواسطة Vencord، ولا يشمل ذلك إشعارات ديسكورد الأصلية (كالرسائل وغيرها).",
    "View Notification Log": "عرض سجل الإشعارات",

    // القائمة الجانبية لإكويكورد
    "Equicord Settings": "إعدادات إكويكورد",
    "Equicord": "إكويكورد",
    "Plugins": "الإضافات",
    "Themes": "الثيمات",
    "Updater": "المحدّث",
    "Changelog": "سجل التغييرات",
    "Cloud": "السحابة",
    "Backup & Restore": "النسخ الاحتياطي والاستعادة",
    "Patch Helper": "مساعد الرقع",
    "Token Login Manager": "مدير تسجيل الدخول بالتوكن",

    // صفحة النيترو وتعزيز السيرفر
    "Pass Nitro, score a reward": "أهدِ نيترو، واكسب مكافأة",
    "Gift a friend Nitro and choose a decoration for your profile. They get Nitro, you get a reward. Everybody scores.": "أهدِ صديقًا نيترو واختر زينة لملفك الشخصي. يحصل هو على النيترو وتحصل أنت على مكافأة.",
    "Gift Nitro": "إهداء نيترو",
    "Unlock a World of Perks with Nitro": "افتح عالمًا من المزايا مع نيترو",
    "Plans start at only $2.99/month. Cancel anytime": "تبدأ الخطط من 2.99 دولار شهريًا فقط، ويمكنك الإلغاء في أي وقت.",
    "Subscribe": "اشتراك",
    "Server Boost": "تعزيز السيرفر",
    "Server Boosting": "تعزيز السيرفرات",
    "Nitro Perks": "مزايا نيترو",
    "Nitro Basic": "نيترو الأساسي",

    // Game / Activity
    "Game": "لعبة",
    "Activity": "النشاط",
    "Game Activity": "نشاط اللعبة",
    "Disable Game Activity": "تعطيل نشاط اللعبة",
    "Enable Game Activity": "تفعيل نشاط اللعبة",

    // Auto / أدوات صوت
    "Auto Disconnect": "فصل تلقائي",
    "Auto Mute": "كتم تلقائي",
    "Auto Defen": "إسكات تلقائي",
    "Auto Deafen": "إسكات تلقائي",
    "Mic Test Loopback": "اختبار الميكروفون (Loopback)",

    // أزرار عامة وأعلى الشريط
    "Settings": "الإعدادات",
    "User Settings": "إعدادات المستخدم",
    "App Settings": "إعدادات التطبيق",
    "Server Settings": "إعدادات السيرفر",
    "Open Settings": "فتح الإعدادات",
    "Log Out": "تسجيل الخروج",
    "Logout": "تسجيل الخروج",
    "Add Friend": "إضافة صديق",
    "Create Channel": "إنشاء قناة",
    "Create Category": "إنشاء فئة",
    "Create Server": "إنشاء سيرفر",
    "Join a Server": "الانضمام إلى سيرفر",
    "Create": "إنشاء",
    "Join": "انضمام",
    "Invite People": "دعوة أشخاص",
    "Open Discord": "فتح ديسكورد",

    // إعدادات المستخدم – عام
    "My Account": "حسابي",
    "Profiles": "الملفات الشخصية",
    "User Profile": "الملف الشخصي",
    "Privacy & Safety": "الخصوصية والأمان",
    "Authorized Apps": "التطبيقات المصرح بها",
    "Devices": "الأجهزة",
    "Connections": "الاتصالات",
    "Friend Requests": "طلبات الصداقة",
    "Family Center": "مركز العائلة",

    // إعدادات المستخدم – صوت/نص/إشعارات
    "Voice & Video": "الصوت والفيديو",
    "Text & Images": "النصوص والصور",
    "Notifications": "الإشعارات",
    "Sounds": "الأصوات",
    "Keybinds": "الاختصارات",
    "Language": "اللغة",
    "Appearance": "المظهر",
    "Accessibility": "إمكانية الوصول",
    "Advanced": "متقدم",
    "Developer Mode": "وضع المطور",
    "Streamer Mode": "وضع البث",
    "Game Overlay": "واجهة الألعاب",
    "Registered Games": "الألعاب المسجلة",

    // إعدادات السيرفر
    "Overview": "نظرة عامة",
    "Roles": "الرتب",
    "Emoji": "الإيموجي",
    "Stickers": "الملصقات",
    "Integrations": "التكاملات",
    "Widget": "الودجت",
    "Audit Log": "سجل التدقيق",
    "Bans": "الحظر",
    "Invites": "الدعوات",
    "Members": "الأعضاء",
    "Moderation": "الإشراف",
    "Safety Setup": "إعدادات الأمان",
    "Security": "الأمان",
    "Server Insights": "إحصائيات السيرفر",
    "Partner Program": "برنامج الشركاء",
    "Community": "المجتمع",
    "Enable Community": "تفعيل المجتمع",

    // منيو السيرفر
    "Server Profile": "ملف السيرفر",
    "Notification Settings": "إعدادات الإشعارات",
    "Hide Muted Channels": "إخفاء القنوات المكتومة",
    "Show Muted Channels": "إظهار القنوات المكتومة",
    "Copy Invite Link": "نسخ رابط الدعوة",
    "Copy Server ID": "نسخ معرف السيرفر",
    "Leave Server": "مغادرة السيرفر",
    "Boost Server": "تعزيز السيرفر",

    // منيو القناة
    "Channel Settings": "إعدادات القناة",
    "Edit Channel": "تعديل القناة",
    "Copy Channel ID": "نسخ معرف القناة",
    "Clone Channel": "استنساخ القناة",
    "Create Invite": "إنشاء دعوة",
    "Mute Channel": "كتم القناة",
    "Unmute Channel": "إلغاء كتم القناة",
    "Mark Channel as Read": "تعيين القناة كمقروءة",

    // رسائل / أزرار في الشات
    "Edit Message": "تعديل الرسالة",
    "Delete Message": "حذف الرسالة",
    "Copy Message Link": "نسخ رابط الرسالة",
    "Reply": "رد",
    "Forward": "إعادة توجيه",
    "Pin Message": "تثبيت الرسالة",
    "Unpin Message": "إلغاء تثبيت الرسالة",
    "Pinned Messages": "الرسائل المثبتة",
    "Jump to present": "الانتقال للحالي",
    "Jump": "انتقال",
    "Edit": "تعديل",
    "Delete": "حذف",
    "Mark as Read": "تعيين كمقروء",
    "Mark as unread": "تعيين كغير مقروء",

    // صوت / ميوت
    "Mute": "كتم",
    "Unmute": "إلغاء الكتم",
    "Deafen": "إسكات",
    "Undeafen": "إلغاء الإسكات",
    "Disconnect": "قطع الاتصال",
    "Voice Settings": "إعدادات الصوت",

    // عام
    "Done": "تم",
    "Cancel": "إلغاء",
    "Save": "حفظ",
    "Save Changes": "حفظ التغييرات",
    "Close": "إغلاق",
    "Apply": "تطبيق",
    "Reset": "إعادة تعيين",
    "Back": "رجوع",
    "Next": "التالي",
    "Previous": "السابق",
    "Continue": "متابعة",
    "Skip": "تخطي",
    "Yes": "نعم",
    "No": "لا",
    "OK": "حسنًا",

    // البحث
    "Search": "بحث",
    "Search Results": "نتائج البحث",
    "Quick Switcher": "التبديل السريع",

    // إشعارات / Inbox
    "Clear All": "مسح الكل",
    "Dismiss": "إخفاء",
    "Mentions": "الإشارات",
    "Unread": "غير مقروءة",
    "All": "الكل",

    // قنوات وتصنيفات
    "Text Channels": "قنوات نصية",
    "Voice Channels": "قنوات صوتية",
    "Stage Channels": "قنوات مسرح",
    "Announcements": "الإعلانات",

    // أشياء مختلفة
    "Help": "مساعدة",
    "Support": "دعم",
    "Report a problem": "الإبلاغ عن مشكلة",
    "Open Logs": "فتح السجلات",
    "Reload": "إعادة تحميل",
    "Developer Tools": "أدوات المطور",
    "Status": "الحالة",
    "Idle": "خامل",
    "Do Not Disturb": "عدم الإزعاج",
    "Invisible": "غير مرئي"
};

function translateTextNode(node: Text) {
    const original = node.textContent;
    if (!original) return;

    const trimmed = original.trim();
    if (!trimmed) return;

    const replacement = MAP[trimmed];
    if (!replacement) return;

    node.textContent = replacement;
}

function walkAndTranslate(root: HTMLElement) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let current: Node | null;
    while ((current = walker.nextNode())) {
        translateTextNode(current as Text);
    }
}

let observer: MutationObserver | null = null;

function startObserver() {
    if (observer || typeof document === "undefined") return;

    observer = new MutationObserver(mutations => {
        for (const m of mutations) {
            m.addedNodes.forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    walkAndTranslate(node as HTMLElement);
                }
            });
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });
}

function stopObserver() {
    observer?.disconnect();
    observer = null;
}

export default definePlugin({
    name: "FullishrArabicUi",
    description: "تعريب موسّع ومتكامل لواجهة ديسكورد وإكويكورد باستخدام قاموس داخلي.",
    authors: [Devs.rz30],

    start() {
        try {
            if (typeof document === "undefined") return;
            walkAndTranslate(document.body as HTMLElement);
            startObserver();
            console.log("[FullishArabicUi] Fully deployed with final additions.");
        } catch (e) {
            console.error("[FullishArabicUi] Error starting layout translator", e);
        }
    },

    stop() {
        stopObserver();
        console.log("[FullishArabicUi] Stopped");
    }
});
