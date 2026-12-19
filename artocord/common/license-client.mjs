/* SPDX-License-Identifier: GPL-3.0-or-later */
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { normalizeCode, openEnvelope, proofPacket, sha256, verifyLease } from './protocol.mjs';
export function serviceOrigin(value) {
    if (typeof value !== 'string' || value.length > 2048) throw Error('عنوان خادم التفعيل غير صالح.');
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1','[::1]','localhost'].includes(url.hostname)))) throw Error('استخدم عنوان HTTPS لخادم التفعيل، أو localhost للاختبار على جهازك.');
    return url.origin;
}
export function createIdentity(storage, secureStorage, device) {
    if (!secureStorage.isEncryptionAvailable()) throw Error('تعذر فتح التخزين المشفر على هذا الجهاز.');
    const saved = storage.read();
    if (saved?.privateKey && saved.device === device) {
        try { return { ...saved, privateKey: secureStorage.decryptString(Buffer.from(saved.privateKey, 'base64')) }; } catch { throw Error('التفعيل المحفوظ يخص جهازًا آخر أو تعذر فك تشفيره.'); }
    }
    const pair = generateKeyPairSync('ed25519');
    const value = { device, publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
    storage.write({ ...value, privateKey: secureStorage.encryptString(value.privateKey).toString('base64') });
    return value;
}
export class LicenseClient {
    constructor({ identity, publicKey, storage, secureStorage, fetch = globalThis.fetch, monotonic = () => performance.now() }) {
        Object.assign(this, { identity, publicKey, storage, secureStorage, fetch, monotonic }); this.lease = undefined; this.deadline = 0; this.inflight = undefined;
    }
    valid() { return !!this.lease && this.monotonic() < this.deadline; }
    clear() { this.envelope = undefined; this.lease = undefined; this.deadline = 0; }
    async json(origin, path, value) {
        let response,text;
        const unavailable=()=>Object.assign(Error('تعذّر الاتصال بخادم الاشتراك. حاول مرة ثانية.'),{transient:true});
        try {
            response=await this.fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),redirect:'error',signal:AbortSignal.timeout(15000)});
            text=await response.text();
        } catch(cause) {
            if(response&&!response.ok&&response.status!==429&&response.status<500)throw Error('تعذّر التحقق من الاشتراك.');
            throw unavailable();
        }
        if(response.status===429||response.status>=500)throw unavailable();
        if (text.length > 20000) throw Error('استجابة الخادم غير صالحة.');
        let data; try { data = JSON.parse(text); } catch { throw Error('تعذر التحقق من استجابة خادم التفعيل.'); }
        if (!response.ok) { const messages = { device_already_bound: 'هذا الرمز مفعّل على جهاز آخر.', license_expired: 'انتهى الاشتراك. أدخل رمزًا جديدًا.', license_unavailable: 'الرمز غير صالح أو تم إلغاء الاشتراك.', activation_required: 'أُعيد تعيين الجهاز. أدخل رمز التفعيل مجددًا.', rate_limited: 'محاولات كثيرة. انتظر دقيقة ثم جرّب.' }; throw Error(messages[data.error] || 'تعذر التحقق من التفعيل.'); }
        return data;
    }
    async activate(url, code) {
        const normalized = normalizeCode(code); if (!normalized) throw Error('رمز التفعيل غير صالح.');
        return this.execute(serviceOrigin(url), normalized, 'activate');
    }
    async refresh() {
        const saved = this.storage.read(); if (!saved?.license || !saved.server) throw Error('أدخل رمز التفعيل أولًا.');
        return this.execute(serviceOrigin(saved.server), saved.license, 'refresh');
    }
    async execute(origin, target, purpose) {
        if (this.inflight) throw Error('التحقق جارٍ بالفعل.');
        const started = this.monotonic();
        const job = (async () => {
            const d = this.identity;
            const clientNonce = randomBytes(32).toString('base64url');
            const challenge = await this.json(origin, '/v1/challenge', { device: d.device, publicKey: d.publicKey, purpose, clientNonce });
            if (challenge.clientNonce !== clientNonce || challenge.device !== d.device || challenge.publicKey !== d.publicKey || challenge.purpose !== purpose || typeof challenge.id !== 'string' || typeof challenge.nonce !== 'string') throw Error('تحدي التفعيل غير صالح.');
            const signature = sign(null, proofPacket(challenge, purpose === 'activate' ? sha256(target) : target), d.privateKey).toString('base64url');
            const envelope = await this.json(origin, '/v1/' + purpose, { challenge: challenge.id, signature, [purpose === 'activate' ? 'code' : 'license']: target });
            // Every process start requires a fresh server exchange; cached files cannot extend a lease.
            const signed = openEnvelope(envelope, this.publicKey);
            const lease = verifyLease(envelope, this.publicKey, { device: d.device, key: d.publicKey, nonce: clientNonce, now: signed.issuedAt });
            if (lease.challenge !== challenge.id) throw Error('استجابة التفعيل تخص طلبًا سابقًا.');
            const remaining = lease.validUntil - lease.issuedAt - (this.monotonic() - started);
            if (remaining <= 0) throw Error('انتهت مهلة التحقق. حاول مجددًا.');
            const saved = this.storage.read();
            // A verified refresh changes the in-memory lease, not the persisted identity.
            // Avoid turning a full disk into a subscription failure every minute.
            if (saved?.license !== lease.license || saved?.server !== origin) this.storage.write({ ...saved, license: lease.license, server: origin });
            this.envelope = envelope; this.lease = lease; this.deadline = this.monotonic() + remaining;
            return { expiresAt: lease.subscriptionExpiresAt, server: origin };
        })();
        this.inflight = job;
        try { return await job; } catch (e) {
            if(purpose!=='refresh'||!e?.transient||!this.valid())this.clear();
            throw e;
        } finally { this.inflight = undefined; }
    }
}
