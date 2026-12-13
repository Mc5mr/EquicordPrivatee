/* SPDX-License-Identifier: GPL-3.0-or-later */
// Run with the actual Node.exe that will be distributed in the license-service ZIP.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import { generateKeyPairSync } from 'node:crypto';

assert.equal(Number(process.versions.node.split('.')[0]), 26);
const home = resolve(process.argv[2]);
const at = name => pathToFileURL(join(home, name)).href;
const { createConfig } = await import(at('server/setup.mjs'));
const { startLocalAdmin } = await import(at('server/launcher.mjs'));
const { LicenseClient } = await import(at('common/license-client.mjs'));
const { sha256 } = await import(at('common/protocol.mjs'));
const directory = mkdtempSync(join(tmpdir(), 'artocord-package-test-'));
const productionTrust = readFileSync(join(home, 'assets/trust.json'));
const { config, password } = createConfig();
const probe = createServer();
await new Promise((ready, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', ready); });
config.port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
config.publicUrl = 'http://127.0.0.1:' + config.port;
delete config.updatePrivateKey;
const configFile = join(directory, 'server.json'), trustFile = join(directory, 'trust.json');
writeFileSync(configFile, JSON.stringify(config));
writeFileSync(trustFile, JSON.stringify({ licensePublicKey: config.licensePublicKey, updatePublicKey: config.updatePublicKey }));
const options = { directory, trustFile, open: () => {} };
let service;
function device(seed, saved = {}) {
    const pair = generateKeyPairSync('ed25519');
    const identity = { device: sha256(seed), publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
    const storage = { read: () => saved, write: value => saved = value };
    const make = () => new LicenseClient({ identity, storage, publicKey: config.licensePublicKey });
    return { make, get saved() { return saved; } };
}
try {
    service = await startLocalAdmin(options);
    assert.ok(service);
    assert.equal(await startLocalAdmin(options), undefined, 'A second click reuses the matching running server');
    const post = (path, body, headers = {}) => fetch(config.publicUrl + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
    });
    const login = await post('/admin/api/login', { password });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0], { csrf } = await login.json();
    const headers = { Cookie: cookie, 'X-Artocord-CSRF': csrf };
    const created = await post('/admin/api/licenses', { count: 2, label: 'package test' }, headers);
    assert.equal(created.status, 200);
    const [record] = (await created.json()).licenses;
    const a = device('first packaged test device'), b = device('second packaged test device');
    const first = a.make();
    await first.activate(config.publicUrl, record.code); assert.equal(first.valid(), true);
    assert.equal(a.saved.license, record.id); assert.equal(a.saved.server, config.publicUrl);
    await assert.rejects(() => b.make().activate(config.publicUrl, record.code), /جهاز آخر/);
    const reopened = a.make(); assert.equal(reopened.valid(), false);
    await reopened.refresh(); assert.equal(reopened.valid(), true);
    const status = await (await fetch(config.publicUrl + '/admin/api/status', { headers })).json();
    assert.equal(status.publicUrl, config.publicUrl); assert.equal(status.localOnly, true);
    const list = await (await fetch(config.publicUrl + '/admin/api/licenses?search=package', { headers })).json();
    assert.equal(list.total, 2); assert.equal(list.summary.active, 1); assert.equal(list.summary.unused, 1);
    assert.equal((await post('/admin/api/licenses/' + record.id + '/revoke', {}, headers)).status, 200);
    await assert.rejects(() => reopened.refresh(), /إلغاء/); assert.equal(reopened.valid(), false);
    await service.close(); service = undefined;
    service = await startLocalAdmin(options);
    assert.equal(service.store.page().total, 2);
    assert.equal(service.store.page().summary.ended, 1);
    assert.deepEqual(readFileSync(join(home, 'assets/trust.json')), productionTrust, 'Production trust must never be changed by a test');
    console.log('ARTOCORD_SERVICE_PACKAGE_PASSED: bundled runtime, repeated launch, admin login, codes, real HTTP activation, second-device refusal, restart, revocation and SQLite persistence');
} finally {
    if (service) await service.close();
    rmSync(directory, { recursive: true, force: true });
}
