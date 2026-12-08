/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { findByCode } from "@webpack";
import { MediaEngineStore } from "@webpack/common";
import { voiceEndpoint } from "./shared";
import type { Target } from "./shared";

export interface VoiceHandle { connect(endpoint: string | null, token: string): void; destroy(): void; }
export interface VoiceParameters { userId: string; sessionId: string; target: Target; state(value: string): void; failed(message: string, code?: number): void; }
type AnyRecord = Record<string, any>;
export function createVoice(params: VoiceParameters): VoiceHandle {
    // Reuse Discord's current RTC implementation, including its DAVE/MLS handling.
    // No voice transport token or encryption key is retained in the settings/vault.
    const RTC = findByCode("RTCConnection.connect(...): Attempting to connect on destroyed instance.") as any;
    if (typeof RTC !== "function" || typeof RTC.prototype?._connectMediaEngineWithEndpoint !== "function"
        || RTC.prototype._connectMediaEngineWithEndpoint.constructor.name === "AsyncFunction") throw Error("محرك الاتصال الصوتي تغيّر. توقفت الجلسة بدل تشغيل اتصال ناقص.");
    const engine = MediaEngineStore.getMediaEngine() as unknown as AnyRecord;
    if (typeof engine.connect !== "function" || MediaEngineStore.getSupportedSecureFramesProtocolVersion() < 1) throw Error("محرك الصوت المشفر DAVE غير متاح في هذا العميل.");
    const rtc: AnyRecord = new RTC({ userId: params.userId, sessionId: params.sessionId, guildId: params.target.guildId,
        channelId: params.target.channelId, context: "default" });
    let destroyed = false;
    const quiet = (connection: AnyRecord) => {
        for (const [method, value] of [["setSelfMute", true], ["setSelfDeaf", true], ["setVideoBroadcast", false]] as const) {
            const original = connection[method];
            if (typeof original !== "function") throw Error("محرك الجلسة لا يدعم العزل الصوتي.");
            connection[method] = function () { return original.call(this, value); };
            connection[method](value);
        }
        connection.selfMute = true; connection.selfDeaf = true; connection.selfVideo = false;
    };
    const create = rtc._connectMediaEngineWithEndpoint;
    rtc._connectMediaEngineWithEndpoint = function (endpoint: AnyRecord, ready: AnyRecord) {
        if (destroyed) return;
        const original = engine.connect;
        let bound = false;
        const wrapped = function (this: AnyRecord, context: string, userId: string, options: AnyRecord) {
            const own = !bound && context === rtc.context && userId === params.userId && options.ssrc === ready.ssrc
                && options.address === endpoint.address && options.port === endpoint.port;
            const connection = original.call(this, context, userId, own ? { ...options, selfMute: true, selfDeaf: true, signingKeyId: undefined } : options);
            if (own) { bound = true; try { quiet(connection); } catch (error) { connection.destroy(); throw error; } }
            return connection;
        };
        engine.connect = wrapped;
        try {
            const result = create.call(this, endpoint, ready);
            if (!bound || (result && typeof result.then === "function")) { rtc.destroy(); throw Error("تغيّر مسار إنشاء الصوت؛ توقفت الجلسة قبل استخدام محرك غير معزول."); }
            return result;
        }
        finally { if (engine.connect === wrapped) engine.connect = original; }
    };
    rtc._handleDisconnect = function (...args: any[]) {
        if (destroyed) return;
        const code = Number(args[2]);
        params.failed(code === 4021 ? "Discord أوقف اتصال الصوت بسبب حد الطلبات. توقفت الجلسة." : "انقطع اتصال الصوت. ستتم محاولة الاستعادة للانقطاعات المؤقتة.", Number.isFinite(code) ? code : undefined);
    };
    rtc.on("state", (value: string) => { if (!destroyed) params.state(String(value)); });
    return {
        connect(endpoint, token) {
            if (destroyed) return;
            const host = endpoint === null ? null : voiceEndpoint(endpoint);
            if (endpoint !== null && !host) throw Error("عنوان خادم الصوت غير صالح.");
            rtc.connect(host, token);
        },
        destroy() { if (destroyed) return; destroyed = true; rtc.destroy(); }
    };
}

