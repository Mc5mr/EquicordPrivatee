/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConfig } from '../server/setup.mjs';
import { LicenseStore } from '../server/store.mjs';
import { loadOwnerConfig } from '../server/launcher.mjs';

test('pagination and server-side search can reach licenses beyond the newest 1000', () => {
    const { config } = createConfig(), store = new LicenseStore(':memory:', config);
    try {
        const [first] = store.create(1, 'old unique subscriber');
        for (let i = 0; i < 10; i++) store.create(100, 'new subscriber');
        const page = store.page();
        assert.equal(page.total, 1001); assert.equal(page.licenses.length, 50); assert.equal(page.summary.unused, 1001);
        const last = store.page({ offset: 1000 });
        assert.equal(last.licenses[0].id, first.id);
        assert.equal(store.page({ search: 'OLD UNIQUE' }).licenses[0].id, first.id);
        assert.equal(store.page({ search: first.id }).total, 1);
        assert.equal(store.page({ search: '%' }).total, 0, 'Search treats SQL wildcards literally');
        store.change(first.id, 'revoke'); assert.equal(store.page().summary.ended, 1);
        assert.equal(store.page().summary.unused, 1000);
        for (const input of [{ offset: -1 }, { offset: NaN }, { limit: 101 }, { limit: 0 }, { search: {} }])
            assert.throws(() => store.page(input), /invalid_input/);
        assert.ok(!('encrypted_code' in page.licenses[0])); assert.ok(!('public_key' in page.licenses[0]));
    } finally { store.close(); }
});
test('owner launcher accepts the original keys, rejects replacements, and never modifies owner files', () => {
    const directory = mkdtempSync(join(tmpdir(), 'artocord-owner-')), { config } = createConfig();
    const privateDir = join(directory, 'private'); mkdirSync(privateDir);
    const configFile = join(privateDir, 'server.json'), trustFile = join(directory, 'trust.json');
    writeFileSync(configFile, JSON.stringify(config));
    writeFileSync(trustFile, JSON.stringify({ licensePublicKey: config.licensePublicKey, updatePublicKey: config.updatePublicKey }));
    const before = readFileSync(configFile);
    try {
        assert.equal(loadOwnerConfig(privateDir, trustFile).publicUrl, config.publicUrl);
        assert.deepEqual(readFileSync(configFile), before);
        const other = createConfig().config;
        writeFileSync(trustFile, JSON.stringify({ licensePublicKey: other.licensePublicKey, updatePublicKey: other.updatePublicKey }));
        assert.throws(() => loadOwnerConfig(privateDir, trustFile), /المفاتيح لا تطابق/);
        assert.deepEqual(readFileSync(configFile), before);
        assert.throws(() => loadOwnerConfig(join(directory, 'missing'), trustFile), /لا تولّد مفاتيح/);
        writeFileSync(trustFile, JSON.stringify({ licensePublicKey: config.licensePublicKey, updatePublicKey: config.updatePublicKey }));
        writeFileSync(configFile, JSON.stringify({ ...config, bind: '0.0.0.0' }));
        assert.throws(() => loadOwnerConfig(privateDir, trustFile), /مخصص للتجربة/);
    } finally { rmSync(directory, { recursive: true, force: true }); }
});
