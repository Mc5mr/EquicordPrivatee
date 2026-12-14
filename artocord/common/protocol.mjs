/* SPDX-License-Identifier: GPL-3.0-or-later */
import { createHash, createPublicKey, sign, verify } from 'node:crypto';

export const APP_ID = 'com.mc5mr.artocord';
export const DAY = 86400000;
export const LEASE_MS = 5 * 60000;
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export function canonical(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
export function normalizeCode(value) {
    if (typeof value !== 'string' || value.length > 100) return '';
    const code = value.replaceAll('-', '').replaceAll(' ', '').toUpperCase();
    return /^[A-Z2-7]{32}$/.test(code) ? code : '';
}
export function proofPacket(challenge, target) {
    return Buffer.from(canonical({ app: APP_ID, v: 1, nonce: challenge.nonce, challenge: challenge.id,
        purpose: challenge.purpose, device: challenge.device, publicKey: challenge.publicKey, clientNonce: challenge.clientNonce, target }));
}
export function signedEnvelope(value, privateKey) {
    const payload = Buffer.from(canonical(value));
    return { payload: payload.toString('base64url'), signature: sign(null, payload, privateKey).toString('base64url') };
}
export function openEnvelope(envelope, publicKey) {
    if (!envelope || typeof envelope.payload !== 'string' || envelope.payload.length > 65536 || !/^[A-Za-z0-9_-]+$/.test(envelope.payload)
        || typeof envelope.signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(envelope.signature)) throw Error('Invalid signed response');
    const bytes = Buffer.from(envelope.payload, 'base64url');
    if (!verify(null, bytes, publicKey, Buffer.from(envelope.signature, 'base64url'))) throw Error('Signature verification failed');
    return JSON.parse(bytes.toString('utf8'));
}
export function devicePublicKey(encoded) {
    if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{59}=$/.test(encoded)) throw Error('Invalid device key');
    const key = createPublicKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'spki' });
    if (key.asymmetricKeyType !== 'ed25519') throw Error('Unsupported device key');
    return key;
}
export function verifyLease(envelope, publicKey, { device, key, nonce, now = Date.now() }) {
    const lease = openEnvelope(envelope, publicKey);
    if (lease.app !== APP_ID || lease.v !== 1 || lease.device !== device || lease.key !== sha256(key) || !nonce || lease.clientNonce !== nonce
        || typeof lease.license !== 'string' || !Number.isSafeInteger(lease.epoch)
        || !Number.isSafeInteger(lease.issuedAt) || !Number.isSafeInteger(lease.validUntil) || !Number.isSafeInteger(lease.subscriptionExpiresAt)
        || lease.issuedAt > now + 30000 || lease.validUntil <= now || lease.validUntil > lease.subscriptionExpiresAt
        || lease.validUntil - lease.issuedAt > LEASE_MS) throw Error('Expired or mismatched activation');
    return lease;
}
export function compareVersions(a, b) {
    const parse = v => { if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v)) throw Error('Invalid version'); return v.split('.').map(Number); };
    const left = parse(a), right = parse(b);
    for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
    return 0;
}
export function verifyUpdate(envelope, publicKey, currentVersion, { allowCurrent = false, allowedOrigins = [], channel = 'stable' } = {}) {
    const manifest = openEnvelope(envelope, publicKey), a = manifest.asset;
    if(!['stable','canary'].includes(channel)||(manifest.channel??'stable')!==channel)throw Error('Update channel mismatch');
    if (manifest.app !== APP_ID || manifest.v !== 1 || compareVersions(manifest.version, currentVersion) < (allowCurrent ? 0 : 1)
        || typeof manifest.notes !== 'string' || manifest.notes.length > 20000 || !a
        || !/^[a-f0-9]{64}$/.test(a.sha256) || !Number.isSafeInteger(a.size) || a.size < 1024 || a.size > 512 * 1024 * 1024) throw Error('Invalid update manifest');
    const url = new URL(a.url);
    if(url.protocol!=='https:'||url.hostname!=='github.com'||url.username||url.password||url.port||url.search||url.hash||!/^\/Mc5mr\/(?:EquicordPrivatee|EquicordPrivate)\/releases\/download\/artocord-v\d+\/artocord-(?:Canary-)?Setup-\d+\.\d+\.\d+\.exe$/.test(url.pathname))throw Error('Untrusted update location');
    const tag='artocord-v'+Number(manifest.version.split('.')[0]),repository=url.pathname.split('/')[2],prefix=channel==='canary'?'artocord-Canary-Setup-':'artocord-Setup-';
    if(url.pathname!=='/Mc5mr/'+repository+'/releases/download/'+tag+'/'+prefix+manifest.version+'.exe')throw Error('Update version does not match asset');
    return manifest;
}
