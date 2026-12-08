/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { ACCOUNT_AUTOMATION_PAUSED, AUTOMATION_PAUSE_REASON, defaults, normalizeRandom, scope, voiceEndpoint } from "./shared";
import type { Flags, HealthNotice, Profile, RandomOptions, Result, Snapshot, Target } from "./shared";
import type { VoiceHandle, VoiceParameters } from "./voice";

export interface NativeAPI {
    load(): Promise<Result<Snapshot>>;
    add(input: { token?: string; accountId?: string; channelId: string; }): Promise<Result<Snapshot>>;
    credential(accountId: string): Promise<Result<{ id: string; token: string; }>>;
    update(id: string, patch: { flags?: Flags; random?: RandomOptions; }): Promise<Result<Snapshot>>;
    remove(id: string): Promise<Result<Snapshot>>;
    security?(accountId: string, kind: "auth" | "rate"): Promise<Result<Snapshot>>;
    review?(accountId: string): Promise<Result<Snapshot>>;
}
export interface Run {
    id: string; target: Target; flags: Flags; status: string; error: string; sessionId?: string;
    server?: { endpoint: string | null; token: string; }; voice?: VoiceHandle; streamKey?: string;
    randomTimer?: ReturnType<typeof setTimeout>; timeout?: ReturnType<typeof setTimeout>;
    pulse?: ReturnType<typeof setTimeout>; streamTimer?: ReturnType<typeof setTimeout>; streamPending?: boolean; generation: number; bound?: string; boundToken?: string; reconnecting?: boolean; startedAt?: number; voiceConnected?: boolean; voiceAttempts?: number; voiceRetry?: ReturnType<typeof setTimeout>; voiceStable?: ReturnType<typeof setTimeout>;
}
interface Environment { socket(url: string): WebSocket; voice(params: VoiceParameters): VoiceHandle; notify?(notice: HealthNotice): void; }
const gatewayURL = (url: string) => {
    const value = new URL(url);
    if (value.protocol !== "wss:" || !value.hostname.endsWith(".discord.gg") || value.username || value.password) throw Error("عنوان Gateway غير صالح.");
    value.search = "?v=10&encoding=json"; return value.href;
};
export class AFKManager {
    data: Snapshot = { accounts: [], profiles: [] };
    runs = new Map<string, Run>();
    errors = new Map<string, string>();
    logs: { at: number; text: string; }[] = [];
    listeners = new Set<() => void>();
    clients = new Map<string, AccountGateway>();
    commandAt = new Map<string, number>();
    identifyAt = new Map<string, number>();
    blockedUntil = new Map<string, number>();
    quiet = true;
    notices = new Map<string, number>();
    holdVersions = new Map<string, number>();
    notify(run: Run, message: string, kind: HealthNotice["kind"] = "stopped", code?: number) {
        const profile = this.data.profiles.find(p => p.id === run.id); if (!profile) return;
        const account = this.data.accounts.find(a => a.id === profile.accountId);
        const key = `${run.id}:${kind}:${code ?? message}`, now = Date.now();
        if (now - (this.notices.get(key) ?? -Infinity) < 60000) return;
        this.notices.set(key, now);
        if (this.notices.size > 240) this.notices.delete(this.notices.keys().next().value!);
        try { this.env.notify?.({ profileId: run.id, accountId: profile.accountId, accountName: account?.displayName ?? profile.accountId, roomName: run.target.name, message, kind, code, at: now }); } catch { /* Notification rendering must not restart a voice session. */ }
    }
    hold(accountId: string, kind: "auth" | "rate") {
        const since = Date.now(), previous = this.data.holds?.find(h => h.accountId === accountId);
        const effective = previous?.kind === "auth" ? "auth" : kind;
        const version = (this.holdVersions.get(accountId) ?? 0) + 1; this.holdVersions.set(accountId, version);
        this.data = { ...this.data, holds: [...(this.data.holds ?? []).filter(h => h.accountId !== accountId), { accountId, kind: effective, since, until: effective === "rate" ? since + 15 * 60 * 1000 : null }] };
        const revision = this.revision;
        void this.native.security?.(accountId, effective).then(result => {
            if (!result.ok) throw Error(result.error);
            if (this.enabled && this.revision === revision && this.holdVersions.get(accountId) === version) {
                const saved = result.value.holds?.find(h => h.accountId === accountId);
                const others = (this.data.holds ?? []).filter(h => h.accountId !== accountId);
                this.data = { ...this.data, holds: saved && this.data.accounts.some(a => a.id === accountId) ? [...others, saved] : others }; this.changed();
            }
        }).catch(() => { if (this.enabled && this.revision === revision) this.log("تعذر حفظ توقف الحساب؛ لا تعد تشغيله قبل مراجعة الحساب في Discord."); });
    }
    async review(accountId: string) {
        if (!this.native.review) throw Error("حدّث المثبت لمراجعة الحساب.");
        const revision = this.revision, data = this.result(await this.native.review(accountId));
        if (this.enabled && this.revision === revision) { this.data = data; this.changed(); }
    }
    setQuiet(value: boolean) {
        if (this.quiet === value) return;
        this.quiet = value;
        if (value) this.stopAll();
        else for (const run of this.runs.values()) this.schedule(run);
        this.changed();
    }
    enabled = false;
    revision = 0;
    native: NativeAPI; env: Environment;
    constructor(native: NativeAPI, env: Environment) { this.native = native; this.env = env; }
    changed() { this.listeners.forEach(fn => fn()); }
    log(text: string) { this.logs.unshift({ at: Date.now(), text }); this.logs = this.logs.slice(0, 80); this.changed(); }
    result<T>(response: Result<T>): T { if (!response.ok) throw Error(response.error + (response.retryAfter ? ` (${response.retryAfter} ثانية)` : "")); return response.value; }
    async start() { this.enabled = true; const revision = ++this.revision; const data = this.result(await this.native.load()); if (this.enabled && revision === this.revision) { this.data = data; this.changed(); } }
    stop() { this.enabled = false; ++this.revision; this.stopAll(); this.listeners.clear(); }
    stopAll() { for (const id of [...this.runs.keys()]) this.disconnect(id); for (const client of this.clients.values()) client.close(); this.clients.clear(); this.changed(); }
    profile(id: string) { const profile = this.data.profiles.find(p => p.id === id); if (!profile) throw Error("الجلسة غير موجودة."); return profile; }
    async add(input: Parameters<NativeAPI["add"]>[0]) { if (ACCOUNT_AUTOMATION_PAUSED) throw Error(AUTOMATION_PAUSE_REASON); const revision = this.revision; const data = this.result(await this.native.add(input)); if (this.enabled && revision === this.revision) { this.data = data; this.changed(); } }
    async remove(id: string) { this.disconnect(id); this.errors.delete(id); this.data = this.result(await this.native.remove(id)); this.changed(); }
    async connect(id: string) {
        if (ACCOUNT_AUTOMATION_PAUSED) throw Error(AUTOMATION_PAUSE_REASON);
        if (!this.enabled) throw Error("فعّل الإضافة أولًا.");
        const profile = this.profile(id);
        if (this.data.holds?.some(h => h.accountId === profile.accountId)) throw Error("الحساب متوقف للمراجعة. حدّث التوكن بعد معالجة مشكلة الدخول، أو راجع انتهاء مهلة الليمت من اللوحة.");
        if (this.runs.has(id)) return;
        this.assertSlot(profile.accountId, profile.target);
        if (Date.now() < (this.blockedUntil.get(profile.accountId) ?? 0)) throw Error("هذا الحساب متوقف مؤقتًا بعد رفض Discord. انتظر قبل إعادة المحاولة اليدوية.");
        this.errors.delete(id);
        const run: Run = { id, target: { ...profile.target }, flags: { ...defaults(), ...profile.flags }, status: "جاري الاتصال", error: "", generation: 0 };
        this.runs.set(id, run); this.changed();
        run.startedAt = Date.now();
        if (this.quiet) { run.flags.camera = false; run.flags.stream = false; }
        try {
            let client = this.clients.get(id);
            if (!client) { client = new AccountGateway(this, profile.accountId, id); this.clients.set(id, client); }
            run.timeout = setTimeout(() => this.fail(id, "لم يؤكد Discord الدخول خلال 30 ثانية. راجع صلاحيات الروم أو حالة مكالمة الخاص."), 30000);
            await client.ready();
            if (!this.enabled || this.runs.get(id) !== run) return;
            client.voice(run);
        } catch { this.fail(id, "تعذر بدء الحساب. راجع التوكن والاتصال أو أعد تسجيل الدخول العادي."); }
    }
    assertSlot(accountId: string, target: Target, ignore?: string) {
        if ([...this.runs.values()].some(run => run.id !== ignore && this.profile(run.id).accountId === accountId)) throw Error("جلسة واحدة فقط للحساب. أوقف الجلسة الحالية قبل فتح روم آخر.");
        for (const run of this.runs.values()) if (run.id !== ignore && this.profile(run.id).accountId === accountId && scope(run.target) === scope(target)) throw Error("توجد جلسة لهذا الحساب في السيرفر نفسه أو مكالمة خاصة أخرى. أوقفها أولًا.");
    }
    client(run: Run) { return this.clients.get(run.id); }
    disconnect(id: string, announce = true) {
        const run = this.runs.get(id); if (!run) return;
        const client = this.client(run); client?.cancelStream(run); this.cleanup(run); this.runs.delete(id);
        if (announce && client?.isReady) { if (run.streamKey) client.send(19, { stream_key: run.streamKey }); client.voice(run, true); }
        if (client) { client.close(); this.clients.delete(id); }
        this.changed();
    }
    cleanup(run: Run) {
        run.generation++; clearTimeout(run.voiceRetry); clearTimeout(run.voiceStable); run.voiceRetry = run.voiceStable = undefined; run.voiceConnected = false; clearTimeout(run.timeout); clearTimeout(run.randomTimer); clearTimeout(run.pulse); clearTimeout(run.streamTimer);
        run.timeout = run.randomTimer = run.pulse = run.streamTimer = undefined; run.streamPending = false;
        run.voice?.destroy(); run.voice = undefined;
        run.sessionId = undefined; run.server = undefined; run.bound = undefined;
    }
    fail(id: string, error: string, code?: number) { const run = this.runs.get(id); if (!run) return; this.notify(run, error, "stopped", code); this.errors.set(id, error); this.disconnect(id, false); this.log(error); }

    recoverVoice(run: Run, message: string) {
        if (!this.enabled || this.runs.get(run.id) !== run || run.voiceRetry) return;
        run.voiceAttempts = (run.voiceAttempts ?? 0) + 1;
        if (run.voiceAttempts > 2) { this.fail(run.id, "تعذّر استرجاع الصوت بعد خمس محاولات متباعدة. أعد التشغيل يدويًا."); return; }
        run.generation++; clearTimeout(run.timeout); clearTimeout(run.randomTimer); clearTimeout(run.voiceStable);
        run.timeout = run.randomTimer = run.voiceStable = undefined;
        run.voice?.destroy(); run.voice = undefined; run.bound = undefined; run.voiceConnected = false;
        run.reconnecting = true; run.status = "إعادة اتصال الصوت"; run.error = message;
        this.notify(run, message, "reconnecting");
        run.voiceRetry = setTimeout(() => {
            run.voiceRetry = undefined;
            if (!this.enabled || this.runs.get(run.id) !== run) return;
            const client = this.client(run);
            if (client?.isReady) { client.voice(run); this.bindVoice(run); }
            run.timeout ??= setTimeout(() => this.recoverVoice(run, "لم يكتمل استرجاع الصوت؛ ستتم إعادة المحاولة."), 30000);
        }, Math.min(30000, 2000 * 2 ** (run.voiceAttempts - 1)));
        this.changed();
    }
    async flags(id: string, patch: Partial<Flags>, save = true) {
        if (this.quiet && (patch.camera === true || patch.stream === true)) throw Error("الوضع الهادئ يوقف الفيك كام والشير. عطّله يدويًا لتشغيل هذه الخيارات.");
        const profile = this.profile(id), run = this.runs.get(id), flags = { ...(run?.flags ?? profile.flags), ...patch };
        if (save) this.data = this.result(await this.native.update(id, { flags }));
        if (run && this.runs.get(id) === run) {
            if (save) this.errors.delete(id);
            if (save && patch.stream !== undefined) { clearTimeout(run.pulse); run.pulse = undefined; }
            const streamChanged = run.flags.stream !== flags.stream;
            run.flags = flags;
            this.client(run)?.voice(run);
            if (streamChanged) this.stream(run);
        }
        this.changed();
    }
    stream(run: Run) {
        const client = this.client(run); if (!client?.isReady) return;
        if (run.flags.stream && !run.streamKey && !run.streamPending) {
            run.streamPending = true;
            client.send(18, { type: run.target.guildId ? "guild" : "call", guild_id: run.target.guildId, channel_id: run.target.channelId, preferred_region: null });
            run.streamTimer = setTimeout(() => {
                run.streamTimer = undefined; run.streamPending = false;
                if (this.runs.get(run.id) !== run) return;
                run.flags.stream = false;
                client.cancelStream(run);
                const error = "Discord لم يؤكد تشغيل فيك شير. رجعت حالة الزر للإيقاف بدل إظهار نجاح غير مؤكد.";
                this.errors.set(run.id, error); this.log(error);
            }, 30000);
        }
        if (run.flags.stream && run.streamKey) client.send(22, { stream_key: run.streamKey, paused: true });
        if (!run.flags.stream && run.streamKey) { client.send(19, { stream_key: run.streamKey }); run.streamKey = undefined; }
        if (!run.flags.stream) { clearTimeout(run.streamTimer); run.streamTimer = undefined; run.streamPending = false; client.cancelStream(run); }
    }
    async random(id: string, options: RandomOptions) {
        this.data = this.result(await this.native.update(id, { random: normalizeRandom(options) }));
        const run = this.runs.get(id); if (run) this.schedule(run); this.changed();
    }
    schedule(run: Run) {
        clearTimeout(run.randomTimer); run.randomTimer = undefined;
        const random = normalizeRandom(this.profile(run.id).random);
        if (this.quiet || !random.enabled || !random.actions.length || run.status !== "متصل") return;
        const generation = run.generation;
        run.randomTimer = setTimeout(async () => {
            if (this.runs.get(run.id) !== run || run.generation !== generation) return;
            try {
                const action = random.actions[Math.floor(Math.random() * random.actions.length)];
                if (action === "game") {
                    if (random.games.length) this.client(run)?.send(3, { since: null, status: "online", afk: false, activities: [{ name: random.games[Math.floor(Math.random() * random.games.length)], type: 0 }] });
                } else if (action === "room") {
                    const targets = this.data.profiles.filter(p => p.accountId === this.profile(run.id).accountId && random.rooms.includes(p.id) && p.target.channelId !== run.target.channelId);
                    if (targets.length) this.move(run, targets[Math.floor(Math.random() * targets.length)].target);
                } else if (action === "stream") {
                    if (!run.flags.stream) {
                        await this.flags(run.id, { stream: true }, false);
                        run.pulse = setTimeout(() => { run.pulse = undefined; if (this.runs.get(run.id) === run) void this.flags(run.id, { stream: false }, false).catch(() => {}); }, 8000);
                    }
                } else await this.flags(run.id, { [action]: !run.flags[action as keyof Flags] }, false);
                this.log("تم تنفيذ نشاط عشوائي من الخيارات المحددة.");
            } catch { this.log("تعذر تنفيذ النشاط العشوائي؛ لم نكرر الطلب."); }
            if (this.runs.get(run.id) === run) this.schedule(run);
        }, (random.minSeconds + Math.random() * (random.maxSeconds - random.minSeconds)) * 1000);
    }
    move(run: Run, target: Target) {
        this.assertSlot(this.profile(run.id).accountId, target, run.id);
        const client = this.client(run); if (!client?.isReady) throw Error("الحساب غير متصل.");
        client.cancelStream(run);
        if (run.streamKey) client.send(19, { stream_key: run.streamKey });
        this.cleanup(run); client.voice(run, true); run.streamKey = undefined;
        run.target = { ...target }; run.status = "جاري نقل الروم"; client.voice(run);
        run.timeout = setTimeout(() => this.fail(run.id, "لم يؤكد Discord النقل للروم المحدد."), 30000); this.changed();
    }
    acceptedMove(run: Run, _channelId: string, _sessionId: string) {
        this.fail(run.id, "نُقل الحساب إلى روم آخر. توقفت جلسة AFK والعودة التلقائية؛ راجع الحساب ثم ارجع للروم المحفوظ يدويًا.");
    }
    bindVoice(run: Run) {
        if (!run.sessionId || !run.server || !run.server.endpoint) return;
        const bound = JSON.stringify([run.sessionId, run.server.endpoint, run.server.token]);
        if (run.bound === bound) return;
        try {
            if (!run.voice) {
                const generation = run.generation;
                run.voice = this.env.voice({ userId: this.profile(run.id).accountId, sessionId: run.sessionId, target: run.target,
                    state: state => {
                        if (this.runs.get(run.id) !== run || run.generation !== generation) return;
                        if (state === "RTC_CONNECTED") { run.voiceConnected = true; clearTimeout(run.voiceRetry); run.voiceRetry = undefined; clearTimeout(run.voiceStable); run.voiceStable = setTimeout(() => { if (this.runs.get(run.id) === run) run.voiceAttempts = 0; }, 60000); if (run.reconnecting) { run.reconnecting = false; this.notify(run, "عاد الاتصال الصوتي بعد استئناف الجلسة.", "recovered"); } clearTimeout(run.timeout); run.timeout = undefined; run.status = "متصل"; run.error = ""; this.schedule(run); if (run.flags.stream) this.stream(run); }
                        else { run.voiceConnected = false; run.status = "اتصال الصوت: " + state; clearTimeout(run.randomTimer); run.timeout ??= setTimeout(() => this.recoverVoice(run, "انقطع اتصال الصوت؛ جارٍ استرجاعه."), 30000); }
                        this.changed();
                    }, failed: (message, code) => {
                        if (this.runs.get(run.id) !== run || run.generation !== generation) return;
                        if (code === 4021) this.client(run)?.fatal(message, code);
                        else if (code == null || code < 4000 || code === 4000) this.recoverVoice(run, message);
                        else this.fail(run.id, message, code);
                    } });
            }
            run.voice.connect(run.server.endpoint, run.server.token);
            run.bound = bound;
            run.boundToken = run.server.token;
        } catch { this.fail(run.id, "تعذر تجهيز اتصال DAVE المعزول. لم نشغل المايك أو الكاميرا."); }
    }
}

class AccountGateway {
    socket?: WebSocket; isReady = false; closed = false; seq: number | null = null; sessionId?: string; resumeURL = "wss://gateway.discord.gg/";
    token = ""; heartbeat?: ReturnType<typeof setInterval>; retry?: ReturnType<typeof setTimeout>; drain?: ReturnType<typeof setTimeout>;
    handshake?: ReturnType<typeof setTimeout>; stable?: ReturnType<typeof setTimeout>; auth?: ReturnType<typeof setTimeout>; pending: { op: number; d: any; }[] = []; attempts = 0; ack = true; helloReceived = false;
    resolve?: () => void; reject?: (error: Error) => void; initializing?: Promise<void>;
    manager: AFKManager; accountId: string; profileId: string;
    constructor(manager: AFKManager, accountId: string, profileId: string) { this.manager = manager; this.accountId = accountId; this.profileId = profileId; }
    ready(): Promise<void> {
        if (this.isReady) return Promise.resolve();
        if (this.initializing) return this.initializing;
        this.initializing = new Promise<void>((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
        const revision = this.manager.revision;
        void this.manager.native.credential(this.accountId).then(result => {
            if (this.closed || !this.manager.enabled || this.manager.revision !== revision) return;
            if (!result.ok || result.value.id !== this.accountId) return this.fatal("تعذّر قراءة بيانات الحساب المحلية؛ لم يرفض Discord التوكن. راجع التخزين المحلي.");
            this.token = result.value.token; this.open();
        }).catch(() => this.fatal("تعذر فتح الحساب المشفر."));
        return this.initializing;
    }
    open() {
        if (this.closed) return;
        this.helloReceived = false;
        const socket = this.socket = this.manager.env.socket(gatewayURL(this.resumeURL));
        this.handshake = setTimeout(() => { if (this.socket === socket && !this.isReady) socket.close(4000); }, 30000);
        socket.onmessage = event => { if (this.closed || this.socket !== socket || typeof event.data !== "string" || event.data.length > 10 * 1024 * 1024) return; try { this.packet(JSON.parse(event.data)); } catch { this.fatal("وصل رد اتصال غير متوقع. توقفت الجلسة."); } };
        socket.onclose = event => { if (this.closed || this.socket !== socket) return; this.isReady = false; clearInterval(this.heartbeat); clearTimeout(this.drain); clearTimeout(this.stable); clearTimeout(this.auth); clearTimeout(this.handshake); this.handshake = undefined; this.drain = this.auth = undefined; this.pending = [];
            if ([4004, 4008, 4010, 4011, 4012, 4013, 4014].includes(event.code)) return this.fatal(event.code === 4008 ? "Discord فرض حد طلبات. توقفت الجلسات؛ أعد تشغيلها يدويًا لاحقًا." : "Discord رفض اتصال الحساب. راجع تسجيل الدخول والصلاحيات.", event.code);
            if (![1000,1001,1006,1011,1012,1013,4000].includes(event.code)) return this.fatal("أغلق Discord الاتصال برفض صريح. راجع الحساب قبل إعادة تشغيله.", event.code);
            if (!this.sessionId || this.seq == null) return this.fatal("انقطع الاتصال قبل إنشاء جلسة. توقف التافيك بدون إعادة تسجيل الدخول.", event.code);
            if (++this.attempts > 2) return this.fatal("تعذر استرجاع اتصال الحساب بعد خمس محاولات متباعدة.", event.code);
            for (const run of this.owned()) {
                clearTimeout(run.timeout); clearTimeout(run.randomTimer); run.timeout = run.randomTimer = undefined;
                run.reconnecting = true; run.status = "إعادة اتصال الحساب";
                this.manager.notify(run, "انقطع الاتصال مؤقتًا؛ جارٍ استئناف الجلسة.", "reconnecting", event.code);
            }
            clearTimeout(this.retry);
            this.retry = setTimeout(() => { this.retry = undefined; if (!this.closed && this.manager.enabled && this.owned().length) this.open(); }, Math.min(30000,2000*2**(this.attempts-1)));
            this.manager.changed();
        };
        socket.onerror = () => { /* onclose owns recovery; no raw event/credential logging. */ };
    }
    owned() { const run = this.manager.runs.get(this.profileId); return run ? [run] : []; }
    raw(op: number, d: any) { if (!this.closed && this.socket?.readyState === 1) this.socket.send(JSON.stringify({ op, d })); }
    send(op: number, d: any) {
        if (!this.isReady || this.closed) return;
        if (this.pending.length >= 20) return this.fatal("تراكمت أوامر الحساب. توقفت الجلسات لتجنب تكرار الطلبات.");
        if (op === 4 || op === 3) this.pending = this.pending.filter(p => !(p.op === op && (op === 3 || p.d.guild_id === d.guild_id)));
        this.pending.push({ op, d }); this.flush();
    }
    flush() {
        if (this.closed || !this.isReady || this.drain || !this.pending.length) return;
        const now = Date.now(), slot = Math.max(now, this.manager.commandAt.get(this.accountId) ?? 0);
        this.manager.commandAt.set(this.accountId, slot + 2000);
        this.drain = setTimeout(() => { this.drain = undefined; const packet = this.pending.shift(); if (packet && this.isReady) this.raw(packet.op, packet.d); this.flush(); }, slot - now);
    }
    voice(run: Run, leave = false) { this.send(4, { guild_id: run.target.guildId, channel_id: leave ? null : run.target.channelId, self_mute: run.flags.mute, self_deaf: run.flags.deaf, self_video: leave ? false : run.flags.camera }); }
    cancelStream(run: Run) { this.pending = this.pending.filter(p => !(p.op === 18 && p.d.channel_id === run.target.channelId)); }
    packet(packet: any) {
        if (packet.s != null) this.seq = packet.s;
        if (packet.op === 10) {
            if (this.helloReceived) return this.fatal("وصل بدء اتصال مكرر؛ توقفت الجلسة بدون إعادة تسجيل الدخول.");
            this.helloReceived = true;
            const interval = Number(packet.d?.heartbeat_interval);
            if (!Number.isFinite(interval) || interval < 1000 || interval > 300000) return this.fatal("فاصل نبض الاتصال غير صالح.");
            clearInterval(this.heartbeat); this.ack = true;
            this.heartbeat = setInterval(() => { if (!this.ack) { this.socket?.close(4000); return; } this.ack = false; this.raw(1, this.seq); }, interval);
            const now = Date.now(), slot = this.sessionId ? now : Math.max(now, this.manager.identifyAt.get(this.accountId) ?? 0);
            if (slot - now > 20000) return this.fatal("تراكمت محاولات الدخول لهذا الحساب. انتظر ثم أعد التشغيل يدويًا.");
            if (!this.sessionId) {
                this.manager.identifyAt.set(this.accountId, slot + 60000);
                this.manager.blockedUntil.set(this.accountId, slot + 60000);
            }
            this.auth = setTimeout(() => {
                this.auth = undefined;
                if (this.sessionId) this.raw(6, { token: this.token, session_id: this.sessionId, seq: this.seq });
                else this.raw(2, { token: this.token, properties: { os: "Windows", browser: "Discord Client", device: "" }, compress: false, presence: { status: "online", since: null, activities: [], afk: false } });
            }, slot - now);
            return;
        }
        if (packet.op === 11) { this.ack = true; return; }
        if (packet.op === 1) { this.raw(1, this.seq); return; }
        if (packet.op === 7) { this.socket?.close(4000); return; }
        if (packet.op === 9) {
            if (!packet.d) return this.fatal("انتهت جلسة Discord ولا يمكن استئنافها. توقف التافيك؛ هذا وحده لا يعني أن التوكن تغير.", 4009);
            this.socket?.close(4000); return;
        }
        if (packet.op !== 0) return;
        const d = packet.d;
        if (packet.t === "READY") {
            if (d?.user?.id !== this.accountId || typeof d.session_id !== "string") return this.fatal("هوية جلسة Discord لا تطابق الحساب المحدد.");
            this.sessionId = d.session_id;
            if (d.resume_gateway_url) this.resumeURL = gatewayURL(d.resume_gateway_url);
            this.joined(); return;
        }
        if (packet.t === "RESUMED") { this.joined(); return; }
        if (packet.t === "VOICE_STATE_UPDATE" && d?.user_id === this.accountId) {
            const candidates = this.owned().filter(run => d.guild_id ? run.target.guildId === d.guild_id : run.target.guildId === null);
            for (const run of candidates) {
                if (d.channel_id === null && run.reconnecting) { this.manager.recoverVoice(run, "جارٍ استعادة الروم بعد انقطاع الاتصال."); continue; }
                if (d.channel_id === null) { this.manager.fail(run.id, "فُصل الحساب من الصوت. توقفت العودة التلقائية؛ راجع الحساب ثم استخدم تشغيل AFK للرجوع يدويًا."); continue; }
                if (d.channel_id !== run.target.channelId) {
                    if (typeof d.channel_id === "string" && /^\d{17,20}$/.test(d.channel_id) && typeof d.session_id === "string") this.manager.acceptedMove(run, d.channel_id, d.session_id);
                    continue;
                }
                if (typeof d.session_id !== "string") continue;
                if (run.sessionId && run.sessionId !== d.session_id) { run.generation++; clearTimeout(run.randomTimer); run.randomTimer = undefined; run.voice?.destroy(); run.voice = undefined; run.bound = undefined; }
                run.sessionId = d.session_id; this.manager.bindVoice(run);
                if (typeof d.self_mute === "boolean") run.flags.mute = d.self_mute;
                if (typeof d.self_deaf === "boolean") run.flags.deaf = d.self_deaf;
                if (typeof d.self_video === "boolean") run.flags.camera = d.self_video;
                this.manager.changed();
            }
        }
        if (packet.t === "VOICE_SERVER_UPDATE") {
            for (const run of this.owned()) {
                const matches = run.target.guildId ? d?.guild_id === run.target.guildId : (d?.channel_id ?? d?.guild_id) === run.target.channelId;
                if (!matches) continue;
                if (typeof d.token !== "string" || (d.endpoint !== null && !voiceEndpoint(d.endpoint))) { this.manager.fail(run.id, "عنوان اتصال الصوت الذي أعاده Discord غير صالح."); continue; }
                if (d.endpoint === null) { run.server = undefined; this.manager.recoverVoice(run, "خادم الصوت غير متاح مؤقتًا؛ انتظار بيانات الاتصال الجديدة."); continue; }
                if (run.bound && (run.server?.token !== d.token || run.server?.endpoint !== d.endpoint)) {
                    run.generation++; run.voice?.destroy(); run.voice = undefined; run.bound = undefined; run.voiceConnected = false;
                }
                run.server = { endpoint: d.endpoint, token: d.token };
                this.manager.bindVoice(run);
            }
        }
        if (packet.t === "STREAM_CREATE" && typeof d?.stream_key === "string") {
            for (const run of this.owned()) {
                const parts = d.stream_key.split(":");
                if (parts.at(-1) !== this.accountId || !parts.includes(run.target.channelId)) continue;
                run.streamKey = d.stream_key;
                clearTimeout(run.streamTimer); run.streamTimer = undefined; run.streamPending = false;
                // Fake share announces a paused stream, without capturing desktop/audio/video.
                this.send(run.flags.stream ? 22 : 19, run.flags.stream ? { stream_key: run.streamKey, paused: true } : { stream_key: run.streamKey });
                if (!run.flags.stream) run.streamKey = undefined;
            }
        }
        if (packet.t === "STREAM_DELETE") for (const run of this.owned()) if (run.streamKey === d?.stream_key) { run.streamKey = undefined; run.flags.stream = false; this.manager.changed(); }
    }
    joined() {
        const reconnect = this.isReady === false && this.resolve === undefined;
        this.isReady = true; clearTimeout(this.handshake); this.handshake = undefined; clearTimeout(this.stable); this.stable = setTimeout(() => { this.attempts = 0; }, 60000);
        this.resolve?.(); this.resolve = this.reject = undefined;
        if (reconnect) for (const run of this.owned()) {
            this.voice(run);
            if (run.voiceConnected) { run.reconnecting = false; run.status = "متصل"; run.error = ""; this.manager.schedule(run); this.manager.notify(run, "عاد اتصال الحساب واستمرت الجلسة الصوتية.", "recovered"); }
            else { this.manager.bindVoice(run); run.timeout ??= setTimeout(() => this.manager.recoverVoice(run, "لم يتم تأكيد استعادة الصوت بعد رجوع الحساب."), 30000); }
        }
        this.flush();
    }
    fatal(message: string, code?: number) {
        this.reject?.(Error(message)); this.reject = this.resolve = undefined;
        const ids = [...this.manager.runs.values()].filter(run => this.manager.profile(run.id).accountId === this.accountId).map(run => run.id);
        if ([4004, 4008, 4021].includes(code ?? 0)) this.manager.hold(this.accountId, code === 4008 || code === 4021 ? "rate" : "auth");
        this.manager.blockedUntil.set(this.accountId, Date.now() + 60000); this.close();
        for (const id of ids) { const run = this.manager.runs.get(id); if (run) this.manager.notify(run, message, "stopped", code); this.manager.errors.set(id, message); this.manager.disconnect(id); }
        this.manager.log(message);
    }
    close() {
        if (this.closed) return; this.closed = true; this.isReady = false;
        clearInterval(this.heartbeat); clearTimeout(this.retry); clearTimeout(this.drain); clearTimeout(this.stable); clearTimeout(this.auth); clearTimeout(this.handshake);
        this.pending = []; this.socket?.close(1000); this.socket = undefined; this.token = ""; this.sessionId = undefined;
        this.reject?.(Error("تم إيقاف الحساب.")); this.reject = this.resolve = undefined;
    }
}

