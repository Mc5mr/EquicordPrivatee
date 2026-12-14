/* SPDX-License-Identifier: GPL-3.0-or-later */
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createCipheriv, createDecipheriv, verify } from 'node:crypto';
import { APP_ID, DAY, LEASE_MS, canonical, devicePublicKey, normalizeCode, proofPacket, sha256, signedEnvelope } from '../common/protocol.mjs';

export class ServiceError extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }
const reject = (condition, code, status) => { if (condition) throw new ServiceError(code, status); };
function randomCode() { const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; return [...randomBytes(32)].map(n => alphabet[n & 31]).join(''); }

export class LicenseStore {
    constructor(file, config, clock = Date.now, database) {
        this.config = config; this.clock = clock; this.db = database ?? new DatabaseSync(file);
        this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
            CREATE TABLE IF NOT EXISTS licenses(id TEXT PRIMARY KEY, code_hash TEXT UNIQUE NOT NULL, encrypted_code TEXT NOT NULL,
                label TEXT NOT NULL, created INTEGER NOT NULL, days INTEGER NOT NULL DEFAULT 30, activated INTEGER, expires INTEGER,
                device TEXT, public_key TEXT, epoch INTEGER NOT NULL DEFAULT 1, revoked INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY, nonce TEXT NOT NULL, purpose TEXT NOT NULL,
                device TEXT NOT NULL, public_key TEXT NOT NULL, expires INTEGER NOT NULL, client_nonce TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, time INTEGER NOT NULL, action TEXT NOT NULL, license TEXT);`);
    }
    transaction(work) {
        if (this.db.transactionSync) return this.db.transactionSync(work);
        this.db.exec('BEGIN IMMEDIATE');
        try { const result = work(); this.db.exec('COMMIT'); return result; }
        catch (error) { this.db.exec('ROLLBACK'); throw error; }
    }
    seal(code) {
        const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(this.config.encryptionKey, 'hex'), iv);
        return Buffer.concat([iv, c.update(code, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
    }
    unseal(encoded) {
        const b = Buffer.from(encoded, 'base64'), c = createDecipheriv('aes-256-gcm', Buffer.from(this.config.encryptionKey, 'hex'), b.subarray(0, 12));
        c.setAuthTag(b.subarray(-16)); return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString('utf8');
    }
    audit(action, id = null) {
        this.db.prepare('INSERT INTO audit(time,action,license) VALUES(?,?,?)').run(this.clock(), action, id);
        this.db.exec('DELETE FROM audit WHERE id NOT IN (SELECT id FROM audit ORDER BY id DESC LIMIT 10000)');
    }
    list() {
        return this.db.prepare('SELECT id,label,created,days,activated,expires,device,epoch,revoked FROM licenses ORDER BY created DESC LIMIT 1000').all()
            .map(row => ({ ...row, status: row.revoked ? 'revoked' : !row.activated ? 'unused' : row.expires <= this.clock() ? 'expired' : 'active' }));
    }
    page({ offset = 0, limit = 50, search = '' } = {}) {
        reject(!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000000
            || !Number.isSafeInteger(limit) || limit < 1 || limit > 100
            || typeof search !== 'string' || search.length > 160, 'invalid_input');
        const needle = search.trim().toLowerCase();
        const filter = 'WHERE instr(lower(label), ?) > 0 OR instr(lower(id), ?) > 0';
        const total = this.db.prepare('SELECT count(*) AS n FROM licenses ' + filter).get(needle, needle).n;
        const licenses = this.db.prepare('SELECT id,label,created,days,activated,expires,device,epoch,revoked FROM licenses '
            + filter + ' ORDER BY created DESC, rowid DESC LIMIT ? OFFSET ?').all(needle, needle, limit, offset)
            .map(row => ({ ...row, status: row.revoked ? 'revoked' : row.activated == null ? 'unused'
                : row.expires <= this.clock() ? 'expired' : 'active' }));
        const summary = this.db.prepare('SELECT count(*) AS total, '
            + 'coalesce(sum(revoked=0 AND activated IS NOT NULL AND expires>?),0) AS active, '
            + 'coalesce(sum(revoked=0 AND activated IS NULL),0) AS unused, '
            + 'coalesce(sum(revoked=1 OR (activated IS NOT NULL AND expires<=?)),0) AS ended FROM licenses').get(this.clock(), this.clock());
        return { licenses, total, offset, limit, summary };
    }
    create(count = 1, label = '') {
        reject(!Number.isInteger(count) || count < 1 || count > 100 || typeof label !== 'string' || label.length > 160, 'invalid_input');
        const records = [];
        return this.transaction(() => { for (let i = 0; i < count; i++) {
            const raw = randomCode(), id = randomUUID();
            this.db.prepare('INSERT INTO licenses(id,code_hash,encrypted_code,label,created) VALUES(?,?,?,?,?)').run(id, sha256(raw), this.seal(raw), label, this.clock());
            records.push({ id, code: raw.match(/.{1,4}/g).join('-') }); this.audit('create', id);
        } return records; });
    }
    copy(id) { const row = this.db.prepare('SELECT encrypted_code FROM licenses WHERE id=?').get(id); reject(!row, 'not_found', 404); this.audit('copy', id); return this.unseal(row.encrypted_code).match(/.{1,4}/g).join('-'); }
    change(id, action) {
        const row = this.db.prepare('SELECT * FROM licenses WHERE id=?').get(id); reject(!row, 'not_found', 404);
        if (action === 'revoke') this.db.prepare('UPDATE licenses SET revoked=1,epoch=epoch+1 WHERE id=?').run(id);
        else if (action === 'renew') {
            if (row.activated) this.db.prepare('UPDATE licenses SET revoked=0,expires=?,epoch=epoch+1 WHERE id=?').run(Math.max(this.clock(), row.expires) + 30 * DAY, id);
            else this.db.prepare('UPDATE licenses SET revoked=0,days=days+30,epoch=epoch+1 WHERE id=?').run(id);
        } else if (action === 'reset-device') this.db.prepare('UPDATE licenses SET device=NULL,public_key=NULL,epoch=epoch+1 WHERE id=?').run(id);
        else throw new ServiceError('invalid_action');
        this.audit(action, id);
    }
    challenge({ device, publicKey, purpose, clientNonce }) {
        reject(!/^[a-f0-9]{64}$/.test(device ?? '') || !/^[A-Za-z0-9_-]{43}$/.test(clientNonce ?? '') || !['activate', 'refresh'].includes(purpose), 'invalid_device');
        try { devicePublicKey(publicKey); } catch { throw new ServiceError('invalid_device'); }
        const now = this.clock(); this.db.prepare('DELETE FROM challenges WHERE expires<=?').run(now);
        reject(this.db.prepare('SELECT count(*) AS n FROM challenges').get().n >= 10000, 'busy', 429);
        const challenge = { id: randomUUID(), nonce: randomBytes(32).toString('base64url'), purpose, device, publicKey, expires: now + 60000, clientNonce };
        this.db.prepare('INSERT INTO challenges VALUES(?,?,?,?,?,?,?)').run(challenge.id, challenge.nonce, purpose, device, publicKey, challenge.expires, clientNonce);
        return challenge;
    }
    activate(body, purpose = 'activate') {
        const c = this.db.prepare('SELECT id,nonce,purpose,device,public_key AS publicKey,expires,client_nonce AS clientNonce FROM challenges WHERE id=?').get(body.challenge ?? '');
        reject(!c || c.expires <= this.clock() || c.purpose !== purpose, 'invalid_challenge', 401);
        const raw = purpose === 'activate' ? normalizeCode(body.code) : '', target = purpose === 'activate' ? sha256(raw) : body.license;
        reject((purpose === 'activate' && !raw) || typeof target !== 'string', 'invalid_code', 401);
        let proof = false;
        try { proof = typeof body.signature === 'string' && /^[A-Za-z0-9_-]{86}$/.test(body.signature) && verify(null, proofPacket(c, target), devicePublicKey(c.publicKey), Buffer.from(body.signature, 'base64url')); } catch {}
        reject(!proof, 'invalid_proof', 401);
        return this.transaction(() => {
            const consumed = this.db.prepare('DELETE FROM challenges WHERE id=?').run(c.id); reject(consumed.changes !== 1, 'invalid_challenge', 401);
            const row = purpose === 'activate' ? this.db.prepare('SELECT * FROM licenses WHERE code_hash=?').get(target) : this.db.prepare('SELECT * FROM licenses WHERE id=?').get(target);
            reject(!row || row.revoked, 'license_unavailable', 403);
            reject(row.activated && row.expires <= this.clock(), 'license_expired', 403);
            reject(row.device && (row.device !== c.device || row.public_key !== c.publicKey), 'device_already_bound', 403);
            reject(purpose === 'refresh' && (!row.device || row.public_key !== c.publicKey), 'activation_required', 403);
            const now = this.clock(), activated = row.activated ?? now, expires = row.expires ?? now + row.days * DAY;
            this.db.prepare('UPDATE licenses SET activated=?,expires=?,device=?,public_key=? WHERE id=?').run(activated, expires, c.device, c.publicKey, row.id);
            return signedEnvelope({ v: 1, app: APP_ID, license: row.id, device: c.device, key: sha256(c.publicKey), epoch: row.epoch, clientNonce: c.clientNonce, challenge: c.id,
                issuedAt: now, validUntil: Math.min(now + LEASE_MS, expires), subscriptionExpiresAt: expires }, this.config.licensePrivateKey);
        });
    }
    close() { this.db.close(); }
}
