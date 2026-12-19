/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConfig } from '../server/setup.mjs';
import { UpdateManager } from '../common/update-manager.mjs';
import { APP_ID, sha256, signedEnvelope, verifyUpdate } from '../common/protocol.mjs';

function fixture() {
    const { config } = createConfig(), directory = mkdtempSync(join(tmpdir(), 'artocord-updater-'));
    const bytes = Buffer.alloc(2048, 8), states = [], launches = [];
    let quits = 0, offer = {
        app: APP_ID, v: 1, version: '161.0.0', notes: 'New release',
        asset: { url: 'https://github.com/Mc5mr/EquicordPrivatee/releases/download/artocord-v161/artocord-Setup-161.0.0.exe',
            size: bytes.length, sha256: sha256(bytes) }
    }, feedStatus = 200, failLaunch = false;
    const update = new UpdateManager({
        version: '160.0.0', publicKey: config.updatePublicKey, feed: 'https://feed.example/stable.json', directory,
        fetch: async url => url.includes('feed.example')
            ? new Response(JSON.stringify(signedEnvelope(offer, config.updatePrivateKey)), { status: feedStatus })
            : new Response(bytes),
        launch: async file => { launches.push(file); if (failLaunch) throw Error('Access denied'); },
        quit: () => quits++, notify: state => states.push(state)
    });
    return { config, directory, bytes, states, launches, update, get quits() { return quits; },
        get offer() { return offer; }, set offer(value) { offer = value; },
        set feedStatus(value) { feedStatus = value; }, set failLaunch(value) { failLaunch = value; },
        close() { rmSync(directory, { recursive: true, force: true }); } };
}
test('signed feed, streamed download and installation form one guarded lifecycle', async () => {
    const f = fixture();
    try {
        assert.equal((await f.update.check()).state, 'available');
        assert.equal((await f.update.downloadUpdate()).state, 'ready');
        const file = f.update.downloaded;
        const first = f.update.install();
        await assert.rejects(() => f.update.install(), /حمّل/);
        await first;
        assert.deepEqual(f.launches, [file]); assert.equal(f.quits, 1);
        assert.ok(f.states.some(s => s.state === 'downloading' && s.progress === 100));
    } finally { f.close(); }
});
test('launch failure leaves a verified update retryable and does not close the application', async () => {
    const f = fixture();
    try {
        await f.update.check(); await f.update.downloadUpdate(); f.failLaunch = true;
        const failed = await f.update.install();
        assert.equal(failed.state, 'ready'); assert.equal(failed.error, 'Access denied'); assert.equal(f.quits, 0);
        f.failLaunch = false; await f.update.install(); assert.equal(f.quits, 1);
    } finally { f.close(); }
});
test('changed installer never launches, and recheck discards stale downloads and release notes', async () => {
    const f = fixture();
    try {
        await f.update.check(); await f.update.downloadUpdate();
        const file = f.update.downloaded; writeFileSync(file, Buffer.alloc(2048, 9));
        assert.equal((await f.update.install()).state, 'error'); assert.equal(f.launches.length, 0); assert.equal(f.quits, 0);
        f.feedStatus = 404;
        const absent = await f.update.check();
        assert.equal(absent.state, 'unpublished'); assert.equal(absent.latestVersion, ''); assert.equal(absent.notes, '');
        assert.equal(existsSync(file), false);
        await assert.rejects(() => f.update.install());
    } finally { f.close(); }
});
test('current feeds are fully validated and tag, filename and manifest version must agree', async () => {
    const f = fixture();
    try {
        const current = { ...f.offer, version: '160.0.0', asset: { ...f.offer.asset,
            url: f.offer.asset.url.replaceAll('161', '160') } };
        f.offer = current; assert.equal((await f.update.check()).state, 'current');
        f.offer = { ...current, v: 2 }; assert.equal((await f.update.check()).state, 'error');
        f.offer = { ...current, version: '159.0.0' }; assert.equal((await f.update.check()).state, 'error');
        const mismatch = signedEnvelope({ ...current, version: '161.0.0' }, f.config.updatePrivateKey);
        assert.throws(() => verifyUpdate(mismatch, f.config.updatePublicKey, '160.0.0'), /version does not match/);
    } finally { f.close(); }
});
test('a standalone repair identifies a signed base feed without enabling an older download', async () => {
    const f = fixture();
    try {
        f.update.value.currentVersion='161.0.1';
        const result = await f.update.check();
        assert.equal(result.state,'current');
        assert.equal(result.latestVersion,'161.0.1');
        assert.equal(f.update.manifest,undefined);
        await assert.rejects(()=>f.update.downloadUpdate());
        f.offer.channel='second';
        assert.equal((await f.update.check()).state,'error');
        delete f.offer.channel;
        f.offer.version='162.0.0';
        f.offer.asset.url=f.offer.asset.url.replaceAll('161','162');
        assert.equal((await f.update.check()).state,'available');
    } finally { f.close(); }
});
