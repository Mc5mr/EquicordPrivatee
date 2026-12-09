/* Mc5mr Voice Cards — GPL-3.0-or-later */
import * as DataStore from "@api/DataStore";
import { MediaEngineStore, UserStore, VoiceStateStore } from "@webpack/common";

import { DEFAULT_CONFIG, isFeedbackRoute, isVirtualInput, isVirtualOutput, normalizeConfig, VoiceConfig } from "./presets";
import { WORKLET_SOURCE } from "./worklet";

type SinkContext = AudioContext & { setSinkId?: (deviceId: string) => Promise<void>; };
type Session = { owner: string; context: SinkContext; microphone: MediaStream; source: MediaStreamAudioSourceNode; processor: AudioWorkletNode; };
type State = { revision: number; config: VoiceConfig; devices: MediaDeviceInfo[]; status: "stopped" | "starting" | "active" | "paused" | "error"; message: string; memoryBytes: number; };
let state: State = { revision: 0, config: normalizeConfig(DEFAULT_CONFIG), devices: [], status: "stopped", message: "المؤثرات متوقفة. لا يوجد التقاط للمايك.", memoryBytes: 0 };
let session: Session | undefined;
let generation = 0;
let pluginEnabled = false;
let owner: string | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
export const VoiceCardStore = { addChangeListener: (fn: () => void) => listeners.add(fn), removeChangeListener: (fn: () => void) => listeners.delete(fn) };
const emit = () => { state.revision++; for (const fn of listeners) fn(); };
export const getVoiceCardState = () => state;
const account = () => UserStore.getCurrentUser()?.id;
const key = (id: string) => "Mc5mrVoiceCards_v1_" + id;

async function closeSession(current: Session | undefined) {
    if (!current) return;
    try { current.processor.port.postMessage({ type: "stop" }); } catch { /* Port already closed. */ }
    current.processor.port.onmessage = null;
    current.processor.onprocessorerror = null;
    try { current.source.disconnect(); } catch { /* Already disconnected. */ }
    try { current.processor.disconnect(); } catch { /* Already disconnected. */ }
    for (const track of current.microphone.getTracks()) track.stop();
    current.processor.port.close();
    try { await current.context.close(); } catch { /* Already closed. */ }
}

export async function stopVoiceCards(message = "المؤثرات متوقفة. تم تحرير المايك ومعالج الصوت.") {
    generation++;
    MediaEngineStore.removeChangeListener(voiceConnectionChanged);
    const current = session; session = undefined;
    state.status = "stopped"; state.message = message; state.memoryBytes = 0; emit();
    await closeSession(current);
}

export function updateVoiceConfig(patch: Partial<VoiceConfig>) {
    const next = normalizeConfig({ ...state.config, ...patch });
    if (session && (next.microphone !== state.config.microphone || next.output !== state.config.output))
        void stopVoiceCards("تغيّر الجهاز. اضغط تشغيل لتطبيق التوصيل الجديد.");
    state.config = next;
    session?.processor.port.postMessage({ type: "config", config: next });
    if (saveTimer) clearTimeout(saveTimer);
    const savedOwner = account();
    saveTimer = setTimeout(() => {
        saveTimer = undefined;
        if (savedOwner && savedOwner === account()) void DataStore.set(key(savedOwner), state.config);
    }, 250);
    emit();
}

export async function refreshVoiceDevices(requestPermission = false) {
    const expected = account();
    let permissionStream: MediaStream | undefined;
    try {
        if (!navigator.mediaDevices?.enumerateDevices) throw new Error("قائمة أجهزة الصوت غير متاحة في هذا العميل.");
        let devices = await navigator.mediaDevices.enumerateDevices();
        if (requestPermission && !session) {
            permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            devices = await navigator.mediaDevices.enumerateDevices();
        }
        if (expected !== account() || !pluginEnabled) return;
        state.devices = devices.filter(d => d.kind === "audioinput" || d.kind === "audiooutput");
        if (!state.config.microphone) {
            const physical = devices.find(d => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications" && !isVirtualInput(d.label));
            if (physical) state.config.microphone = physical.deviceId;
        }
        if (!state.config.output) {
            const outputs = devices.filter(d => d.kind === "audiooutput" && isVirtualOutput(d.label));
            state.config.output = (outputs.find(d => /\bCABLE Input\b/i.test(d.label)) ?? outputs[0])?.deviceId ?? "";
        }
        if (!session) state.message = state.config.output ? "اختر مايكك، ثم شغّل المؤثرات. اختر CABLE Output أو VoiceMeeter Output كمدخل دسكورد." : "يلزم VB-CABLE أو VoiceMeeter لتوصيل المؤثرات إلى مايك دسكورد. لا يُثبّت البلوقن تعريفات.";
        emit();
    } catch (error) {
        state.message = error instanceof Error ? error.message : "تعذّر عرض أجهزة الصوت."; emit();
    } finally { for (const track of permissionStream?.getTracks() ?? []) track.stop(); }
}

export async function startVoiceCards() {
    if (!pluginEnabled || state.status === "starting" || session) return;
    const revision = ++generation, currentOwner = account();
    if (!currentOwner) return;
    const config = normalizeConfig(state.config);
    const microphone = state.devices.find(d => d.kind === "audioinput" && d.deviceId === config.microphone);
    const output = state.devices.find(d => d.kind === "audiooutput" && d.deviceId === config.output);
    if (!microphone?.label || !output || !isVirtualOutput(output.label) || isFeedbackRoute(microphone.label, output.label)) {
        state.status = "error"; state.message = "اختر مصدر الصوت ومخرجًا افتراضيًا مختلفًا عنه؛ لا توصّل خرج الكابل إلى مدخله نفسه."; emit(); return;
    }
    state.status = "starting"; state.message = "جارٍ توصيل المايك بالمؤثرات…"; emit();
    let stream: MediaStream | undefined, context: SinkContext | undefined, processor: AudioWorkletNode | undefined;
    let blobURL: string | undefined;
    const valid = () => pluginEnabled && revision === generation && currentOwner === account();
    try {
        context = new AudioContext({ latencyHint: "interactive", sampleRate: 48000 }) as SinkContext;
        if (!context.audioWorklet || typeof context.setSinkId !== "function") throw new Error("هذا العميل لا يدعم توجيه خرج المعالجة إلى جهاز افتراضي.");
        await context.setSinkId(output.deviceId);
        await context.resume();
        if (!valid()) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: microphone.deviceId }, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
        if (!valid()) return;
        // The module and 16 MiB DSP memory exist only during an explicitly started session.
        const bridge = (window as Window & { Mc5mrVoiceCardNative?: { load(): Promise<Uint8Array>; }; }).Mc5mrVoiceCardNative;
        if (!bridge) throw new Error("أعد تشغيل ديسكورد بالكامل لتحميل محرك الصوت المحلي.");
        const module = await WebAssembly.compile(new Uint8Array(await bridge.load()));
        if (!valid()) return;
        blobURL = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
        await context.audioWorklet.addModule(blobURL);
        URL.revokeObjectURL(blobURL); blobURL = undefined;
        if (!valid()) return;
        processor = new AudioWorkletNode(context, "mc5mr-voice-cards", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { module, config } });
        const ready = await new Promise<{ memoryBytes: number; }>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("انتهت مهلة تجهيز معالج الصوت.")), 6000);
            processor!.port.onmessage = ({ data }) => {
                if (data.type === "ready") { clearTimeout(timer); resolve(data); }
                else if (data.type === "error") { clearTimeout(timer); reject(new Error("تعذّر تجهيز المؤثرات.")); }
            };
            processor!.onprocessorerror = () => { clearTimeout(timer); reject(new Error("تعذّر بدء معالج الصوت.")); };
        });
        if (!valid()) return;
        const source = context.createMediaStreamSource(stream);
        const active: Session = { owner: currentOwner, context, microphone: stream, source, processor };
        processor.port.onmessage = ({ data }) => { if (data.type === "error" && session === active) void stopVoiceCards("توقفت المعالجة بسبب خطأ. أعد اختيار مايكك الأصلي في دسكورد إن انقطع الصوت."); };
        processor.onprocessorerror = () => { if (session === active) void stopVoiceCards("تعطّل معالج الصوت وتوقّف التقاط المايك."); };
        for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => { if (session === active) void stopVoiceCards("انقطع جهاز المايك وتوقفت المؤثرات."); }, { once: true });
        source.connect(processor); processor.connect(context.destination);
        session = active;
        state.status = "active"; state.message = "المؤثرات متصلة بالجهاز الافتراضي. يجب اختيار خرجه كمدخل دسكورد حتى يسمعها الآخرون."; state.memoryBytes = ready.memoryBytes;
        stream = undefined; context = undefined; processor = undefined;
        MediaEngineStore.addChangeListener(voiceConnectionChanged);
        await active.context.resume();
        voiceConnectionChanged();
        if (!valid() && session === active) await stopVoiceCards();
        emit();
    } catch (error) {
        if (session?.owner === currentOwner && revision === generation) {
            MediaEngineStore.removeChangeListener(voiceConnectionChanged);
            const failed = session; session = undefined;
            await closeSession(failed);
        }
        if (valid()) { state.status = "error"; state.message = error instanceof Error ? error.message : "تعذّر تشغيل المؤثرات."; state.memoryBytes = 0; emit(); }
    } finally {
        if (blobURL) URL.revokeObjectURL(blobURL);
        processor?.disconnect(); processor?.port.close();
        for (const track of stream?.getTracks() ?? []) track.stop();
        if (context) try { await context.close(); } catch { /* Closed during cancellation. */ }
    }
}

export function voiceConnectionChanged() {
    if (!session) return;
    const id = account();
    const channel = id ? VoiceStateStore.getVoiceStateForUser(id)?.channelId : undefined;
    if (session.owner !== id || !channel) { void stopVoiceCards("خرجت من المكالمة فتوقفت المؤثرات لتخفيف الاستهلاك."); return; }
    const muted = MediaEngineStore.isMute() || MediaEngineStore.isDeaf();
    if (muted && session.context.state === "running") {
        void session.context.suspend(); state.status = "paused"; state.message = "المعالجة معلّقة أثناء الميوت أو الدفن."; emit();
    } else if (!muted && session.context.state === "suspended") {
        void session.context.resume(); state.status = "active"; state.message = "المؤثرات متصلة بالجهاز الافتراضي."; emit();
    }
}

async function accountChanged() {
    const next = account(); if (next === owner) return;
    owner = next; await stopVoiceCards("تغيّر الحساب، فتوقفت المؤثرات.");
    const saved = next ? await DataStore.get<VoiceConfig>(key(next)) : undefined;
    if (!pluginEnabled || next !== owner || next !== account()) return;
    state.config = normalizeConfig(saved);
    state.devices = []; emit();
}
const deviceChanged = () => {
    if (!session) { void refreshVoiceDevices(false); return; }
    if (session) void navigator.mediaDevices.enumerateDevices().then(devices => {
        const active = session;
        if (active && (!devices.some(d => d.deviceId === state.config.microphone) || !devices.some(d => d.deviceId === state.config.output)))
            void stopVoiceCards("تغيّرت أجهزة الصوت. اختر الجهاز من جديد.");
    }).catch(() => { if (session) void stopVoiceCards("تعذّر التحقق من توصيل أجهزة الصوت."); });
};
export async function enableVoiceCards() {
    const init = ++generation;
    pluginEnabled = true; owner = account();
    const expected = owner;
    const config = expected ? await DataStore.get<VoiceConfig>(key(expected)) : undefined;
    if (!pluginEnabled || init !== generation || expected !== account()) return;
    state.config = normalizeConfig(config); emit();
    UserStore.addChangeListener(accountChanged);
    navigator.mediaDevices?.addEventListener("devicechange", deviceChanged);
}
export async function disableVoiceCards() {
    pluginEnabled = false;
    if (saveTimer) clearTimeout(saveTimer); saveTimer = undefined;
    UserStore.removeChangeListener(accountChanged);
    navigator.mediaDevices?.removeEventListener("devicechange", deviceChanged);
    await stopVoiceCards(); state.devices = []; emit();
}



