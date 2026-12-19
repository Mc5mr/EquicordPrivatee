/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import "./style.css";
import { badge } from "../local-platform.mjs";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin from "@utils/types";
import { ChannelActions, ChannelStore, Menu, NavigationRouter, React, UserStore } from "@webpack/common";
import { filterRooms } from "./model";
import type { Room } from "./model";
import * as hub from "./store";
import { createHomePage } from "./navigation";

const page = createHomePage(() => <SafePanel />, () => hub.setPanelOpen(false));
let active = false, selected = "", joining = false;
let account = "";
function accountChanged() { const next = UserStore.getCurrentUser()?.id ?? ""; if (next !== account) { account = next; selected = ""; page.close(); } }
const Icon = (props: React.SVGProps<SVGSVGElement>) => <svg viewBox="0 0 24 24" fill="none" width="22" height="22" {...props}><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 13H2v7h5v-7H4Zm16 0h2v7h-5v-7h3ZM9 21h6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
function roomLink(room: Room) { return `https://discord.com/channels/${room.guildId}/${room.id}`; }
async function copy(text: string) { try { await navigator.clipboard.writeText(text); hub.report("تم النسخ."); } catch { hub.report("تعذّر النسخ إلى الحافظة."); } }
function chat(room: Room) { if (hub.visible(ChannelStore.getChannel(room.id))) NavigationRouter.transitionTo(`/channels/${room.guildId}/${room.id}`); }
async function join(room: Room) {
    if (joining || !active) return;
    // Re-read permission, occupancy and current channel at the actual click.
    const fresh = hub.readRooms([room.id]).find(r => r.id === room.id);
    if (!fresh?.joinable) return hub.report("الروم ممتلئ أو صلاحية الدخول غير متاحة الآن.");
    if (fresh.current) return chat(fresh);
    if (hub.preferences.confirmJoin && !window.confirm(`الدخول إلى ${fresh.name}؟`)) return;
    joining = true;
    try { await ChannelActions.selectVoiceChannel(fresh.id); hub.report("أُرسل طلب الدخول إلى ديسكورد."); }
    catch { hub.report("ديسكورد لم يقبل طلب الدخول للروم."); }
    finally { joining = false; }
}
function watchRoom(room: Room) { const ids = room.members.filter(m => m.friend).map(m => m.id); hub.watch(ids); hub.report(ids.length ? "فُعّلت تنبيهات أصدقائك الموجودين في الروم." : "لا يوجد أصدقاء في هذا الروم لتنبيههم."); }
function SignalBadge({ id, text = false }: { id: string; text?: boolean; }) {
    const value = React.useSyncExternalStore(hub.subscribe, () => hub.evidence(id)); if (!value) return null;
    const label = value.kind === "deaf" ? "نشاط كلام مع دفن" : "نشاط كلام مع ميوت";
    return <span className="mv-flag" role="img" aria-label={label} title={label + " · إشارة تعارض، لا يثبت الاستماع أو الفيك يقينًا. تنتهي بمغادرة الروم أو تغير الحالة."}><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M5 2h2v2h12l-3 5 3 5H7v8H5z" /></svg>{text && <span>{label}</span>}</span>;
}
function RoomCard({ room }: { room: Room; }) {
    const [expanded, setExpanded] = React.useState(false), [editing, setEditing] = React.useState(false);
    const [note, setNote] = React.useState(hub.preferences.notes[room.id] ?? "");
    const favorite = hub.preferences.favorites.includes(room.id), hidden = hub.preferences.hideNames;
    const friends = room.members.filter(m => m.friend), members = expanded ? room.members : room.members.slice(0, 12);
    return <article className={"mv-room" + (room.current ? " current" : "") + (selected === room.id ? " selected" : "")} data-room={room.id}>
        <header><span className="mv-guild-icon" aria-hidden="true">{room.guild.slice(0, 1)}</span><div className="mv-room-title"><small>{room.guild}</small><h3>♬ {room.name}</h3></div><button type="button" className="primary" disabled={!room.joinable && !room.current} onClick={() => void join(room)}>{room.current ? "Joined" : room.full || !room.joinable ? "Locked" : "Join"}</button></header>
        <div className="mv-room-info"><span>Here because of:</span>{friends.length ? <span className="mv-reason">{hidden ? "Friend" : friends[0].name}{friends.length > 1 ? " +" + (friends.length - 1) : ""}</span> : <span>{room.members.length ? "In voice" : "Quiet room"}</span>}<span className="mv-occupancy">{room.members.length}{room.limit ? "/" + room.limit : ""}</span></div>
        <ul>{members.map((m, index) => <li key={m.id}><span className="mv-person">{!hidden && m.avatar ? <img src={m.avatar} alt="" loading="lazy" /> : <span className="mv-anon" aria-hidden="true">•</span>}<span>{hidden ? "مستخدم " + (index + 1) : m.name}</span>{m.friend && <b>FRIEND</b>}{m.offlineInVoice && <b className="mv-offline" title="الحالة المعروضة أوفلاين مع وجود في الصوت، لا يثبت Invisible يقينًا.">OFFLINE · VOICE</b>}<SignalBadge id={m.id} />{m.live && <b className="live">LIVE</b>}<small>{m.deafened ? "♬̸" : m.muted ? "◉̸" : ""}{m.camera ? " · CAM" : ""}</small></span>{m.friend && <button type="button" className="mv-watch" aria-label={hub.preferences.watched.includes(m.id) ? "إيقاف تنبيه الصديق" : "تنبيه حركة الصديق"} aria-pressed={hub.preferences.watched.includes(m.id)} onClick={() => hub.preferences.watched.includes(m.id) ? hub.update({ watched: hub.preferences.watched.filter(id => id !== m.id) }) : hub.watch([m.id])}>{hub.preferences.watched.includes(m.id) ? "●" : "+"}</button>}</li>)}</ul>
        {room.members.length > 12 && <button type="button" className="mv-expand" onClick={() => setExpanded(!expanded)}>{expanded ? "أقل" : "المزيد (" + room.members.length + ")"}</button>}
        <footer><button type="button" aria-label={favorite ? "إزالة من قائمتي" : "إضافة لقائمتي"} aria-pressed={favorite} onClick={() => hub.favorite(room.id)}>{favorite ? "★" : "☆"}</button><button type="button" onClick={() => chat(room)}>Open chat</button><button type="button" onClick={() => void copy(roomLink(room))}>Copy link</button><button type="button" onClick={() => { setNote(hub.preferences.notes[room.id] ?? ""); setEditing(!editing); }}>Note</button></footer>
        {editing ? <form onSubmit={e => { e.preventDefault(); hub.update({ notes: { ...hub.preferences.notes, [room.id]: note.slice(0, 200) } }); setEditing(false); }}><input aria-label="ملاحظة الروم" maxLength={200} value={note} onChange={e => setNote(e.target.value)} /><button type="submit">حفظ</button></form> : hub.preferences.notes[room.id] && <p className="mv-note">{hub.preferences.notes[room.id]}</p>}
    </article>;
}
function Panel() {
    React.useSyncExternalStore(hub.subscribe, hub.snapshot);
    React.useEffect(() => { hub.setPanelOpen(true); return () => hub.setPanelOpen(false); }, []);
    const [filters, setFilters] = React.useState(false);
    const [tab, setTab] = React.useState(selected ? "all" : "friends"), [query, setQuery] = React.useState(selected ? hub.rooms.find(r => r.id === selected)?.name ?? "" : ""), [guild, setGuild] = React.useState(""), [sort, setSort] = React.useState("friends"), [joinable, setJoinable] = React.useState(false), [live, setLive] = React.useState(false), [limit, setLimit] = React.useState(48);
    const search = React.useDeferredValue(query), prefs = hub.preferences;
    React.useEffect(() => { hub.setIncludeEmpty(tab === "all" || tab === "quiet"); }, [tab]);
    React.useEffect(() => { setLimit(48); }, [tab, search, guild, sort, joinable, live]);
    const filtered = React.useMemo(() => filterRooms(hub.rooms, prefs, { tab, query: search, guild, sort, joinable, live }), [hub.rooms, prefs, tab, search, guild, sort, joinable, live]);
    const friendsCount = React.useMemo(() => {
        const ids = new Set<string>();
        for (const room of hub.rooms) for (const m of room.members) if (m.friend) ids.add(m.id);
        return ids.size;
    }, [hub.rooms]);
    const guilds = React.useMemo(() => [...new Map(hub.rooms.map(r => [r.guildId, r.guild])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [hub.rooms]);
    return <div className={"mv-hub" + (prefs.compact ? " compact" : "")}>
        <header className="mv-top"><div className="mv-brand"><Icon /><strong>Friends in Voice</strong></div><nav aria-label="Voice Hub tabs">{[["friends", "In voice", friendsCount], ["favorites", "My list", prefs.favorites.length], ["alerts", "Alerts", prefs.watched.length], ["quiet", "Quiet rooms", ""], ["signals", "Status signals", ""], ["history", "Log", hub.history.length], ["privacy", "Privacy", ""], ["all", "All rooms", ""]].map(([id, title, count]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(String(id))}>{title}{count !== "" && <span>{count}</span>}</button>)}</nav><span className="mv-total">{friendsCount} friends in voice</span><button type="button" className="mv-search-toggle" aria-label="بحث وفلاتر" aria-pressed={filters} onClick={() => setFilters(!filters)}>⌕</button><button type="button" className="mv-close" aria-label="إغلاق Friends in Voice" onClick={() => page.close()}>×</button></header>
        {hub.error && <p className="mv-status" role="status">{hub.error}</p>}
        {["friends", "all", "signals", "favorites", "quiet"].includes(tab) && <><div className={"mv-filters" + (filters ? " visible" : "")}><input aria-label="بحث الرومات والأصدقاء" placeholder="ابحث عن روم، سيرفر، صديق أو ملاحظة…" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="فلتر السيرفر" value={guild} onChange={e => setGuild(e.target.value)}><option value="">كل السيرفرات</option>{guilds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select><select aria-label="ترتيب الرومات" value={sort} onChange={e => setSort(e.target.value)}><option value="friends">الأكثر أصدقاء</option><option value="people">الأكثر مشاركين</option><option value="name">الاسم</option></select><label><input type="checkbox" checked={joinable} onChange={e => setJoinable(e.target.checked)} />متاح للدخول</label><label><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} />فيه بث</label></div>{tab === "signals" && <p className="mv-status">هذه مؤشرات للحالة المعروضة والنشاط الواصل لعميلك. الأوفلاين لا يكشف Invisible بشكل مؤكد؛ نشاط الكلام مع الدفن/الميوت لا يثبت الاستماع. إشارة الكلام تعمل في رومك فقط وبعد مهلة قصيرة، ولا نسجل الصوت.</p>}<p className="mv-muted">{filtered.length} روم{tab === "quiet" ? " · الأعداد حسب آخر بيانات ديسكورد المحمّلة" : ""}</p><div className="mv-grid">{filtered.slice(0, limit).map(room => <RoomCard key={room.id} room={room} />)}</div>{filtered.length > limit && <button type="button" className="mv-more" onClick={() => setLimit(limit + 48)}>عرض المزيد</button>}{!filtered.length && <div className="mv-empty">ما فيه رومات تطابق اختيارك الآن.</div>}</>}
        {tab === "alerts" && <section className="mv-section"><h2>تنبيهات تختارها أنت</h2><p>اضغط الدائرة بجانب الصديق في كرت الروم لتفعيل تنبيه دخوله أو خروجه أو انتقاله. التنبيه محلي، مع مهلة لتقليل التكرار.</p>{prefs.watched.map((id, index) => <div className="mv-list-row" key={id}><span>{prefs.hideNames ? `صديق ${index + 1}` : UserStore.getUser(id)?.globalName || UserStore.getUser(id)?.username || "صديق محفوظ"}</span><button type="button" onClick={() => hub.update({ watched: prefs.watched.filter(x => x !== id) })}>إزالة التنبيه</button></div>)}{!prefs.watched.length && <p className="mv-muted">لم تختَر أصدقاء للتنبيه بعد.</p>}</section>}
        {tab === "history" && <section className="mv-section"><header><h2>سجل هذه الجلسة</h2><button type="button" onClick={hub.clearHistory}>مسح السجل</button></header><p>آخر 150 تغييرًا مرئيًا أثناء فتح اللوحة أو متابعة التنبيهات المختارة. يُمسح عند إغلاق ديسكورد أو تبديل الحساب.</p>{hub.history.map(entry => <div className="mv-list-row" key={entry.id}><time>{new Date(entry.at).toLocaleTimeString("ar-SA")}</time><span>{prefs.hideNames ? "صديق" : UserStore.getUser(entry.userId)?.globalName || UserStore.getUser(entry.userId)?.username || "صديق"} · {entry.to ? entry.from ? "انتقل إلى" : "دخل" : "خرج من"} {hub.rooms.find(r => r.id === (entry.to ?? entry.from))?.name ?? "روم"}</span></div>)}</section>}
        {tab === "privacy" && <section className="mv-section"><h2>الخصوصية والعرض</h2><label><input type="checkbox" checked={prefs.hideNames} onChange={e => hub.update({ hideNames: e.target.checked })} />إخفاء أسماء الأشخاص وصورهم في اللوحة والتنبيهات</label><label><input type="checkbox" checked={prefs.compact} onChange={e => hub.update({ compact: e.target.checked })} />عرض مضغوط للكروت</label><label><input type="checkbox" checked={prefs.confirmJoin} onChange={e => hub.update({ confirmJoin: e.target.checked })} />تأكيد قبل الدخول إلى روم</label><p>المفضلة والملاحظات وخياراتك محفوظة محليًا لكل حساب. اللوحة تقرأ بيانات ديسكورد المحمّلة ولا تحتاج توكنًا.</p></section>}
    </div>;
}
function open(channelId?: string) { if (!active) return; selected = channelId ?? ""; page.open(); }
const SafePanel = ErrorBoundary.wrap(Panel, { noop: true });
function channelMenu(children: any[], props: any) {
    const channel = props.channel; if (!active || !hub.visible(channel)) return;
    const room = hub.readRooms([channel.id]).find(r => r.id === channel.id); if (!room) return;
    children.push(<Menu.MenuGroup key="mc5mr-voice-tools"><Menu.MenuItem id="mc5mr-voice-tools" label="Mc5mr · أدوات الروم"><Menu.MenuItem id="mv-open" label="فتح لوحة الصوت" action={() => open(room.id)} /><Menu.MenuItem id="mv-join" label={room.current ? "أنت داخل الروم" : "دخول الروم"} disabled={!room.joinable || room.current} action={() => void join(room)} /><Menu.MenuItem id="mv-chat" label="فتح شات الروم" action={() => chat(room)} /><Menu.MenuItem id="mv-favorite" label={hub.preferences.favorites.includes(room.id) ? "إزالة من المفضلة" : "إضافة للمفضلة"} action={() => hub.favorite(room.id)} /><Menu.MenuItem id="mv-watch" label="تنبيه أصدقائي الموجودين هنا" action={() => watchRoom(room)} /><Menu.MenuItem id="mv-copy-link" label="نسخ رابط الروم" action={() => void copy(roomLink(room))} /><Menu.MenuItem id="mv-copy-id" label="نسخ ID الروم" action={() => void copy(room.id)} /><Menu.MenuItem id="mv-copy-members" label="نسخ قائمة الموجودين" action={() => void copy(room.members.map((m, i) => hub.preferences.hideNames ? `مستخدم ${i + 1}` : m.name).join("\n"))} /></Menu.MenuItem></Menu.MenuGroup>);
}
function SelfPlatform() {
    const name = React.useSyncExternalStore(badge.subscribe, badge.snapshot);
    return name === "Off" || (window as any).Vencord?.Plugins?.plugins?.PlatformSpooferLocal?.started ? null : <span title="شارة محلية" dir="ltr" style={{fontSize:11, color:"var(--text-muted)", marginInline:4}}>{name}</span>;
}
export default definePlugin({ name: "Mc5mrVoiceHub", description: "Friends in Voice home page, room tools and shared-voice speaking evidence.", authors: [{ name: "Mc5mr", id: 523157034141745153n }], enabledByDefault: true, dependencies: ["MemberListDecoratorsAPI", "NicknameIconsAPI"],
    renderMemberListDecorator: props => <React.Fragment>{props.user.id && props.user.id === UserStore.getCurrentUser()?.id && <SelfPlatform />}<SignalBadge id={props.user.id} /></React.Fragment>,
    renderNicknameIcon: props => <SignalBadge id={props.userId} />,
    settingsAboutComponent: () => <div dir="rtl"><p>افتح الرئيسية، ثم Friends in Voice بجانب Quests. الصفحة تعرض الرومات والأصدقاء وإشارات تعارض الكلام مع الميوت/الدفن.</p></div>,
    contextMenus: { "channel-context": channelMenu },
    async start() { if(active)return; active = true; account = UserStore.getCurrentUser()?.id ?? ""; UserStore.addChangeListener(accountChanged); await hub.start(); if (active) page.start(); },
    stop() { active = false; joining = false; UserStore.removeChangeListener(accountChanged); page.stop(); hub.stop(); }
});
