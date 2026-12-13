/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createConfig } from '../server/setup.mjs';
import { LicenseStore } from '../server/store.mjs';
import { createService } from '../server/main.mjs';
import { APP_ID, DAY, sha256, normalizeCode, proofPacket, openEnvelope, verifyLease, signedEnvelope, verifyUpdate } from '../common/protocol.mjs';
function device(seed) { const pair = generateKeyPairSync('ed25519'); return { device: sha256(seed), publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), privateKey: pair.privateKey }; }
function request(store, d, target, purpose = 'activate') { const c = store.challenge({ ...d, purpose, clientNonce: randomBytes(32).toString('base64url') }); return { challenge: c.id, clientNonce: c.clientNonce, [purpose === 'activate' ? 'code' : 'license']: target,
    signature: sign(null, proofPacket(c, purpose === 'activate' ? sha256(normalizeCode(target)) : target), d.privateKey).toString('base64url') }; }
function fixture() { const dir = mkdtempSync(join(tmpdir(), 'artocord-license-')), { config } = createConfig(); let now = Date.UTC(2026, 11, 13); const file = join(dir, 'db'); const store = new LicenseStore(file, config, () => now); return { dir, file, config, store, get now() { return now; }, advance(ms) { now += ms; }, close() { store.close(); rmSync(dir, { recursive: true, force: true }); } }; }
test('30 days start on first activation; one device and proof key; lease/expiry/server decisions', () => {
    const f = fixture(), a = device('a'), b = device('b');
    try {
        const [record] = f.store.create(1, 'Subscriber'); const created = f.now;
        assert.equal(f.store.list()[0].status, 'unused'); assert.equal(f.store.copy(record.id), record.code);
        assert.ok(!readFileSync(f.file).includes(Buffer.from(normalizeCode(record.code))), 'Codes are encrypted at rest');
        f.advance(15 * DAY); const activation = request(f.store, a, record.code), response = f.store.activate(activation);
        const lease = verifyLease(response, f.config.licensePublicKey, { device: a.device, key: a.publicKey, nonce: activation.clientNonce, now: f.now });
        assert.equal(lease.subscriptionExpiresAt, f.now + 30 * DAY); assert.equal(f.store.list()[0].activated, created + 15 * DAY);
        assert.throws(() => f.store.activate(request(f.store, b, record.code)), /device_already_bound/);
        const clone = { ...device('a'), device: a.device }; assert.throws(() => f.store.activate(request(f.store, clone, record.code)), /device_already_bound/);
        const refreshed = f.store.activate(request(f.store, a, record.id, 'refresh'), 'refresh'); assert.equal(openEnvelope(refreshed, f.config.licensePublicKey).license, record.id);
        assert.throws(() => verifyLease(response, f.config.licensePublicKey, { device: b.device, key: b.publicKey, now: f.now }));
        f.advance(30 * DAY); assert.throws(() => f.store.activate(request(f.store, a, record.id, 'refresh'), 'refresh'), /license_expired/);
        f.store.change(record.id, 'renew'); assert.equal(f.store.list()[0].expires, f.now + 30 * DAY);
        f.store.change(record.id, 'reset-device'); const after = f.store.list()[0]; assert.equal(after.device, null); assert.equal(after.activated, created + 15 * DAY);
        assert.throws(() => f.store.activate(request(f.store, a, record.id, 'refresh'), 'refresh'), /activation_required/);
        f.store.activate(request(f.store, b, record.code)); assert.throws(() => f.store.activate(request(f.store, a, record.code)), /device_already_bound/);
        f.store.change(record.id, 'revoke'); assert.throws(() => f.store.activate(request(f.store, b, record.id, 'refresh'), 'refresh'), /license_unavailable/);
    } finally { f.close(); }
});
test('nonce replay, forged signatures and concurrent device binding are rejected', () => {
    const f = fixture(), a = device('a'), b = device('b'); let second;
    try {
        const [record] = f.store.create(); const payload = request(f.store, a, record.code);
        const wrong = { ...payload, signature: 'A'.repeat(86) }; assert.throws(() => f.store.activate(wrong), /invalid_proof/);
        f.store.activate(payload); assert.throws(() => f.store.activate(payload), /invalid_challenge/);
        second = new LicenseStore(f.file, f.config, () => f.now);
        assert.throws(() => second.activate(request(second, b, record.code)), /device_already_bound/);
        const stale = request(f.store, a, record.id, 'refresh'); f.advance(60001); assert.throws(() => f.store.activate(stale, 'refresh'), /invalid_challenge/);
    } finally { second?.close(); f.close(); }
});
test('signed update manifests reject tampering, rollback and arbitrary executable hosts', () => {
    const { config } = createConfig();
    const value = { v: 1, app: APP_ID, version: '161.0.0', notes: 'Update', asset: { url: 'https://github.com/Mc5mr/EquicordPrivatee/releases/download/artocord-v161/artocord-Setup-161.0.0.exe', size: 2048, sha256: 'a'.repeat(64) } };
    const envelope = signedEnvelope(value, config.updatePrivateKey); assert.equal(verifyUpdate(envelope, config.updatePublicKey, '160.0.0').version, '161.0.0');
    assert.throws(() => verifyUpdate({ ...envelope, payload: Buffer.from(JSON.stringify({ ...value, version: '162.0.0' })).toString('base64url') }, config.updatePublicKey, '160.0.0'));
    assert.throws(() => verifyUpdate(envelope, config.updatePublicKey, '161.0.0'));
    assert.throws(() => verifyUpdate(signedEnvelope({ ...value, asset: { ...value.asset, url: 'https://evil.example/app.exe' } }, config.updatePrivateKey), config.updatePublicKey, '160.0.0'));
});
test('real HTTP admin sessions, CSRF, same-origin access and activation requests', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'artocord-http-')), { config, password } = createConfig();
    const service = createService(config, join(directory, 'db')); await new Promise(resolve => service.server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + service.server.address().port;
    const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    try {
        assert.equal((await fetch(base + '/admin/api/licenses')).status, 401);
        assert.equal((await post('/admin/api/login', { password }, { Origin: 'https://evil.example' })).status, 403);
        const login = await post('/admin/api/login', { password }); assert.equal(login.status, 200);
        const cookie = login.headers.get('set-cookie').split(';')[0], { csrf } = await login.json();
        assert.ok(login.headers.get('set-cookie').includes('HttpOnly')); assert.ok(login.headers.get('set-cookie').includes('SameSite=Strict'));
        assert.equal((await post('/admin/api/licenses', { count: 1 }, { Cookie: cookie })).status, 403);
        assert.equal((await fetch(base + '/admin/api/status')).status, 401);
        const status = await (await fetch(base + '/admin/api/status', { headers: { Cookie: cookie } })).json();
        assert.equal(status.localOnly, true); assert.equal(status.publicUrl, config.publicUrl); assert.equal(status.days, 30);
        assert.equal(status.encryptionKey, undefined);
        assert.equal((await fetch(base + '/admin/api/licenses?limit=101', { headers: { Cookie: cookie } })).status, 400);
        assert.equal((await fetch(base + '/admin/api/licenses?offset=invalid', { headers: { Cookie: cookie } })).status, 400);
        const created = await post('/admin/api/licenses', { count: 1, label: '<img onerror=alert(1)>' }, { Cookie: cookie, 'X-Artocord-CSRF': csrf }); assert.equal(created.status, 200);
        const [record] = (await created.json()).licenses, d = device('http');
        const challenge = await (await post('/v1/challenge', { device: d.device, publicKey: d.publicKey, purpose: 'activate', clientNonce: randomBytes(32).toString('base64url') })).json();
        const signature = sign(null, proofPacket(challenge, sha256(normalizeCode(record.code))), d.privateKey).toString('base64url');
        const activated = await post('/v1/activate', { challenge: challenge.id, code: record.code, signature }); assert.equal(activated.status, 200);
        assert.equal(openEnvelope(await activated.json(), config.licensePublicKey).license, record.id);
        const list = await fetch(base + '/admin/api/licenses', { headers: { Cookie: cookie } }); const rows = (await list.json()).licenses;
        const searched = await (await fetch(base + '/admin/api/licenses?search=' + record.id, { headers: { Cookie: cookie } })).json();
        assert.equal(searched.total, 1); assert.equal(searched.summary.active, 1); assert.equal(searched.licenses[0].id, record.id);
        assert.equal(rows[0].status, 'active'); assert.equal(rows[0].encrypted_code, undefined); assert.equal(rows[0].code_hash, undefined);
        assert.equal((await fetch(base + '/admin/app.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
        assert.equal((await post('/admin/api/logout', {}, { Cookie: cookie, 'X-Artocord-CSRF': csrf })).status, 200);
        assert.equal((await fetch(base + '/admin/api/licenses', { headers: { Cookie: cookie } })).status, 401);
    } finally { await service.close(); rmSync(directory, { recursive: true, force: true }); }
});
