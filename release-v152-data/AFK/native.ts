/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { DATA_DIR } from "@main/utils/constants";
import { createHash, randomUUID } from "crypto";
import { app, type IpcMainInvokeEvent, safeStorage } from "electron";
import { mkdir, readFile, rename, rm, stat, writeFile } from "fs/promises";
import { request } from "https";
import { join } from "path";
import { ACCOUNT_AUTOMATION_PAUSED, AUTOMATION_PAUSE_REASON, accountFrom, defaults, isToken, normalizeRandom, randomDefaults, snowflake, targetFrom } from "./shared";
import type { Account, Flags, Profile, RandomOptions, Result, SecurityHold, Snapshot } from "./shared";

interface StoredAccount extends Account { token: string; }
interface Vault { version: 1; accounts: StoredAccount[]; profiles: Profile[]; holds?: SecurityHold[]; }
const key = createHash("sha256").update(app.getPath("userData").toLowerCase()).digest("hex").slice(0, 20);
const folder = join(DATA_DIR, "Mc5mrAFK", key);
const file = join(folder, "profiles.encrypted");
let queue: Promise<unknown> = Promise.resolve();
let retryAt = 0;
let requestAt = 0;
const allowed = (e: IpcMainInvokeEvent) => {
    try { return e.senderFrame === e.sender.mainFrame && ["https://discord.com", "https://canary.discord.com", "https://ptb.discord.com"].includes(new URL(e.senderFrame.url).origin); } catch { return false; }
};
const encrypted = () => safeStorage.isEncryptionAvailable() && (process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text");
function metadata(vault: Vault): Snapshot {
    return { accounts: vault.accounts.map(({ token: _secret, ...account }) => account), profiles: vault.profiles, holds: vault.holds ?? [] };
}
async function read(): Promise<Vault> {
    try { if ((await stat(file)).size > 1024 * 1024) throw Error("invalid"); }
    catch (e: any) { if (e?.code === "ENOENT") return { version: 1, accounts: [], profiles: [] }; throw e; }
    const value: Vault = JSON.parse(safeStorage.decryptString(await readFile(file)));
    if (value?.version !== 1 || !Array.isArray(value.accounts) || !Array.isArray(value.profiles) || value.accounts.length > 30 || value.profiles.length > 60) throw Error("invalid");
    if (value.accounts.some(a => !accountFrom(a) || !isToken(a.token)) || value.profiles.some(p => typeof p.id !== "string" || !snowflake(p.accountId) || !snowflake(p.target?.channelId) || !value.accounts.some(a => a.id === p.accountId))) throw Error("invalid");
    if (value.holds !== undefined && (!Array.isArray(value.holds) || value.holds.length > 30 || value.holds.some(h => !h || !value.accounts.some(a => a.id === h.accountId) || !["auth", "rate"].includes(h.kind) || !Number.isFinite(h.since) || (h.until !== null && !Number.isFinite(h.until))))) throw Error("invalid");
    if (new Set(value.accounts.map(a => a.id)).size !== value.accounts.length || new Set(value.profiles.map(p => p.id)).size !== value.profiles.length) throw Error("invalid");
    return value;
}
async function write(value: Vault) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const temp = join(folder, randomUUID() + ".tmp");
    await writeFile(temp, safeStorage.encryptString(JSON.stringify(value)), { flag: "wx", mode: 0o600 });
    try { await rename(temp, file); } finally { await rm(temp, { force: true }); }
}
function guarded<T>(event: IpcMainInvokeEvent, action: () => Promise<Result<T>>): Promise<Result<T>> {
    if (!allowed(event)) return Promise.resolve({ ok: false, error: "افتح لوحة AFK من Discord على الكمبيوتر." });
    if (!encrypted()) return Promise.resolve({ ok: false, error: "التخزين المشفر غير متاح. لم نحفظ أي توكن." });
    const operation = queue.then(action, action).catch((): Result<T> => ({ ok: false, error: "تعذر فتح أو حفظ الحسابات المشفرة. الملف السابق محفوظ كما هو." }));
    queue = operation;
    return operation;
}
async function get(token: string, path: string): Promise<Result<any>> {
    const now = Date.now();
    if (now < Math.max(retryAt, requestAt)) return { ok: false, error: "انتظر قبل الطلب التالي.", retryAfter: Math.ceil((Math.max(retryAt, requestAt) - now) / 1000) };
    requestAt = now + 1000;
    return new Promise(resolve => {
        let settled = false;
        const done = (value: Result<any>) => { if (!settled) { settled = true; resolve(value); } };
        const req = request("https://discord.com/api/v10" + path, { method: "GET", headers: { Authorization: token, Accept: "application/json" }, signal: AbortSignal.timeout(12000) }, res => {
            const chunks: Buffer[] = []; let size = 0;
            res.on("data", (chunk: Buffer) => { size += chunk.length; if (size > 128 * 1024) { done({ ok: false, error: "رد غير متوقع من Discord." }); req.destroy(); } else chunks.push(chunk); });
            res.on("error", () => done({ ok: false, error: "انقطع اتصال التحقق. أعد المحاولة لاحقًا." }));
            res.on("end", () => {
                let body: any;
                try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { body = {}; }
                if (res.statusCode === 429) {
                    const seconds = Math.max(Number(res.headers["retry-after"]) || 0, Number(body.retry_after) || 0, 1);
                    retryAt = Date.now() + seconds * 1000;
                    return done({ ok: false, error: "Discord طلب الانتظار. توقفت الطلبات حتى انتهاء المدة.", retryAfter: Math.ceil(seconds) });
                }
                if (Number(res.headers["x-ratelimit-remaining"]) === 0) {
                    const seconds = Number(res.headers["x-ratelimit-reset-after"]);
                    if (Number.isFinite(seconds) && seconds > 0) retryAt = Math.max(retryAt, Date.now() + seconds * 1000);
                }
                if (res.statusCode === 401 || res.statusCode === 403) { retryAt = Math.max(retryAt, Date.now() + 10000); return done({ ok: false, error: res.statusCode === 401 ? "التوكن غير صالح أو انتهى. سجّل الدخول بالطريقة العادية أولًا." : "Discord رفض الوصول. راجع الحساب وصلاحيات الروم من التطبيق." }); }
                done(res.statusCode === 200 ? { ok: true, value: body } : { ok: false, error: "تعذر الوصول لهذا الحساب أو الروم." });
            });
        });
        req.on("error", () => done({ ok: false, error: "تعذر الاتصال بـ Discord. تحقق من الإنترنت ثم حاول لاحقًا." }));
        req.end();
    });
}
export async function load(event: IpcMainInvokeEvent): Promise<Result<Snapshot>> {
    return guarded(event, async () => ({ ok: true, value: metadata(await read()) }));
}
export async function add(event: IpcMainInvokeEvent, input: { token?: string; accountId?: string; channelId: string; }): Promise<Result<Snapshot>> {
    if (ACCOUNT_AUTOMATION_PAUSED) return { ok: false, error: AUTOMATION_PAUSE_REASON };
    return guarded(event, async () => {
        if (!input || !snowflake(input.channelId)) return { ok: false, error: "اكتب ID صحيحًا لروم صوتي أو محادثة خاصة." };
        const vault = await read();
        let account = vault.accounts.find(a => a.id === input.accountId);
        if (input.token !== undefined) {
            if (!isToken(input.token)) return { ok: false, error: "الصق توكن حسابك كاملًا." };
            const response = await get(input.token, "/users/@me");
            if (!response.ok) return response;
            const profile = accountFrom(response.value);
            if (!profile) return { ok: false, error: "المدخل ليس حساب Discord شخصيًا صالحًا." };
            account = { ...profile, token: input.token };
        }
        if (!account) return { ok: false, error: "اختر حسابًا محفوظًا أو أضف توكن حسابك." };
        if (!input.token && vault.holds?.some(h => h.accountId === account!.id)) return { ok: false, error: "الحساب متوقف للمراجعة. لا تُرسل طلبات جديدة قبل مراجعة التوقف." };
        // Two independent, manually requested GETs; pace the second without replaying failures.
        if (Date.now() < requestAt && Date.now() >= retryAt) await new Promise(resolve => setTimeout(resolve, requestAt - Date.now()));
        const response = await get(account.token, "/channels/" + input.channelId);
        if (!response.ok) return response;
        const target = targetFrom(response.value);
        if (!target) return { ok: false, error: "اختر رومًا صوتيًا عاديًا أو خاصًا. رومات الستيج والكتابة غير مدعومة هنا." };
        if (!input.token && vault.holds?.some(h => h.accountId === account!.id)) return { ok: false, error: "راجع توقف الحساب في لوحة AFK قبل استخدامه في روم جديد." };
        const duplicate = vault.profiles.find(p => p.accountId === account!.id && p.target.channelId === target.channelId);
        if (duplicate && !input.token) return { ok: false, error: "هذا الروم محفوظ بالفعل لهذا الحساب." };
        if (duplicate) {
            vault.accounts = vault.accounts.filter(a => a.id !== account!.id).concat(account);
            vault.holds = vault.holds?.filter(h => h.accountId !== account!.id);
            duplicate.target = target;
            await write(vault); return { ok: true, value: metadata(vault) };
        }
        if (vault.profiles.length >= 60 || (!vault.accounts.some(a => a.id === account!.id) && vault.accounts.length >= 30)) return { ok: false, error: "وصلت للحد المحلي: 30 حسابًا و60 جلسة محفوظة." };
        vault.accounts = vault.accounts.filter(a => a.id !== account!.id).concat(account);
        if (input.token) vault.holds = vault.holds?.filter(h => h.accountId !== account!.id);
        vault.profiles.push({ id: randomUUID(), accountId: account.id, target, flags: defaults(), random: randomDefaults() });
        await write(vault); return { ok: true, value: metadata(vault) };
    });
}
export async function credential(event: IpcMainInvokeEvent, accountId: string): Promise<Result<{ id: string; token: string; }>> {
    if (ACCOUNT_AUTOMATION_PAUSED) return { ok: false, error: AUTOMATION_PAUSE_REASON };
    return guarded(event, async () => {
        const vault = await read();
        if (vault.holds?.some(h => h.accountId === accountId)) return { ok: false, error: "الحساب متوقف للمراجعة. افتح لوحة AFK لمعرفة السبب قبل إعادة تشغيله." };
        const account = vault.accounts.find(a => a.id === accountId);
        return account ? { ok: true, value: { id: account.id, token: account.token } } : { ok: false, error: "الحساب لم يعد محفوظًا." };
    });
}
export async function security(event: IpcMainInvokeEvent, accountId: string, kind: "auth" | "rate"): Promise<Result<Snapshot>> {
    return guarded(event, async () => {
        const vault = await read();
        if (!vault.accounts.some(a => a.id === accountId) || !["auth", "rate"].includes(kind)) return { ok: false, error: "طلب إيقاف غير صالح." };
        const previous = vault.holds?.find(h => h.accountId === accountId);
        const effective = previous?.kind === "auth" ? "auth" : kind;
        const hold: SecurityHold = { accountId, kind: effective, since: Date.now(), until: effective === "rate" ? Date.now() + 15 * 60 * 1000 : null };
        vault.holds = [...(vault.holds ?? []).filter(h => h.accountId !== accountId), hold];
        await write(vault); return { ok: true, value: metadata(vault) };
    });
}
export async function review(event: IpcMainInvokeEvent, accountId: string): Promise<Result<Snapshot>> {
    return guarded(event, async () => {
        const vault = await read(), hold = vault.holds?.find(h => h.accountId === accountId);
        if (!hold || hold.kind !== "rate" || hold.until === null || Date.now() < hold.until) return { ok: false, error: "انتظر انتهاء مهلة المراجعة. مشاكل الدخول تحتاج تحديث التوكن بعد مراجعة الحساب في Discord." };
        vault.holds = vault.holds?.filter(h => h.accountId !== accountId);
        await write(vault); return { ok: true, value: metadata(vault) };
    });
}
export async function update(event: IpcMainInvokeEvent, profileId: string, patch: { flags?: Flags; random?: RandomOptions; }): Promise<Result<Snapshot>> {
    return guarded(event, async () => {
        const vault = await read(), profile = vault.profiles.find(p => p.id === profileId);
        if (!profile || !patch || typeof patch !== "object") return { ok: false, error: "الجلسة غير موجودة." };
        if (patch.flags) { const f = patch.flags; profile.flags = { mute: f.mute === true, deaf: f.deaf === true, camera: f.camera === true, stream: f.stream === true }; }
        if (patch.random) profile.random = normalizeRandom(patch.random);
        await write(vault); return { ok: true, value: metadata(vault) };
    });
}
export async function remove(event: IpcMainInvokeEvent, profileId: string): Promise<Result<Snapshot>> {
    return guarded(event, async () => {
        const vault = await read(); vault.profiles = vault.profiles.filter(p => p.id !== profileId);
        vault.accounts = vault.accounts.filter(a => vault.profiles.some(p => p.accountId === a.id));
        vault.holds = vault.holds?.filter(h => vault.accounts.some(a => a.id === h.accountId));
        await write(vault); return { ok: true, value: metadata(vault) };
    });
}

