/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createConfig } from '../server/setup.mjs';
import { createService } from '../server/main.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), home = path.resolve(here, '..');
const desktop = path.resolve(process.argv[2] ?? 'desktop'), require = createRequire(path.join(desktop, 'package.json'));
const smoke = path.join(desktop, '.artocord-smoke', 'full-desktop');
fs.mkdirSync(smoke, { recursive: true });
fs.cpSync(path.join(desktop, 'dist/js'), path.join(smoke, 'dist/js'), { recursive: true });
fs.cpSync(path.join(desktop, 'static'), path.join(smoke, 'static'), { recursive: true });
fs.mkdirSync(path.join(smoke, 'resources'), { recursive: true });
fs.copyFileSync(path.resolve(desktop, '../client/dist/equibop.asar'), path.join(smoke, 'resources/equibop.asar'));
const { config } = createConfig();
config.port = 17870; config.publicUrl = 'http://127.0.0.1:17870';
const trustFile = path.join(smoke, 'static/artocord/trust.json');
const trust = JSON.parse(fs.readFileSync(trustFile, 'utf8'));
trust.licensePublicKey = config.licensePublicKey; fs.writeFileSync(trustFile, JSON.stringify(trust));
const service = createService(config, path.join(smoke, 'test-licenses.db'));
await new Promise((ready, reject) => { service.server.once('error', reject); service.server.listen(config.port, config.bind, ready); });
const [record] = service.store.create(1, 'Full desktop CI fixture');
let child;
try {
    for (const pass of ['activation', 'saved-restart']) {
        child = spawn(require('electron'), [path.join(home, 'tests/desktop-smoke.cjs')], {
            env: { ...process.env, ARTOCORD_DESKTOP_TEST_HOME: smoke, ARTOCORD_DESKTOP_TEST_PASS: pass,
                ARTOCORD_DESKTOP_TEST_URL: config.publicUrl, ARTOCORD_DESKTOP_TEST_CODE: pass === 'activation' ? record.code : '' },
            stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
        });
        let output = '';
        child.stdout.on('data', data => { output += data.toString(); process.stdout.write(data); });
        child.stderr.pipe(process.stderr);
        const timer = setTimeout(() => child.kill(), 60000);
        const [code] = await once(child, 'exit'); clearTimeout(timer);
        if (code !== 0 || !output.includes('ARTOCORD_DESKTOP_STARTUP_PASSED: ' + pass))
            throw Error('Full desktop startup failed on ' + pass + ', exit ' + code);
        child = undefined;
    }
    const version = JSON.parse(fs.readFileSync(path.join(home, 'upstreams.json'), 'utf8')).version;
    fs.writeFileSync(path.join(desktop, 'dist/full-desktop-startup.json'), JSON.stringify({
        version, freshActivation: 'passed', savedLicenseRestart: 'passed', visibleDiscordWindow: 'passed',
        bundledCoreInitialization: 'passed', discordContent: 'local fixture; no real Discord account used'
    }, null, 2));
} finally { child?.kill(); await service.close(); }
