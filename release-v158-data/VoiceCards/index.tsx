/*
 * Equicord, a Discord client mod
 * Copyright (c) 2026 Mc5mr and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { FluxDispatcher, React, ReactDOM } from "@webpack/common";

import { CARDS, FREQUENCIES, isVirtualOutput, ROOMS } from "./presets";
import { disableVoiceCards, enableVoiceCards, getVoiceCardState, refreshVoiceDevices, startVoiceCards, stopVoiceCards, updateVoiceConfig, VoiceCardStore, voiceConnectionChanged } from "./runtime";
import "./style.css";

const Icon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="4" /><path d="M7 9h10M7 13h10M7 17h10M10 7v4M15 11v4M9 15v4" /></svg>;
// This is a plugin-owned store, not a Discord Flux store.
const subscribeVoiceCards = (callback: () => void) => {
    VoiceCardStore.addChangeListener(callback);
    return () => { VoiceCardStore.removeChangeListener(callback); };
};
const voiceCardRevision = () => getVoiceCardState().revision;
function useVoiceCards() {
    React.useSyncExternalStore(subscribeVoiceCards, voiceCardRevision, voiceCardRevision);
    return getVoiceCardState();
}
function Panel({ onClose }: { onClose?: () => void; }) {
    const state = useVoiceCards(), { config } = state;
    const active = state.status === "active" || state.status === "paused";
    const busy = state.status === "starting";
    const closeRef = React.useRef<HTMLButtonElement | null>(null);
    React.useEffect(() => {
        if (!onClose) return;
        const previous = document.activeElement as HTMLElement | null;
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } };
        closeRef.current?.focus(); document.addEventListener("keydown", escape);
        return () => { document.removeEventListener("keydown", escape); previous?.focus?.(); };
    }, [onClose]);
    return <section className="mc5mr-voice-panel" dir="rtl" role={onClose ? "dialog" : undefined} aria-modal={onClose ? true : undefined} aria-label="كروت الصوت">
        <header className="mc5mr-voice-heading">
            <div><span className="mc5mr-voice-eyebrow">MC5MR · VOICE CARDS</span><h2>وزنية صوتك، من داخل الدسكورد</h2><p>صدى الكرت الفضي، غرف صوت ومعادل بسبع ترددات.</p></div>
            {onClose && <button ref={closeRef} type="button" onClick={onClose} aria-label="إغلاق كروت الصوت">×</button>}
        </header>
        <div className="mc5mr-voice-cards">
            {CARDS.map(card => <button key={card.id} data-voice-card={card.id} type="button" className="mc5mr-voice-card" aria-pressed={config.card === card.id} onClick={() => updateVoiceConfig({ card: card.id, room: card.room, amount: card.amount, eq: [...card.eq] })} style={{ "--voice-card-color": card.color } as React.CSSProperties}>
                <Icon /><strong>{card.name}</strong><span>{card.detail}</span>
            </button>)}
        </div>
        <div className="mc5mr-voice-routing">
            <label>المايك / مصدر الصوت<select aria-label="المايك الحقيقي" value={state.devices.some(d => d.kind === "audioinput" && d.deviceId === config.microphone) ? config.microphone : ""} onChange={event => updateVoiceConfig({ microphone: event.currentTarget.value })}><option value="">اختر المايك</option>{state.devices.filter(d => d.kind === "audioinput" && d.label).map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select></label>
            <label>إخراج المؤثرات<select aria-label="إخراج المؤثرات" value={state.devices.some(d => d.kind === "audiooutput" && d.deviceId === config.output) ? config.output : ""} onChange={event => updateVoiceConfig({ output: event.currentTarget.value })}><option value="">اختر الجهاز الافتراضي</option>{state.devices.filter(d => d.kind === "audiooutput" && isVirtualOutput(d.label)).map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select></label>
        </div>
        <button type="button" className="mc5mr-voice-secondary" onClick={() => void refreshVoiceDevices(true)}>عرض / تحديث أجهزة الصوت</button>
        <p className="mc5mr-voice-help">إذا اخترت CABLE Input هنا، اختر CABLE Output كمدخل في إعدادات صوت دسكورد. وفي VoiceMeeter اختر VoiceMeeter Output. لا تغيّر الإضافة جهاز دسكورد تلقائيًا.</p>
        <div className="mc5mr-voice-controls">
            <label>غرفة الصدى<select aria-label="غرفة الصدى" value={config.room} onChange={event => updateVoiceConfig({ room: Number(event.currentTarget.value), card: "custom" })}>{ROOMS.map((room, i) => <option key={room} value={i}>{room}</option>)}</select></label>
            <label>كمية الصدى <output>{config.amount}%</output><input aria-label="كمية الصدى" type="range" min={0} max={100} value={config.amount} onChange={event => updateVoiceConfig({ amount: Number(event.currentTarget.value), card: "custom" })} /></label>
            <label>مستوى الإخراج <output>{Math.round(config.level * 100)}%</output><input aria-label="مستوى الإخراج" type="range" min={0} max={200} value={Math.round(config.level * 100)} onChange={event => updateVoiceConfig({ level: Number(event.currentTarget.value) / 100 })} /></label>
        </div>
        <details className="mc5mr-voice-eq"><summary>المعادل — تخصيص الترددات</summary><div>{FREQUENCIES.map((frequency, index) => <label key={frequency}>{frequency >= 1000 ? frequency / 1000 + "k" : frequency} Hz <output>{config.eq[index] > 0 ? "+" : ""}{config.eq[index]} dB</output><input aria-label={"EQ " + frequency} type="range" min={-12} max={12} step={1} value={config.eq[index]} onChange={event => { const eq = [...config.eq]; eq[index] = Number(event.currentTarget.value); updateVoiceConfig({ eq, card: "custom" }); }} /></label>)}</div></details>
        <div className="mc5mr-voice-status" role="status" data-status={state.status}>{state.message}</div>
        <footer className="mc5mr-voice-footer">
            <button type="button" className="mc5mr-voice-start" onClick={() => active || busy ? void stopVoiceCards() : void startVoiceCards()}>{busy ? "إلغاء التشغيل" : active ? "إيقاف وتحرير المايك" : "تشغيل المؤثرات"}</button>
            <span>{state.memoryBytes ? "ذاكرة DSP ثابتة: " + Math.round(state.memoryBytes / 1048576) + " MB؛ لا تشمل بقية دسكورد." : "المعالجة تبدأ عند التشغيل فقط. لا يوجد تسجيل خلفي."}</span>
        </footer>
        <small className="mc5mr-voice-credit">تطوير ودمج Mc5mr. محرك الصدى والمعادل من OctopusEAX — Freemasonry، بترخيص MIT. لم يُضمّن الملف التنفيذي المرفق.</small>
    </section>;
}
function HeaderButton() {
    const [open, setOpen] = React.useState(false);
    const state = useVoiceCards();
    const close = React.useCallback(() => setOpen(false), []);
    return <><button type="button" className="mc5mr-voice-icon" aria-label="كروت الصوت" title="كروت الصوت" aria-pressed={state.status === "active"} onClick={() => setOpen(value => !value)}><Icon /></button>{open && ReactDOM.createPortal(<div className="mc5mr-voice-backdrop" onClick={close}><div onClick={event => event.stopPropagation()}><Panel onClose={close} /></div></div>, document.body)}</>;
}
const settings = definePluginSettings({ cards: { type: OptionType.COMPONENT, description: "كروت الصوت والصدى", component: () => <Panel /> } });
export default definePlugin({
    name: "Mc5mrVoiceCards",
    description: "Lightweight source-built echo rooms and voice EQ cards with explicit virtual microphone routing.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }, { name: "Freemasonry / OctopusEAX", id: 0n }],
    enabledByDefault: false,
    dependencies: ["HeaderBarAPI"],
    settings,
    headerBarButton: { icon: Icon, priority: 106, location: "headerbar", render: () => <HeaderButton /> },
    flux: { VOICE_STATE_UPDATES: () => FluxDispatcher.wait(voiceConnectionChanged), CONNECTION_CLOSED: () => void stopVoiceCards("انقطع اتصال دسكورد، فتوقفت المؤثرات.") },
    start: enableVoiceCards,
    stop: disableVoiceCards
});





