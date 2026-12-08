/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import "./style.css";
import { HeaderBarButton } from "@api/HeaderBar";
import { showNotification } from "@api/Notifications";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin, { PluginNative } from "@utils/types";
import { closeModal, Modal, openModal, React, useEffect, useState, UserStore } from "@webpack/common";
import type { Profile, RandomOptions, Snapshot } from "./shared";
import { ACCOUNT_AUTOMATION_PAUSED, AUTOMATION_PAUSE_REASON, randomDefaults } from "./shared";
import { AFKManager } from "./runtime";
import { createVoice } from "./voice";

const native = VencordNative.pluginHelpers.Mc5mrAFK as PluginNative<typeof import("./native")>;
export const manager = new AFKManager(native, { socket: url => new WebSocket(url), voice: createVoice, notify: notice => {
    const account = manager.data.accounts.find(a => a.id === notice.accountId);
    const title = notice.kind === "recovered" ? "عاد حساب AFK" : notice.kind === "reconnecting" ? "انقطع اتصال حساب AFK" : notice.kind === "moved" ? "نُقل حساب AFK" : "توقف حساب AFK";
    void showNotification({ title: `${title} · ${notice.accountName}`, body: `${notice.roomName}: ${notice.message}${notice.code ? ` (${notice.code})` : ""}`, color: "#3ba55c", noPersist: true,
        icon: account?.avatar ? `https://cdn.discordapp.com/avatars/${account.id}/${account.avatar}.png?size=128` : undefined, onClick: open }).catch(() => {});
} });
const MODAL = "mc5mr-afk-panel";
let owner: string | undefined;
const Icon = (props: React.SVGProps<SVGSVGElement>) => <svg viewBox="0 0 24 24" width={24} height={24} fill="none" {...props}><path d="M20 14a8.6 8.6 0 0 1-10-10A8.7 8.7 0 1 0 20 14Z" stroke="currentColor" strokeWidth="1.8"/><path d="m16 3 .7 2.3L19 6l-2.3.7L16 9l-.7-2.3L13 6l2.3-.7L16 3Z" fill="currentColor"/></svg>;
function Avatar({ account, small = false }: { account?: Snapshot["accounts"][number]; small?: boolean; }) {
    const url = account?.avatar ? `https://cdn.discordapp.com/avatars/${account.id}/${account.avatar}.png?size=128` : undefined;
    return <span className={"mc5afk-avatar" + (small ? " small" : "")}>{url ? <img src={url} alt="" draggable={false} /> : (account?.displayName?.slice(0, 1) || "5")}</span>;
}
function Panel(props: any) {
    const [, rerender] = useState(0), [selected, select] = useState(""), [tab, setTab] = useState("session"), [adding, setAdding] = useState(false);
    const [token, setToken] = useState(""), [accountId, setAccount] = useState(""), [channelId, setChannel] = useState("");
    const [busy, setBusy] = useState(false), [error, setError] = useState(""), [random, setRandom] = useState<RandomOptions>(randomDefaults());
    useEffect(() => { const listener = () => rerender(n => n + 1); manager.listeners.add(listener); return () => { manager.listeners.delete(listener); }; }, []);
    const data = manager.data, profile = data.profiles.find(p => p.id === selected) ?? data.profiles[0];
    const account = data.accounts.find(a => a.id === profile?.accountId), run = profile ? manager.runs.get(profile.id) : undefined;
    const flags = run?.flags ?? profile?.flags;
    const hold = data.holds?.find(h => h.accountId === account?.id);
    useEffect(() => { if (!hold?.until || Date.now() >= hold.until) return; const timer = setTimeout(() => rerender(n => n + 1), hold.until - Date.now() + 100); return () => clearTimeout(timer); }, [hold?.until]);
    useEffect(() => { setRandom(profile?.random ?? randomDefaults()); }, [profile?.id]);
    async function act(action: () => Promise<unknown> | void) { if (busy) return; setBusy(true); setError(""); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "تعذر تنفيذ العملية."); } finally { setBusy(false); } }
    const choose = (value: Profile) => { select(value.id); setAdding(false); setTab("session"); setError(""); };
    async function add(event: React.FormEvent) {
        event.preventDefault();
        const secret = token.trim(); setToken("");
        await act(async () => {
            await manager.add({ channelId: channelId.trim(), ...(accountId ? { accountId } : { token: secret }) });
            select(manager.data.profiles.at(-1)?.id ?? ""); setAdding(false); setChannel(""); setAccount("");
        });
    }
    if (ACCOUNT_AUTOMATION_PAUSED) return <Modal {...props} size="xl" title="Mc5mr AFK" className="mc5afk-modal"><div className="mc5afk" dir="rtl" style={{ padding: 24 }}><h2>التافيك متوقف مؤقتًا</h2><p role="alert">{AUTOMATION_PAUSE_REASON}</p><p>أوقفنا إضافة التوكنات وفتح اتصالات الحسابات. السبب الدقيق لطلب كلمة المرور لم يُحسم بعد.</p>{error && <p role="alert">{error}</p>}{data.profiles.map(p => <div key={p.id}><span>{p.target.name} </span><button type="button" disabled={busy} onClick={() => void act(() => manager.remove(p.id))}>حذف الجلسة المحفوظة</button></div>)}</div></Modal>;
    return <Modal {...props} size="xl" title="Mc5mr AFK" className="mc5afk-modal">
        <div className="mc5afk" dir="rtl">
            <p className="mc5afk-error" role="note">تشغيل يدوي، جلسة واحدة لكل حساب. سبب طلب إعادة تعيين كلمة المرور سابقًا لم يُحسم؛ قد يطلب Discord التحقق مجددًا. توقف عند أخطاء الحساب ولا تعِد المحاولة بتوكن جديد تلقائيًا.</p>
            <header className="mc5afk-top"><div className="mc5afk-brand"><span><Icon /></span><div><strong>5mr <b>AFK</b></strong><small>حساباتك · جلساتك · تحكّمك</small></div></div><div className="mc5afk-top-actions"><span className="mc5afk-count">{manager.runs.size} جلسة</span><button type="button" className="danger quiet" onClick={() => { manager.stopAll(); setError(""); }}>إيقاف الكل</button></div></header>
            <div className="mc5afk-body">
                <aside className="mc5afk-sidebar"><div className="mc5afk-side-title"><span>الحسابات والجلسات</span><button type="button" className="mc5afk-plus" aria-label="إضافة حساب أو روم" onClick={() => { setAccount(""); setToken(""); setChannel(""); setAdding(true); setError(""); }}>+</button></div>
                    {data.accounts.map(a => <section key={a.id} className="mc5afk-account"><div className="mc5afk-account-title"><Avatar account={a} small /><strong>{a.displayName}</strong><button type="button" className="mc5afk-plus" aria-label={"إضافة روم لحساب " + a.displayName} onClick={() => { setAccount(a.id); setToken(""); setChannel(""); setAdding(true); setError(""); }}>+</button></div>
                        {data.profiles.filter(p => p.accountId === a.id).map(p => <button type="button" key={p.id} className={"mc5afk-session" + (profile?.id === p.id && !adding ? " active" : "")} onClick={() => choose(p)}><i className={manager.runs.get(p.id)?.status === "متصل" ? "online" : ""} /><span>{p.target.name}<small>{p.target.guildId ? "روم سيرفر" : "مكالمة خاصة"}</small></span></button>)}
                    </section>)}
                    {!data.accounts.length && <p className="mc5afk-muted">ابدأ بزر + وأضف حسابك والروم المطلوب.</p>}
                </aside>
                <main className="mc5afk-main">
                    {(error || (!adding && profile && manager.errors.get(profile.id))) && <div className="mc5afk-error" role="alert">{error || (profile && manager.errors.get(profile.id))}</div>}
                    {adding || !profile ? <form className="mc5afk-add" onSubmit={add}>
                        <span className="mc5afk-eyebrow">جلسة جديدة</span><h2>أضف حسابك، واختر مكانه.</h2><p className="mc5afk-muted">الحفظ مشفر على جهازك. التشغيل يدوي من هذه اللوحة.</p>
                        <label>حساب محفوظ<select value={accountId} onChange={e => { setAccount(e.target.value); setToken(""); }}><option value="">حساب جديد بالتوكن</option>{data.accounts.map(a => <option key={a.id} value={a.id}>{a.displayName}</option>)}</select></label>
                        {!accountId && <label>توكن حسابك<input type="password" value={token} onChange={e => setToken(e.target.value)} autoComplete="off" spellCheck={false} dir="ltr" placeholder="توكن حساب تملكه فقط" required /></label>}
                        <label>ID الروم أو المحادثة الخاصة<input value={channelId} onChange={e => setChannel(e.target.value)} inputMode="numeric" spellCheck={false} autoComplete="off" dir="ltr" placeholder="123456789012345678" required /></label>
                        <div className="mc5afk-notice">ما فيه ضمان ضد ليمت أو إجراء على الحساب. الإضافة تتوقف عند رفض الدخول، وتتقيد بمدة الانتظار التي يحددها Discord.</div>
                        <div className="mc5afk-row"><button type="submit" className="primary" disabled={busy || (!accountId && !token.trim())}>{busy ? "جاري التحقق والحفظ…" : "حفظ الجلسة"}</button>{profile && <button type="button" className="quiet" onClick={() => setAdding(false)}>رجوع</button>}</div>
                    </form> : <>
                        <div className="mc5afk-profile"><Avatar account={account} /><div><h2>{account?.displayName}</h2><span>{run?.target.name ?? profile.target.name}</span><small>{run?.target.channelId ?? profile.target.channelId}</small></div><span className={"mc5afk-status" + (run?.status === "متصل" ? " connected" : "")}>{run?.status ?? "متوقف"}</span></div>
                        <label className="mc5afk-check mc5afk-notice"><input type="checkbox" checked={manager.quiet} onChange={e => manager.setQuiet(e.target.checked)} />الوضع الهادئ يوقف العشوائي والفيك. يسمح جلسة واحدة للحساب. تفعيل الهدوء يوقف الجلسات الحالية.</label>
                        {hold && <section className="mc5afk-error" role="alert"><strong>{hold.kind === "auth" ? "الحساب يحتاج مراجعة تسجيل الدخول" : "الحساب متوقف بعد ليمت"}</strong><p>{hold.kind === "auth" ? "افتح الحساب في Discord وعالج أي طلب تحقق أو تغيير كلمة مرور. بعدها حدّث التوكن يدويًا." : "لن نعيد المحاولة تلقائيًا. يمكنك مراجعة التشغيل بعد انتهاء المهلة؛ هذا ليس ضمانًا لزوال حد Discord."}</p><button type="button" disabled={busy || (hold.kind === "rate" && Date.now() < (hold.until ?? Infinity))} onClick={() => { if (hold.kind === "rate") void act(() => manager.review(hold.accountId)); else { setAccount(""); setToken(""); setChannel(profile.target.channelId); setAdding(true); } }}>{hold.kind === "auth" ? "تحديث التوكن بعد المراجعة" : "راجعت الحساب؛ إعادة تمكين التشغيل اليدوي"}</button>{hold.until && <small>مهلة محلية حتى {new Date(hold.until).toLocaleTimeString("ar-SA")}</small>}</section>}
                        <p className="mc5afk-notice">الروم المحدد محفوظ. الرجوع بعد الفصل أو النقل يدوي فقط؛ راجع سبب التوقف في السجل قبل الضغط على تشغيل AFK.</p><nav className="mc5afk-tabs">{[["session", "التحكم"], ["random", "النشاط العشوائي"], ["logs", "السجل"]].map(([id, label]) => <button type="button" key={id} className={tab === id ? "selected" : ""} onClick={() => setTab(id)}>{label}</button>)}</nav>
                        {tab === "session" && <>
                            <div className="mc5afk-controls">{([["mute", "ميوت", "حالة المايك"], ["deaf", "دفن", "حالة السماعة"], ["camera", "فيك كاميرا", "إظهار حالة كاميرا بدون تصوير"], ["stream", "فيك شير", "إظهار شير متوقف بدون التقاط شاشة"]] as const).map(([key, title, subtitle]) => <button type="button" key={key} className={"mc5afk-control" + (flags?.[key] ? " on" : "")} disabled={busy} aria-pressed={flags?.[key]} onClick={() => void act(() => manager.flags(profile.id, { [key]: !flags?.[key] }))}><span className="mc5afk-toggle"><i /></span><strong>{title}</strong><small>{subtitle}</small></button>)}</div>
                            <div className="mc5afk-notice">جلسات AFK صامتة ولا تلتقط مايكك أو كاميرتك أو شاشتك. الأزرار تغيّر حالة الحساب الظاهرة. فيك شير ليس بث فيديو حقيقيًا.</div>
                            {!profile.target.guildId && <div className="mc5afk-notice">الخاص يستخدم ID المحادثة، وليس ID الشخص. يلزم توفر الوصول للمكالمة؛ لا نرسل رنات أو رسائل تلقائية.</div>}
                            <div className="mc5afk-row"><button type="button" className={run ? "danger" : "primary"} disabled={busy} onClick={() => void act(() => run ? manager.disconnect(profile.id) : manager.connect(profile.id))}>{run ? "إيقاف الجلسة" : "تشغيل AFK"}</button><button type="button" className="quiet danger" disabled={busy} onClick={() => void act(() => manager.remove(profile.id))}>حذف الجلسة</button></div>
                            <p className="mc5afk-muted">جلسة واحدة للحساب في كل مرة، وجلسة واحدة داخل كل سيرفر. قبول الجلسات يعتمد على Discord. بعد الفصل أو النقل يكون الرجوع يدويًا. عالج أي طلب تحقق أو تغيير كلمة المرور في Discord أولًا.</p>
                        </>}
                        {tab === "random" && <div className="mc5afk-random"><h3>خلّه يتحرك على اختياراتك.</h3><label className="mc5afk-check"><input type="checkbox" checked={random.enabled} onChange={e => setRandom({ ...random, enabled: e.target.checked })} />تفعيل النشاط العشوائي</label>
                            <div className="mc5afk-two"><label>أقل فاصل بالثواني<input type="number" min={60} max={86400} value={random.minSeconds} onChange={e => setRandom({ ...random, minSeconds: Number(e.target.value) })} /></label><label>أعلى فاصل بالثواني<input type="number" min={60} max={86400} value={random.maxSeconds} onChange={e => setRandom({ ...random, maxSeconds: Number(e.target.value) })} /></label></div>
                            <div className="mc5afk-random-actions">{[["game", "حالة يلعب لعبة"], ["stream", "فيك شير لثماني ثوانٍ"], ["camera", "تبديل فيك كاميرا"], ["mute", "تبديل الميوت"], ["deaf", "تبديل الدفن"], ["room", "الانتقال لروم محدد"]].map(([id, label]) => <label className="mc5afk-check" key={id}><input type="checkbox" checked={random.actions.includes(id)} onChange={e => setRandom({ ...random, actions: e.target.checked ? [...random.actions, id] : random.actions.filter(x => x !== id) })} />{label}</label>)}</div>
                            <label>أسماء الألعاب — اسم في كل سطر<textarea value={random.games.join("\n")} onChange={e => setRandom({ ...random, games: e.target.value.split("\n") })} rows={3} /></label>
                            {random.actions.includes("room") && <fieldset><legend>الرومات المسموح الانتقال إليها</legend>{data.profiles.filter(p => p.accountId === profile.accountId).map(p => <label className="mc5afk-check" key={p.id}><input type="checkbox" checked={random.rooms.includes(p.id)} onChange={e => setRandom({ ...random, rooms: e.target.checked ? [...random.rooms, p.id] : random.rooms.filter(x => x !== p.id) })} />{p.target.name} · {p.target.guildId ? "سيرفر" : "خاص"}</label>)}</fieldset>}
                            <p className="mc5afk-muted">الألعاب هنا حالة «يلعب» فقط. لا نشغّل برامج على جهازك، ولا نستخدم النشاط العشوائي كوسيلة لتجاوز قيود Discord.</p><button type="button" className="primary" disabled={busy} onClick={() => void act(() => manager.random(profile.id, random))}>حفظ إعدادات النشاط</button>
                        </div>}
                        {tab === "logs" && <div className="mc5afk-logs">{manager.logs.length ? manager.logs.map((log, i) => <div key={i}><time>{new Date(log.at).toLocaleTimeString("ar-SA")}</time><span>{log.text}</span></div>) : <p className="mc5afk-muted">ما فيه أحداث مسجلة بعد. السجل لا يعرض التوكنات أو مفاتيح الصوت.</p>}</div>}
                    </>}
                </main>
            </div>
            <footer className="mc5afk-footer"><span><i />محلي ومشفّر</span><span>الخروج من Discord بالكامل يوقف الجلسات</span></footer>
        </div>
    </Modal>;
}
function open() { openModal(props => <ErrorBoundary><Panel {...props} /></ErrorBoundary>, { modalKey: MODAL }); }
export default definePlugin({
    name: "Mc5mrAFK", description: "Manually start one AFK session per account with bounded Resume and explicit auth/rate stops; account acceptance is not guaranteed.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }], tags: ["Voice", "Utility", "Organisation"], dependencies: ["HeaderBarAPI"],
    headerBarButton: { icon: Icon, render: () => <HeaderBarButton icon={Icon} tooltip="5mr AFK" onClick={open} aria-label="فتح لوحة AFK" />, priority: 1190 },
    settingsAboutComponent: () => <div dir="rtl"><p>افتح زر القمر أعلى اليمين لإضافة حساباتك وجلساتك. التوكنات محفوظة مشفّرة على جهازك.</p><button type="button" onClick={open}>فتح لوحة AFK</button></div>,
    async start() { owner = UserStore.getCurrentUser()?.id; try { await manager.start(); } catch { manager.log("تعذر فتح التخزين المشفر. راجع تشفير النظام ثم أعد تفعيل الإضافة."); } },
    stop() { closeModal(MODAL); manager.stop(); owner = undefined; },
    flux: { LOGOUT() { closeModal(MODAL); manager.stopAll(); }, CONNECTION_OPEN() { const next = UserStore.getCurrentUser()?.id; if (next !== owner) { closeModal(MODAL); manager.stopAll(); owner = next; } } }
});

