/* SPDX-License-Identifier: GPL-3.0-or-later */
export type Mode = "mute" | "deaf" | "both" | "camera";
export interface Snapshot { channel?: string | null; serverMute: boolean; serverDeaf: boolean; selfMute: boolean; selfDeaf: boolean; video: boolean; }
export interface Environment { read(): Snapshot; mute(): void; deaf(): void; video?: () => unknown; notice(message: string): void; }
export function createLocalVoiceController(env: Environment) {
    return { setMode(mode: Mode, enabled: boolean) {
        if (!["mute", "deaf", "both", "camera"].includes(mode) || typeof enabled !== "boolean") return false;
        const state = env.read(); if (!state.channel) { env.notice("ادخل روم صوت أولًا."); return false; }
        if (!enabled && (((mode === "mute" || mode === "both") && state.serverMute) || ((mode === "deaf" || mode === "both") && state.serverDeaf))) {
            env.notice("ميوت أو دفن المشرف فعّال. اطلب من المشرف إزالته؛ الزر يتحكم بحالتك المحلية فقط."); return false;
        }
        if (mode === "camera") {
            if (!env.video) { env.notice("تحكم الكاميرا غير متاح في اتصالك الحالي."); return false; }
            if (state.video !== enabled) { try { Promise.resolve(env.video()).catch(() => env.notice("تعذر تغيير حالة الكاميرا.")); } catch { env.notice("تعذر تغيير حالة الكاميرا."); return false; } } return true;
        }
        if (mode === "deaf" || mode === "both") { if (env.read().selfDeaf !== enabled) env.deaf(); }
        if (mode === "mute" || mode === "both") { if (env.read().selfMute !== enabled) env.mute(); }
        return true;
    } };
}
