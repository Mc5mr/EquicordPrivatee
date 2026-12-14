/* SPDX-License-Identifier: GPL-3.0-or-later */
import { readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPublicKey } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createService } from './main.mjs';
import { verifyServiceDiscovery } from '../common/service-discovery.mjs';
import { sha256 } from '../common/protocol.mjs';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function loadOwnerConfig(directory, trustFile) {
    let config, trust;
    try { config = JSON.parse(readFileSync(join(directory, 'server.json'), 'utf8')); }
    catch { throw Error('ضع مجلد private من حزمتك الخاصة بجانب Start-Admin.cmd. لا تولّد مفاتيح جديدة.'); }
    try { trust = JSON.parse(readFileSync(trustFile, 'utf8')); }
    catch { throw Error('ملف التحقق العام مفقود. أعد استخراج حزمة خادم الاشتراكات كاملة.'); }
    let derived;
    try { derived = createPublicKey(config.licensePrivateKey).export({ type: 'spki', format: 'pem' }); }
    catch { throw Error('مفتاح خادم التفعيل غير صالح. استعد حزمتك الخاصة الأصلية.'); }
    if (derived !== trust.licensePublicKey || config.licensePublicKey !== trust.licensePublicKey
        || config.updatePublicKey !== trust.updatePublicKey) throw Error('المفاتيح لا تطابق هذا التطبيق. استخدم حزمتك الخاصة الأصلية ولا تشغّل setup.');
    const url = new URL(config.publicUrl);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
        || !['127.0.0.1', 'localhost', '::1'].includes(config.bind)
        || Number(url.port || 80) !== config.port || config.trustProxy)
        throw Error('Start-Admin مخصص للتجربة على جهازك. إعداد HTTPS العام يُشغَّل من خادمك باستخدام Docker أو server/main.mjs.');
    return config;
}
function openBrowser(url) {
    if (process.platform !== 'win32') return;
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
        detached: true, stdio: 'ignore', windowsHide: true
    });
    child.on('error', () => console.log('افتح لوحة الإدارة في المتصفح:', url));
    child.unref();
}
export async function startLocalAdmin({ directory = resolve(process.env.ARTOCORD_PRIVATE_DIR || join(home, 'private')),
    trustFile = join(home, 'assets/trust.json'), open = openBrowser } = {}) {
    const config = loadOwnerConfig(directory, trustFile), admin = new URL('/admin/', config.publicUrl).href;
    const service = createService(config, join(directory, 'licenses.db'));
    try {
        await new Promise((ready, reject) => {
            service.server.once('error', reject);
            service.server.listen(config.port, config.bind, ready);
        });
    } catch (error) {
        service.store.close();
        if (error.code !== 'EADDRINUSE') throw error;
        let health;
        try { health = await (await fetch(new URL('/health', config.publicUrl), {
            redirect: 'error', signal: AbortSignal.timeout(2000)
        })).json(); } catch {}
        if (!health?.ok || health.app !== 'artocord' || health.licenseKeyFingerprint !== sha256(config.licensePublicKey))
            throw Error('المنفذ مشغول بخدمة أخرى. أغلقها ثم شغّل لوحة artocord مجددًا.');
        console.log('لوحة الإدارة تعمل مسبقًا:', admin); open(admin);
        return undefined;
    }
    console.log('artocord — لوحة الاشتراكات:', admin);
    console.log('كلمة الإدارة في private/OWNER-README.txt. أبقِ هذه النافذة مفتوحة أثناء التجربة.');
    console.log('عنوان التفعيل للتجربة على هذا الجهاز:', config.publicUrl);
    console.log('هذا العنوان محلي ولا يعمل على أجهزة المشتركين الآخرين.');
    open(admin);
    return service;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    try {
        let hosted;
        try{const config=loadOwnerConfig(join(home,'private'),join(home,'assets/trust.json'));const envelope=JSON.parse(readFileSync(join(home,'artocord-service.json'),'utf8'));hosted=verifyServiceDiscovery(envelope,config.licensePublicKey).origin;}catch{}
        if(hosted){console.log('artocord admin:',hosted+'/admin/');openBrowser(hosted+'/admin/');}
        const service = hosted?undefined:await startLocalAdmin();
        if (service) for (const signal of ['SIGINT', 'SIGTERM'])
            process.once(signal, () => service.close().then(() => process.exit(0)));
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}
