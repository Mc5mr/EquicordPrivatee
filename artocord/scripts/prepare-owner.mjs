/* SPDX-License-Identifier: GPL-3.0-or-later */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createConfig } from '../server/setup.mjs';
const directory = resolve('private'); mkdirSync(directory, { recursive: true, mode: 0o700 });
if (existsSync(join(directory, 'server.json'))) throw Error('Preserving the existing owner keys');
const { config, password } = createConfig(), updateKey = config.updatePrivateKey;
delete config.updatePrivateKey;
writeFileSync(join(directory, 'server.json'), JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
writeFileSync(join(directory, 'update-signing-key.pem'), updateKey, { flag: 'wx', mode: 0o600 });
writeFileSync(join(directory, 'OWNER-README.txt'), 'artocord 160 — private owner configuration\n\nAdministrator password: ' + password + '\n\nKeep this directory private. Do not upload it to GitHub or send it to subscribers.\nCopy server.json into the license-server/private directory. Open http://127.0.0.1:17860/admin/ after starting the server.\nThe subscription clock starts on first activation. Do not run setup again: that would generate different keys.\nKeep update-signing-key.pem offline; it signs future update manifests. Back up this directory and licenses.db.\n', { flag: 'wx', mode: 0o600 });
mkdirSync('assets', { recursive: true });
writeFileSync('assets/trust.json', JSON.stringify({ app: 'com.mc5mr.artocord', licensePublicKey: config.licensePublicKey, updatePublicKey: config.updatePublicKey }, null, 2) + '\n');
console.log('Owner configuration created privately. Only public verification keys were written to assets/trust.json.');
