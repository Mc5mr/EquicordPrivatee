/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import definePlugin, { PluginNative } from "@utils/types";
import { React } from "@webpack/common";
const native = VencordNative.pluginHelpers.Mc5mrResources as PluginNative<typeof import("./native")>;
function Resources() {
    const [result, setResult] = React.useState<Awaited<ReturnType<typeof native.memory>> | null>(null), [busy, setBusy] = React.useState(false);
    const alive = React.useRef(true); React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    async function sample() { if (busy) return; setBusy(true); try { const value = await native.memory(); if (alive.current) setResult(value); } catch { if (alive.current) setResult({ ok: false }); } finally { if (alive.current) setBusy(false); } }
    return <div dir="rtl"><h3>ذاكرة ديسكورد</h3><p>قراءة يدوية لعمليات ديسكورد فقط. قد تختلف الأرقام عن عمود Memory في Task Manager بسبب طريقة احتساب الذاكرة المشتركة.</p><button type="button" disabled={busy} onClick={() => void sample()}>{busy ? "جارٍ القياس…" : "قياس الآن"}</button>{result && (result.ok ? <p role="status">{result.processCount} عمليات · Working set: {result.workingMB.toFixed(1)} MB · Private: {result.privateMB === null ? "غير متاح" : result.privateMB.toFixed(1) + " MB"}</p> : <p role="status">تعذّر قراءة الذاكرة في هذا العميل.</p>)}<p>لا يوجد حجز رامات أو تنظيف إجباري مستمر. لوحة الصوت تحرّر كروتها عند إغلاقها، ومعالج الكرت الفضي يستخدم ذاكرة ثابتة 16 MiB أثناء تشغيله.</p></div>;
}
export default definePlugin({ name: "Mc5mrResources", description: "On-demand Discord process memory readings without background polling or a hard memory cap.", authors: [{ name: "Mc5mr", id: 523157034141745153n }], enabledByDefault: true, settingsAboutComponent: Resources });
