/* SPDX-License-Identifier: GPL-3.0-or-later */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { verifyUpdate } from './protocol.mjs';
import { downloadVerified } from './download.mjs';

const busy = new Set(['checking', 'downloading', 'installing']);
export class UpdateManager {
    constructor({ version, publicKey, feed, directory, fetch = globalThis.fetch, launch, quit,
        notify = () => {}, download = downloadVerified, allowedOrigins = [], channel = 'stable' }) {
        Object.assign(this, { publicKey, feed, directory, fetch, launch, quit, notify, download, allowedOrigins, channel });
        this.value = { currentVersion: version, latestVersion: '', state: 'idle', progress: 0, notes: '', error: '', channel };
    }
    snapshot() { return { ...this.value }; }
    set(patch) { Object.assign(this.value, patch); this.notify(this.snapshot()); return this.snapshot(); }
    async discard() {
        const file = this.downloaded;
        this.downloaded = this.manifest = undefined;
        if (file) await unlink(file).catch(() => {});
    }
    async check({timeout=15000}={}) {
        if (busy.has(this.value.state)) return this.snapshot();
        this.set({ state: 'checking', error: '', latestVersion: '', notes: '', progress: 0 });
        try {
            await this.discard();
            const response = await this.fetch(this.feed, { redirect: 'error', signal: AbortSignal.timeout(timeout), cache: 'no-store' });
            if (response.status === 404) return this.set({ state: 'unpublished' });
            if (!response.ok) throw Error('تعذر الاتصال بخادم التحديث.');
            const text = await response.text();
            if (text.length > 100000) throw Error('استجابة التحديث غير صالحة.');
            const envelope = JSON.parse(text);
            const options = { allowCurrent: true, allowedOrigins: this.allowedOrigins, channel: this.channel };
            // A local repair can be ahead of its signed major release. Authenticate
            // the exact base release for display only. Never allow a rollback.
            const installed = this.value.currentVersion;
            if (/^\d+\.0\.[1-9]\d*$/.test(installed)) {
                const base = installed.split('.')[0] + '.0.0';
                const published = verifyUpdate(envelope, this.publicKey, base, options);
                if (published.version === base) return this.set({
                    state: 'current', latestVersion: installed, notes: ''
                });
            }
            const manifest = verifyUpdate(envelope, this.publicKey, installed, options);
            if (manifest.version === this.value.currentVersion) return this.set({
                state: 'current', latestVersion: manifest.version, notes: manifest.notes
            });
            this.manifest = manifest;
            return this.set({ state: 'available', latestVersion: manifest.version, notes: manifest.notes });
        } catch (error) { return this.set({ state: 'error', error: error.message }); }
    }
    async downloadUpdate() {
        if (this.value.state !== 'available' || !this.manifest) throw Error('تحقق من التحديثات أولًا.');
        this.set({ state: 'downloading', progress: 0, error: '' });
        try {
            this.downloaded = await this.download(this.manifest.asset, this.directory, {
                fetch: this.fetch, allowedOrigins: this.allowedOrigins, progress: progress => this.set({ progress })
            });
            return this.set({ state: 'ready', progress: 100 });
        } catch (error) {
            this.downloaded = undefined;
            return this.set({ state: 'error', error: error.message });
        }
    }
    async install() {
        if (this.value.state !== 'ready' || !this.manifest || !this.downloaded) throw Error('حمّل التحديث وتحقق منه أولًا.');
        // Reserve the operation before hashing: two clicks must never launch two installers.
        this.set({ state: 'installing', error: '' });
        let verified = false;
        try {
            const hash = createHash('sha256'); let size = 0;
            for await (const chunk of createReadStream(this.downloaded)) { size += chunk.length; hash.update(chunk); }
            if (size !== this.manifest.asset.size || hash.digest('hex') !== this.manifest.asset.sha256)
                throw Error('ملف التحديث تغير بعد تحميله. تحقق من التحديث وحمّله مجددًا.');
            verified = true;
            await this.launch(this.downloaded);
        } catch (error) {
            // A failed process launch can be retried without another 120 MB download.
            return this.set({ state: verified ? 'ready' : 'error', error: error.message });
        }
        this.quit();
        return this.snapshot();
    }
}
