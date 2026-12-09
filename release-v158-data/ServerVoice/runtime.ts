/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export type Kind = "mute" | "deaf";
export interface Connection {
    userId: string; context: string; mediaEngineConnectionId: string; destroyed?: boolean;
    setSelfMute(value: boolean): void; setSelfDeaf(value: boolean): void;
    getSelfMute(): boolean; getSelfDeaf(): boolean;
    setLocalMute?(userId: string, value: boolean): void;
}
export interface Scope { account: string; guild: string; channel: string; }
export interface Snapshot extends Scope {
    canMute: boolean; canDeaf: boolean; serverMute: boolean; serverDeaf: boolean;
    selfMute: boolean; selfDeaf: boolean; inputBlocked: boolean; voiceActivity: boolean;
    connected: boolean; connection?: Connection;
    playback?: { id: string; muted: boolean; }[];
}
export interface Environment {
    read(): Snapshot | undefined;
    patch(scope: Scope, body: { mute?: boolean; deaf?: boolean; }): Promise<void>;
    notice(message: string): void;
}
export interface Mode {
    requested: boolean; accepted: boolean; owned: boolean;
    phase: "idle" | "requesting" | "waiting" | "active" | "error";
    message: string; scope?: Scope; deadline?: ReturnType<typeof setTimeout>;
    confirmed?: boolean;
}
const empty = (): Mode => ({ requested: false, accepted: false, owned: false, phase: "idle", message: "" });
const same = (a: Scope | undefined, b: Scope | undefined) => !!a && !!b && a.account === b.account && a.guild === b.guild && a.channel === b.channel;
const allowed = (kind: Kind, s: Snapshot) => kind === "mute" ? s.canMute : s.canDeaf;
const remote = (kind: Kind, s: Snapshot) => kind === "mute" ? s.serverMute : s.serverDeaf;
export class ServerVoiceExperiment {
    modes: Record<Kind, Mode> = { mute: empty(), deaf: empty() };
    enabled = false; busy = false; revision = 0; notBefore = 0;
    listeners = new Set<() => void>();
    private epoch = 0;
    private pending?: Promise<void>;
    private binding?: { connection: Connection; scope: Snapshot; restore: (() => void)[]; mute: (value: boolean) => void; deaf: (value: boolean) => void; };
    private env: Environment;
    constructor(env: Environment) { this.env = env; }
    subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
    version = () => this.revision;
    private changed() { this.revision++; for (const fn of this.listeners) fn(); }
    start() { this.enabled = true; ++this.epoch; this.modes = { mute: empty(), deaf: empty() }; this.changed(); }
    private capable(s: Snapshot) {
        const c = s.connection;
        return s.connected && s.voiceActivity && !!c && !c.destroyed && c.context === "default" && c.userId === s.account
            && typeof c.setSelfMute === "function" && typeof c.setSelfDeaf === "function" && typeof c.getSelfMute === "function" && typeof c.getSelfDeaf === "function";
    }
    private active(kind: Kind, s: Snapshot) {
        const m = this.modes[kind];
        return this.enabled && m.requested && m.accepted && same(m.scope, s) && allowed(kind, s) && remote(kind, s) && this.capable(s);
    }
    private target(s: Snapshot, experiment = true) {
        const mute = experiment && this.active("mute", s), deaf = experiment && this.active("deaf", s);
        return { mute: s.selfMute || s.selfDeaf || s.inputBlocked || (s.serverMute && !mute) || (s.serverDeaf && !deaf), deaf: s.selfDeaf || (s.serverDeaf && !deaf) };
    }
    private release() {
        const b = this.binding; if (!b) return;
        this.binding = undefined;
        for (const restore of b.restore) restore();
        if (!b.connection.destroyed && b.connection.userId === b.scope.account) {
            const current = this.env.read(), s = current?.account === b.scope.account && current.connection === b.connection ? current : b.scope;
            const target = this.target(s, false);
            try { b.deaf.call(b.connection, target.deaf); b.mute.call(b.connection, target.mute); } catch { /* A destroyed transport cannot be repaired by creating another session. */ }
        }
    }
    private attach(s: Snapshot) {
        const connection = s.connection!;
        if (this.binding?.connection === connection) { this.binding.scope = s; return; }
        this.release();
        const restore: (() => void)[] = [], mute = connection.setSelfMute, deaf = connection.setSelfDeaf;
        try {
            for (const name of ["setSelfMute", "setSelfDeaf"] as const) {
                const descriptor = Object.getOwnPropertyDescriptor(connection, name), original = connection[name];
                const controller = this;
                const wrapper = function (this: Connection, value: boolean) {
                    const current = controller.env.read();
                    const valid = current?.connection === this && same(current, s) && controller.capable(current);
                    const anyActive = valid && (controller.active("mute", current) || controller.active("deaf", current));
                    return original.call(this, anyActive ? controller.target(current)[name === "setSelfMute" ? "mute" : "deaf"] : value);
                };
                connection[name] = wrapper;
                if (connection[name] !== wrapper) throw Error("bridge");
                restore.push(() => { if (connection[name] === wrapper) { if (descriptor) Object.defineProperty(connection, name, descriptor); else delete (connection as any)[name]; } });
            }
            if (typeof connection.setLocalMute === "function") {
                const descriptor = Object.getOwnPropertyDescriptor(connection, "setLocalMute"), original = connection.setLocalMute, controller = this;
                const wrapper = function (this: Connection, id: string, value: boolean) {
                    const current = controller.env.read();
                    const peer = current?.connection === this && same(current, s) && controller.active("deaf", current) && !controller.target(current).deaf ? current.playback?.find(p => p.id === id) : undefined;
                    return original.call(this, id, peer ? peer.muted : value);
                };
                connection.setLocalMute = wrapper;
                restore.push(() => { if (connection.setLocalMute === wrapper) { if (descriptor) Object.defineProperty(connection, "setLocalMute", descriptor); else delete connection.setLocalMute; } });
            }
            this.binding = { connection, scope: s, restore, mute, deaf };
        } catch (error) { for (const undo of restore.reverse()) undo(); throw error; }
    }
    private fail(mode: Mode, message: string) {
        mode.requested = false; mode.accepted = false; mode.phase = "error"; mode.message = message;
        clearTimeout(mode.deadline); mode.deadline = undefined;
    }
    sync() {
        if (!this.enabled) return;
        const before = JSON.stringify(Object.values(this.modes).map(m => [m.requested, m.accepted, m.owned, m.phase, m.message]));
        const s = this.env.read();
        for (const kind of ["mute", "deaf"] as const) {
            const m = this.modes[kind]; if (!m.scope || (!m.requested && !m.owned)) continue;
            if (s?.account && s.account !== m.scope.account) { this.fail(m, "تغير الحساب؛ انتهت الاستعادة المحلية. حالة السيرفر القديمة تحتاج إلغاءها من حسابها."); m.owned = false; continue; }
            if (!same(s, m.scope)) { this.fail(m, "تغير الروم أو انقطع الاتصال. ألغِ حالة السيرفر الحمراء من نفس السيرفر عند عودتك."); continue; }
            if (!allowed(kind, s!)) { this.fail(m, "انتهت صلاحية التحكم؛ عاد الصوت لاحترام حالة السيرفر."); continue; }
            if (!s!.voiceActivity) { this.fail(m, "الوضع التجريبي لا يدعم Push to Talk؛ احترمت كتم الميكروفون الطبيعي."); continue; }
            if (!m.accepted) continue;
            if (m.requested && remote(kind, s!)) {
                m.confirmed = true;
                clearTimeout(m.deadline); m.deadline = undefined;
                m.phase = this.capable(s!) ? "active" : "waiting";
                m.message = m.phase === "active" ? "حالة السيرفر مفعّلة، واستعادة الصوت المحلي تعمل؛ الطرف الثاني يحتاج التحقق." : "بانتظار اتصال الصوت الحالي؛ لا توجد محاولة تسجيل دخول جديدة.";
            } else if (!m.requested && !remote(kind, s!)) { m.owned = false; m.phase = "idle"; m.message = ""; clearTimeout(m.deadline); m.deadline = undefined; }
            else if (m.requested && m.confirmed && !remote(kind, s!)) { this.fail(m, "أُلغي الميوت/الدفن من السيرفر؛ لم أُعد تفعيله تلقائيًا."); m.owned = false; }
        }
        try {
            const active = s && (this.active("mute", s) || this.active("deaf", s));
            if (active) {
                this.attach(s!); const b = this.binding!, target = this.target(s!);
                if (b.connection.getSelfDeaf() !== target.deaf) b.deaf.call(b.connection, target.deaf);
                if (b.connection.getSelfMute() !== target.mute) b.mute.call(b.connection, target.mute);
                if (this.active("deaf", s!) && !target.deaf) for (const peer of s!.playback ?? []) b.connection.setLocalMute?.(peer.id, peer.muted);
                if (b.connection.getSelfDeaf() !== target.deaf || b.connection.getSelfMute() !== target.mute) throw Error("local-state");
            } else if (!this.busy) this.release();
        } catch { for (const m of Object.values(this.modes)) if (m.requested) this.fail(m, "لم يؤكد محرك الصوت الاستعادة المحلية؛ أوقف الزر لإلغاء حالة السيرفر."); this.release(); }
        const after = JSON.stringify(Object.values(this.modes).map(m => [m.requested, m.accepted, m.owned, m.phase, m.message]));
        if (after !== before) this.changed();
    }
    private deadline(m: Mode) {
        clearTimeout(m.deadline);
        m.deadline = setTimeout(() => { m.deadline = undefined; if (!this.enabled || !Object.values(this.modes).includes(m) || m.phase === "active" || m.phase === "idle") return; this.fail(m, "لم يصل تأكيد حالة السيرفر خلال 8 ثوانٍ. ألغِ الزر وتحقق من اتصالك؛ لا توجد إعادة محاولات تلقائية."); this.release(); this.changed(); }, 8000);
    }
    async toggle(kind: Kind) {
        if (!this.enabled || this.busy) return;
        const m = this.modes[kind], s = this.env.read(), off = m.requested || m.owned;
        if (!s || !allowed(kind, s)) { m.message = "يلزم اتصال صوتي في سيرفر وصلاحية " + (kind === "mute" ? "Mute Members" : "Deafen Members") + "."; m.phase = "error"; this.changed(); return; }
        if (Date.now() < this.notBefore) { m.message = "انتظر " + Math.ceil((this.notBefore - Date.now()) / 1000) + " ثانية قبل طلب آخر."; this.changed(); return; }
        if (off && m.scope && (s.account !== m.scope.account || s.guild !== m.scope.guild)) { m.message = "ألغِ الحالة من حسابها وفي نفس السيرفر أولًا."; this.changed(); return; }
        if (!off && !this.capable(s)) { m.phase = "error"; m.message = "تعذر تحديد اتصالك الصوتي الحالي، أو تستخدم Push to Talk. لم أغيّر حالة السيرفر."; this.changed(); return; }
        if (!off && kind === "deaf" && typeof s.connection?.setLocalMute !== "function") { m.phase = "error"; m.message = "محرك الصوت لا يدعم مسار استعادة الاستماع الحالي. لم أغيّر حالة السيرفر."; this.changed(); return; }
        if (!off) { try { this.attach(s); } catch { m.phase = "error"; m.message = "محرك الصوت لا يقبل الاستعادة؛ لم أرسل طلب ميوت أو دفن."; this.changed(); return; } }
        const epoch = this.epoch;
        this.busy = true; m.requested = !off; m.accepted = false; m.confirmed = false; m.scope = { account: s.account, guild: s.guild, channel: s.channel }; m.phase = "requesting"; m.message = off ? "جارٍ إلغاء الحالة التي فعّلها الزر…" : "جارٍ طلب حالة السيرفر…"; this.changed();
        const needsWrite = off ? m.owned : !remote(kind, s);
        const task = (async () => {
            try {
                if (needsWrite) { this.notBefore = Date.now() + 2000; await this.env.patch(s, { [kind]: !off }); if (!off) m.owned = true; }
                if (!this.enabled || epoch !== this.epoch) return;
                m.accepted = true; m.phase = "waiting"; m.message = "بانتظار تأكيد حالة السيرفر…";
                // An off operation must not clear a server state that predated this experiment.
                if (off && !needsWrite) { m.phase = "idle"; m.message = ""; }
                this.sync();
                if (m.phase === "waiting") this.deadline(m);
            } catch (error: any) {
                const status = Number(error?.status), seconds = Number(error?.body?.retry_after ?? error?.retryAfter);
                if (status === 429) this.notBefore = Math.max(this.notBefore, Date.now() + (Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds * 1000) : 60000));
                if (!this.enabled || epoch !== this.epoch) return;
                this.fail(m, status === 429 ? "Discord طلب الانتظار. لا توجد إعادة تلقائية؛ جرّب بعد المهلة." : status === 401 || status === 403 ? "رفض Discord الطلب أو الصلاحية. توقفت دون إعادة تسجيل دخول أو تكرار الطلب." : "تعذر تعديل الحالة. تحقق من حالة السيرفر الظاهرة قبل المحاولة مجددًا.");
                this.release();
            } finally { this.busy = false; if (this.enabled && epoch === this.epoch) { this.sync(); this.changed(); } }
        })();
        this.pending = task; try { await task; } finally { if (this.pending === task) this.pending = undefined; }
    }
    async stop() {
        this.enabled = false; ++this.epoch;
        const modes = Object.entries(this.modes) as [Kind, Mode][];
        for (const [, m] of modes) { m.requested = false; clearTimeout(m.deadline); m.deadline = undefined; }
        this.release(); this.changed(); await this.pending;
        const s = this.env.read(), body: { mute?: boolean; deaf?: boolean; } = {};
        for (const [kind, m] of modes) if (m.owned && s && m.scope?.account === s.account && m.scope.guild === s.guild && allowed(kind, s)) body[kind] = false;
        if (Object.keys(body).length && s) {
            if (Date.now() < this.notBefore) this.env.notice("انتهت استعادة الصوت المحلي. ألغِ حالة السيرفر الحمراء يدويًا؛ توجد مهلة قبل طلب آخر.");
            else try { await this.env.patch(s, body); } catch { this.env.notice("انتهت استعادة الصوت المحلي، وتعذر إلغاء حالة السيرفر. ألغِها من قائمة حسابك في الروم."); }
        }
        this.busy = false; this.modes = { mute: empty(), deaf: empty() }; this.changed();
    }
}


