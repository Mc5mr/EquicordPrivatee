/* SPDX-License-Identifier: GPL-3.0-or-later */
import { React } from "@equicord/types/webpack/common";
import styles from "./artocordUpdaterStyles";

type UpdateState = { currentVersion: string; latestVersion: string; state: string; progress: number; notes: string; error: string; };
const titles: Record<string, string> = { idle: "��� �颥�� �� �颥��", checking: "���� �颥�� �� ��� �����", unpublished: "�럡 �颥�� ��쪡", current: "�� ��� ��� �����", available: "���� ��� ���⟩�", downloading: "���� ����� �颥��", ready: "�颥�� ��� �颣��", installing: "���� ���� �颥��", error: "�㨩 ���� �颥��" };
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
    const detail = state.error || (state.state === "unpublished" ? "���� ��� ���� �� �ꤩ� 묩�. �秩 ����� ꩡ ���� �� �� ��."
        : state.state === "available" ? "��� �靭��� �餧�? �� ����� �� ����� artocord."
        : state.state === "ready" ? "���� �颥��� �颥��. �颣�� 異�� ������� �㧟����."
        : state.state === "downloading" ? "�秩 ����� ������� ����� ��럘 �颥���."
        : state.state === "current" ? "� ��� ���� ���� ꢟ� �����." : "��� ��� ���� 뫦� �� artocord? �� ��� ퟥ�.");
    return <section className="ac-updater" dir="rtl" data-state={state.state}>
        <style>{styles}</style>
        <header className="ac-hero"><div className="ac-brand"><div className="ac-mark"><Icon /></div><div><p className="ac-eyebrow">ARTOCORD</p><h1>�颥��</h1><p className="ac-subtitle">�� ���? �� 뫦� ퟥ��.</p></div></div><span className="ac-badge"><span className="ac-dot" />���럡 ��ꫢ穡</span></header>
        <div className="ac-versions"><article className="ac-version ac-installed"><p className="ac-label">�靭��� ��꣠��</p><strong className="ac-number">{state.currentVersion || "?"}</strong><span className="ac-version-note">뫦�� �饟�� �� artocord</span></article><article className="ac-version"><p className="ac-label">��� ����� ꢟ�</p><strong className="ac-number">{state.latestVersion || "?"}</strong><span className="ac-version-note">{state.latestVersion ? "�� �颥�� �� �靭���" : "�� �� �颥��"}</span></article></div>
        <section className="ac-controls"><div className="ac-state" role="status" aria-live="polite"><div className="ac-state-icon"><Icon spinning={busy} /></div><div><p className="ac-status-title">{titles[state.state] || titles.idle}</p><p className="ac-status-detail">{detail}</p></div></div>
            <div className="ac-actions"><button className="ac-button ac-primary" type="button" disabled={!api || busy} onClick={() => void call("checkUpdate")}><Icon spinning={state.state === "checking"} />���� �� �颥��</button><button className="ac-button" type="button" disabled={state.state !== "available"} onClick={() => void call("downloadUpdate")}><Icon kind="download" />����� �颥��</button>{state.state === "ready" && <button className="ac-button ac-primary" type="button" onClick={() => void call("openUpdater")}><Icon kind="shield" />���� �㟧� �颬���</button>}</div>
            {["downloading", "ready"].includes(state.state) && <div className="ac-progress"><div className="ac-progress-label"><span>����� �靭��� {state.latestVersion}</span><span>{state.progress}%</span></div><progress max={100} value={state.progress} /></div>}
        </section>
        <section className="ac-notes"><div className="ac-notes-head"><h2>�� �餧�?</h2><span className="ac-small">��� �靭���</span></div>{state.notes ? <p className="ac-note-text">{state.notes}</p> : <div className="ac-empty"><span className="ac-empty-symbol"><Icon kind="notes" /></span><p>�埭�� �颥�� ��矧� ���� ��.</p></div>}</section>
        <footer className="ac-footer"><Icon kind="shield" /><span>���� �����? ������� �㧟���� ���� ����.</span></footer>
    </section>;
}
