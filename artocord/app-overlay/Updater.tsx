/* SPDX-License-Identifier: GPL-3.0-or-later */
import { React } from "@equicord/types/webpack/common";
import styles from "./artocordUpdaterStyles";

type UpdateState = { currentVersion: string; latestVersion: string; state: string; progress: number; notes: string; error: string; };
const titles: Record<string, string> = { idle: "جاهز للتحقق من التحديثات", checking: "جارٍ التحقق من آخر إصدار", unpublished: "قناة التحديثات جاهزة", current: "أنت على آخر إصدار", available: "تحديث جديد بانتظارك", downloading: "جارٍ تحميل التحديث", ready: "التحديث جاهز للتثبيت", installing: "جارٍ تثبيت التحديث", error: "تعذر إكمال التحديث" };
function Icon({ kind = "refresh", spinning = false }: { kind?: string; spinning?: boolean; }) {
    return <svg className={spinning ? "ac-spinning" : ""} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {kind === "download" ? <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M5 16v4h14v-4" /></> : kind === "shield" ? <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" /><path d="m8 12 3 3 5-5" /></> : kind === "notes" ? <><rect x="5" y="3" width="14" height="18" rx="3" /><path d="M9 8h6M9 12h6M9 16h3" /></> : <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 11-2l3 3M4 16l3 3a7 7 0 0 0 11-2" /></>}
    </svg>;
}
export default function ArtocordUpdater() {
    const api = (window as any).ArtocordNative;
    const [state, setState] = React.useState<UpdateState>({ currentVersion: "", latestVersion: "", state: "idle", progress: 0, notes: "", error: "" });
    React.useEffect(() => {
        if (!api) return;
        let alive = true;
        api.updateState().then((value: UpdateState) => { if (alive) setState(value); }).catch((error: Error) => { if (alive) setState(s => ({ ...s, error: error.message, state: "error" })); });
        const off = api.onUpdate((value: UpdateState) => { if (alive) setState(value); });
        return () => { alive = false; off(); };
    }, []);
    const call = async (method: string) => {
        try { const value = await api?.[method]?.(); if (value) setState(value); }
        catch (error: any) { setState(s => ({ ...s, error: error.message })); }
    };
    const busy = ["checking", "downloading", "installing"].includes(state.state);
    const detail = state.error || (state.state === "unpublished" ? "سيظهر أول تحديث هنا بمجرد نشره. تقدر تتحقق مرة ثانية في أي وقت."
        : state.state === "available" ? "حمّل الإصدار الجديد، ثم ثبّته وأعد تشغيل artocord."
        : state.state === "ready" ? "اكتمل التحميل والتحقق. التثبيت يحتفظ بتفعيلك وإعداداتك."
        : state.state === "downloading" ? "تقدر تتابع استخدام التطبيق أثناء التحميل."
        : state.state === "current" ? "ما فيه تحديث أحدث متاح حاليًا." : "خلك على أحدث نسخة من artocord، من مكان واحد.");
    return <section className="ac-updater" dir="rtl" data-state={state.state}>
        <style>{styles}</style>
        <header className="ac-hero"><div className="ac-brand"><div className="ac-mark"><Icon /></div><div><p className="ac-eyebrow">ARTOCORD</p><h1>التحديثات</h1><p className="ac-subtitle">كل جديد، في نسخة واحدة.</p></div></div><span className="ac-badge"><span className="ac-dot" />القناة المستقرة</span></header>
        <div className="ac-versions"><article className="ac-version ac-installed"><p className="ac-label">الإصدار المثبّت</p><strong className="ac-number">{state.currentVersion || "—"}</strong><span className="ac-version-note">نسختك الحالية من artocord</span></article><article className="ac-version"><p className="ac-label">آخر إصدار متاح</p><strong className="ac-number">{state.latestVersion || "—"}</strong><span className="ac-version-note">{state.latestVersion ? "تم التحقق من الإصدار" : "يتحدث بعد التحقق"}</span></article></div>
        <section className="ac-controls"><div className="ac-state" role="status" aria-live="polite"><div className="ac-state-icon"><Icon spinning={busy} /></div><div><p className="ac-status-title">{titles[state.state] || titles.idle}</p><p className="ac-status-detail">{detail}</p></div></div>
            <div className="ac-actions"><button className="ac-button ac-primary" type="button" disabled={!api || busy} onClick={() => void call("checkUpdate")}><Icon spinning={state.state === "checking"} />تحقق من التحديثات</button><button className="ac-button" type="button" disabled={state.state !== "available"} onClick={() => void call("downloadUpdate")}><Icon kind="download" />تحميل التحديث</button>{state.state === "ready" && <button className="ac-button ac-primary" type="button" onClick={() => void call("openUpdater")}><Icon kind="shield" />تثبيت وإعادة التشغيل</button>}</div>
            {["downloading", "ready"].includes(state.state) && <div className="ac-progress"><div className="ac-progress-label"><span>تحميل الإصدار {state.latestVersion}</span><span>{state.progress}%</span></div><progress max={100} value={state.progress} /></div>}
        </section>
        <section className="ac-notes"><div className="ac-notes-head"><h2>وش الجديد؟</h2><span className="ac-small">سجل الإصدار</span></div>{state.notes ? <p className="ac-note-text">{state.notes}</p> : <div className="ac-empty"><span className="ac-empty-symbol"><Icon kind="notes" /></span><p>تفاصيل التحديث القادم بتظهر هنا.</p></div>}</section>
        <footer className="ac-footer"><Icon kind="shield" /><span>تحديثات موثّقة، وتفعيلك وإعداداتك تبقى محفوظة.</span></footer>
    </section>;
}
