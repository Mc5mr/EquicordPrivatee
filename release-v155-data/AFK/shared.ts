/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export interface Account { id: string; username: string; displayName: string; avatar: string | null; }
export interface Target { channelId: string; guildId: string | null; name: string; }
export interface Flags { mute: boolean; deaf: boolean; camera: boolean; stream: boolean; }
export interface RandomOptions { enabled: boolean; minSeconds: number; maxSeconds: number; games: string[]; actions: string[]; rooms: string[]; }
export interface Profile { id: string; accountId: string; target: Target; flags: Flags; random: RandomOptions; }
export interface SecurityHold { accountId: string; kind: "auth" | "rate"; since: number; until: number | null; }
export interface Snapshot { accounts: Account[]; profiles: Profile[]; holds?: SecurityHold[]; }
export interface HealthNotice { profileId: string; accountId: string; accountName: string; roomName: string; message: string; kind: "stopped" | "reconnecting" | "recovered" | "moved"; code?: number; at: number; }
export type Result<T> = { ok: true; value: T; } | { ok: false; error: string; retryAfter?: number; };
export const defaults = (): Flags => ({ mute: true, deaf: true, camera: false, stream: false });
export const randomDefaults = (): RandomOptions => ({ enabled: false, minSeconds: 120, maxSeconds: 300, games: ["Minecraft", "VALORANT", "Rocket League"], actions: ["game"], rooms: [] });
export const snowflake = (value: unknown): value is string => typeof value === "string" && /^\d{17,20}$/.test(value);
export const isToken = (value: unknown): value is string => typeof value === "string" && value.length >= 20 && value.length <= 2048 && /^[A-Za-z0-9_.-]+$/.test(value) && (value.startsWith("mfa.") || value.split(".").length === 3);
export function normalizeRandom(raw: Partial<RandomOptions>): RandomOptions {
    const min = Math.max(60, Math.min(86400, Number(raw.minSeconds) || 120));
    return { enabled: raw.enabled === true, minSeconds: min, maxSeconds: Math.max(min, Math.min(86400, Number(raw.maxSeconds) || 300)),
        games: (Array.isArray(raw.games) ? raw.games : []).filter(x => typeof x === "string" && x.trim()).slice(0, 30).map(x => x.trim().slice(0, 80)),
        actions: [...new Set((Array.isArray(raw.actions) ? raw.actions : []).filter(x => ["game", "stream", "camera", "mute", "deaf", "room"].includes(x)))],
        rooms: [...new Set((Array.isArray(raw.rooms) ? raw.rooms : []).filter(x => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x)))].slice(0, 30) };
}
export function accountFrom(value: any): Account | null {
    if (!value || !snowflake(value.id) || typeof value.username !== "string" || value.bot) return null;
    return { id: value.id, username: value.username.slice(0, 80), displayName: String(value.global_name || value.username).slice(0, 100), avatar: typeof value.avatar === "string" && /^[a-zA-Z0-9_]+$/.test(value.avatar) ? value.avatar : null };
}
export function targetFrom(value: any): Target | null {
    if (!value || !snowflake(value.id)) return null;
    if (value.type === 2 && snowflake(value.guild_id)) return { channelId: value.id, guildId: value.guild_id, name: String(value.name || value.id).slice(0, 100) };
    if (value.type === 1 || value.type === 3) return { channelId: value.id, guildId: null, name: String(value.name || "مكالمة خاصة").slice(0, 100) };
    return null;
}
export const scope = (target: Target) => target.guildId ?? "private-call";
export function voiceEndpoint(value: unknown): string | null {
    if (typeof value !== "string" || value.length > 300) return null;
    try { const url = new URL(value.startsWith("wss://") ? value : "wss://" + value);
        return url.protocol === "wss:" && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/" && /\.(discord\.media|discord\.gg)$/.test(url.hostname) ? url.host : null;
    } catch { return null; }
}


// Manual account sessions restored in 152 at the owner's request. One session per account; no account-protection bypass.
export const ACCOUNT_AUTOMATION_PAUSED = false;
export const AUTOMATION_PAUSE_REASON = "التافيك بالتوكن متوقف مؤقتًا بعد بلاغات طلب إعادة تعيين كلمة المرور. لا تدخل توكنًا جديدًا حتى انتهاء المراجعة.";
