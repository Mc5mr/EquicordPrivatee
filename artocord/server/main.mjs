/* SPDX-License-Identifier: GPL-3.0-or-later */
import http from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sha256 } from '../common/protocol.mjs';
import { LicenseStore, ServiceError } from './store.mjs';
import { UpdateSourceError } from './private-updates.mjs';
const hashPassword = promisify(scrypt);
const publicDirectory = fileURLToPath(new URL('./public/', import.meta.url || 'file:///artocord/server/main.mjs'));
const loopback = host => ['127.0.0.1', '[::1]', 'localhost'].includes(host);
const cookies = value => Object.fromEntries((value ?? '').split(';').map(x => x.trim().split('=')).filter(x => x.length === 2));
export function createService(config, database, { clock = Date.now, database: providedDatabase, assets, updates } = {}) {
    const origin = new URL(config.publicUrl);
    if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash || (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && loopback(origin.hostname)))) throw Error('PUBLIC_URL must be HTTPS, or localhost for testing');
    if (!/^[a-f0-9]{64}$/.test(config.encryptionKey ?? '') || !/^[a-f0-9]{128}$/.test(config.admin?.hash ?? '')) throw Error('Run server:setup first');
    const store = new LicenseStore(database, config, clock, providedDatabase), rates = new Map();
    function limit(req, bucket, maximum) {
        const ip = config.trustProxy ? String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim() : req.socket.remoteAddress;
        const now = clock(), key = bucket + ':' + ip, record = rates.get(key);
        if (!record || record.until <= now) {
            if (rates.size >= 10000) { for (const [k, v] of rates) if (v.until <= now) rates.delete(k); }
            if (rates.size >= 10000) throw new ServiceError('busy', 429);
            rates.set(key, { count: 1, until: now + 60000 }); return;
        }
        if (++record.count > maximum) throw new ServiceError('rate_limited', 429);
    }
    const cookie = value => `artocord-admin=${value}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=3600${origin.protocol === 'https:' ? '; Secure' : ''}`;
    function session(req, write = false) {
        const token = cookies(req.headers.cookie)['artocord-admin'];
        if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new ServiceError('unauthorized', 401);
        const value = store.db.prepare('SELECT * FROM sessions WHERE hash=? AND expires>?').get(sha256(token), clock());
        if (!value) throw new ServiceError('unauthorized', 401);
        if (write && req.headers['x-artocord-csrf'] !== value.csrf) throw new ServiceError('invalid_csrf', 403);
        return value;
    }
    async function body(req) {
        if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type'] ?? '')) throw new ServiceError('json_required', 415);
        let length = 0; const parts = [];
        for await (const part of req) { length += part.length; if (length > 32768) throw new ServiceError('body_too_large', 413); parts.push(part); }
        try { const value = JSON.parse(Buffer.concat(parts)); if (!value || Array.isArray(value) || typeof value !== 'object') throw Error(); return value; }
        catch { throw new ServiceError('invalid_json'); }
    }
    function json(res, status, value, extra = {}) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extra }); res.end(JSON.stringify(value)); }
    const server = http.createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
        if (origin.protocol === 'https:') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
        try {
            const requestedUrl = new URL(req.url, origin), path = requestedUrl.pathname;
            if (req.headers.origin && req.headers.origin !== origin.origin) throw new ServiceError('origin_denied', 403);
            if (path === '/health' && req.method === 'GET') return json(res, 200, { ok: true, app: 'artocord', protocol: 1, licenseKeyFingerprint: sha256(config.licensePublicKey) });
            if (req.method === 'GET' && ['/admin', '/admin/', '/admin/app.js', '/admin/style.css'].includes(path)) {
                const name = path.endsWith('.js') ? 'app.js' : path.endsWith('.css') ? 'style.css' : 'index.html';
                const bytes = assets?.[name] === undefined ? readFileSync(join(publicDirectory, name)) : Buffer.from(assets[name]);
                res.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'text/javascript; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8' }); return res.end(bytes);
            }
            if (path === '/v1/challenge' && req.method === 'POST') { limit(req, 'challenge', 60); return json(res, 200, store.challenge(await body(req))); }
            if (['/v1/activate', '/v1/refresh'].includes(path) && req.method === 'POST') {
                limit(req, path === '/v1/activate' ? 'activate' : 'refresh', path === '/v1/activate' ? 12 : 60);
                return json(res, 200, store.activate(await body(req), path.endsWith('refresh') ? 'refresh' : 'activate'));
            }
            if (path === '/admin/api/login' && req.method === 'POST') {
                limit(req, 'login', 5); const input = await body(req);
                if (typeof input.password !== 'string' || input.password.length > 256) throw new ServiceError('unauthorized', 401);
                const actual = await hashPassword(input.password, config.admin.salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
                if (!timingSafeEqual(actual, Buffer.from(config.admin.hash, 'hex'))) throw new ServiceError('unauthorized', 401);
                store.db.prepare('DELETE FROM sessions WHERE expires<=?').run(clock());
                if (store.db.prepare('SELECT count(*) AS n FROM sessions').get().n >= 100) throw new ServiceError('busy', 429);
                const token = randomBytes(32).toString('hex'), csrf = randomBytes(32).toString('base64url');
                store.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha256(token), csrf, clock() + 3600000);
                store.audit('admin-login'); return json(res, 200, { csrf }, { 'Set-Cookie': cookie(token) });
            }
            if (path === '/admin/api/session' && req.method === 'GET') return json(res, 200, { csrf: session(req).csrf });
            if (path === '/admin/api/logout' && req.method === 'POST') {
                const s = session(req, true); store.db.prepare('DELETE FROM sessions WHERE hash=?').run(s.hash);
                return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('') + '; Max-Age=0' });
            }
            if (path === '/admin/api/status' && req.method === 'GET') {
                session(req); return json(res, 200, { publicUrl: origin.origin, localOnly: loopback(origin.hostname), days: 30 });
            }
            if (path === '/admin/api/licenses' && req.method === 'GET') {
                session(req);
                const value = name => { const text = requestedUrl.searchParams.get(name); return text === null ? undefined : (/^\d{1,10}$/.test(text) ? Number(text) : NaN); };
                return json(res, 200, store.page({
                    offset: value('offset') ?? 0, limit: value('limit') ?? 50,
                    search: requestedUrl.searchParams.get('search') ?? ''
                }));
            }
            if (path === '/admin/api/licenses' && req.method === 'POST') {
                session(req, true); const input = await body(req); return json(res, 200, { licenses: store.create(input.count ?? 1, input.label ?? '') });
            }
            if(path==='/admin/api/update-source'&&req.method==='GET'){session(req);return json(res,200,updates?.status()??{available:false});}
            if(path==='/admin/api/update-source'&&req.method==='POST'){session(req,true);if(!updates)throw new ServiceError('not_available',404);const input=await body(req);try{return json(res,200,await updates.connect(input.token));}catch(error){throw new ServiceError(error instanceof UpdateSourceError?error.code:'update_source_save_failed',error instanceof UpdateSourceError?error.status:500);}}
            const match = path.match(/^\/admin\/api\/licenses\/([a-f0-9-]{36})\/(revoke|renew|reset-device|copy|installer)$/);
            if (match && req.method === 'POST') {
                session(req, true);
                if(match[2]==='installer'){if(!updates)throw new ServiceError('not_available',404);try{return json(res,200,{...await updates.share(match[1],origin.origin),code:store.copy(match[1])});}catch{throw new ServiceError('release_not_ready',409);}}
                if (match[2] === 'copy') return json(res, 200, { code: store.copy(match[1]) });
                store.change(match[1], match[2]); return json(res, 200, { ok: true });
            }
            throw new ServiceError('not_found', 404);
        } catch (e) {
            if (res.headersSent) { res.destroy(); return; }
            const known = e instanceof ServiceError;
            json(res, known ? e.status : 500, { error: known ? e.code : 'server_error' }, e?.status === 429 ? { 'Retry-After': '60' } : {});
        }
    });
    server.requestTimeout = 15000; server.headersTimeout = 10000; server.keepAliveTimeout = 5000;
    return { server, store, close: async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); store.close(); } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    const directory = resolve(process.env.ARTOCORD_PRIVATE_DIR || 'private'); mkdirSync(directory, { recursive: true, mode: 0o700 });
    const config = JSON.parse(readFileSync(join(directory, 'server.json'), 'utf8'));
    if (process.env.PUBLIC_URL) config.publicUrl = process.env.PUBLIC_URL;
    if (process.env.BIND) config.bind = process.env.BIND;
    if (process.env.TRUST_PROXY === 'true') config.trustProxy = true;
    const service = createService(config, join(directory, 'licenses.db'));
    service.server.listen(config.port, config.bind, () => console.log('artocord licensing service ready:', config.publicUrl + '/admin/'));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => service.close().then(() => process.exit(0)));
}
