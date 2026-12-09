/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export type Kind = "mute" | "deaf";
export type Scope = { account: string; guild: string; channel: string; mute: boolean; deaf: boolean; canMute: boolean; canDeaf: boolean };
type Env = { read(): Scope | undefined; patch(scope: Scope, kind: Kind, value: boolean): Promise<void>; now(): number };
export class Controller {
    enabled = false; busy = false; revision = 0; until = 0; message = "";
    pending?: { scope: Scope; kind: Kind; value: boolean };
    private epoch = 0;
    private timer?: ReturnType<typeof setTimeout>;
    private listeners = new Set<() => void>();
    constructor(private env: Env) {}
    subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
    snapshot = () => this.revision;
    private emit() { ++this.revision; for (const cb of this.listeners) cb(); }
    start() { this.enabled = true; ++this.epoch; this.emit(); }
    stop() { this.enabled = false; ++this.epoch; this.busy = false; this.pending = undefined; clearTimeout(this.timer); this.timer = undefined; this.message = ""; this.emit(); }
    sync() {
        if (!this.enabled) return;
        const s = this.env.read(), p = this.pending;
        if (p && (!s || s.account !== p.scope.account || s.guild !== p.scope.guild || s.channel !== p.scope.channel || s[p.kind] === p.value)) {
            this.pending = undefined; clearTimeout(this.timer); this.timer = undefined;
        }
        this.emit();
    }
    async toggle(kind: Kind) {
        if (!this.enabled || this.busy || this.pending) return;
        const s = this.env.read();
        if (!s || !(kind === "mute" ? s.canMute : s.canDeaf)) { this.message = "تحتاج اتصالًا صوتيًا وصلاحية " + (kind === "mute" ? "Mute Members" : "Deafen Members"); this.emit(); return; }
        if (this.env.now() < this.until) { this.message = "انتظر " + Math.ceil((this.until - this.env.now()) / 1000) + " ثانية قبل طلب آخر."; this.emit(); return; }
        const value = !s[kind], epoch = this.epoch;
        this.busy = true; this.message = ""; this.until = this.env.now() + 1500; this.emit();
        try {
            await this.env.patch(s, kind, value);
            if (!this.enabled || epoch !== this.epoch) return;
            const current = this.env.read();
            if (!current || current.account !== s.account || current.guild !== s.guild || current.channel !== s.channel) return;
            if (current[kind] !== value) {
                this.pending = { scope: s, kind, value };
                this.timer = setTimeout(() => {
                    this.timer = undefined; this.pending = undefined;
                    if (this.enabled && epoch === this.epoch) { this.message = "لم يصل تأكيد السيرفر. تحقق من حالتك قبل إعادة المحاولة."; this.emit(); }
                }, 8000);
            }
        } catch (error: any) {
            if (!this.enabled || epoch !== this.epoch) return;
            if (Number(error?.status) === 429) {
                const seconds = Number(error?.body?.retry_after);
                this.until = this.env.now() + (Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds * 1000) : 60000);
                this.message = "Discord طلب الانتظار قبل المحاولة التالية.";
            } else this.message = "رفض السيرفر الطلب أو تعذّر الاتصال. تحقق من صلاحياتك.";
        } finally { if (epoch === this.epoch) { this.busy = false; this.emit(); } }
    }
}
