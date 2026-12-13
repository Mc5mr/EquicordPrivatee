/* SPDX-License-Identifier: GPL-3.0-or-later */
import { generateKeyPairSync, randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function createConfig(publicUrl = 'http://127.0.0.1:17860') {
    const license = generateKeyPairSync('ed25519'), updates = generateKeyPairSync('ed25519');
    const password = randomBytes(24).toString('base64url'), salt = randomBytes(16).toString('hex');
    const config = { publicUrl, bind: '127.0.0.1', port: 17860, trustProxy: false,
        admin: { salt, hash: scryptSync(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 }).toString('hex') },
        encryptionKey: randomBytes(32).toString('hex'),
        licensePrivateKey: license.privateKey.export({ type: 'pkcs8', format: 'pem' }),
        licensePublicKey: license.publicKey.export({ type: 'spki', format: 'pem' }),
        updatePrivateKey: updates.privateKey.export({ type: 'pkcs8', format: 'pem' }),
        updatePublicKey: updates.publicKey.export({ type: 'spki', format: 'pem' }) };
    return { config, password };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    const directory = resolve(process.env.ARTOCORD_PRIVATE_DIR || 'private');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = join(directory, 'server.json');
    if (existsSync(file)) throw Error('Existing keys were preserved. Use the existing private directory.');
    const { config, password } = createConfig(process.env.PUBLIC_URL || undefined);
    writeFileSync(file, JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
    writeFileSync(join(directory, 'client-trust.json'), JSON.stringify({ app: 'com.mc5mr.artocord', licensePublicKey: config.licensePublicKey, updatePublicKey: config.updatePublicKey }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log('Private configuration created:', file);
    console.log('Open the server URL followed by /admin/ . The one-time displayed administrator password is:');
    console.log(password);
    console.log('Keep this password and the private directory secure. Never commit server.json or signing keys.');
}
