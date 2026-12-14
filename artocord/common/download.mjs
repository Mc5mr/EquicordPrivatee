/* SPDX-License-Identifier: GPL-3.0-or-later */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
const hosts = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
export async function downloadVerified(asset, directory, { fetch = globalThis.fetch, progress = () => {}, allowedOrigins = [] } = {}) {
    await mkdir(directory, { recursive: true });
    const temporary = join(directory, randomUUID() + '.part'), destination = join(directory, randomUUID() + '.exe');
    let file, response, url = new URL(asset.url);
    try {
        for (let redirect = 0; redirect <= 5; redirect++) {
            if (url.protocol !== 'https:' || (!hosts.has(url.hostname)&&!allowedOrigins.includes(url.origin)) || url.username || url.password || url.port) throw Error('Untrusted download redirect');
            response = await fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(600000) });
            if (![301,302,303,307,308].includes(response.status)) break;
            const next = response.headers.get('location'); await response.body?.cancel();
            if (!next || redirect === 5) throw Error('Too many download redirects'); url = new URL(next, url);
        }
        if (response.status !== 200 || !response.body) throw Error('تعذر تحميل التحديث.');
        file = await open(temporary, 'wx', 0o600); const hash = createHash('sha256'); let size = 0, percent = -1;
        for await (const data of response.body) {
            size += data.length; if (size > asset.size) throw Error('حجم التحديث لا يطابق الملف الموقّع.');
            hash.update(data); let offset = 0; while (offset < data.length) { const written = await file.write(data, offset, data.length - offset); if (!written.bytesWritten) throw Error('تعذر حفظ التحديث.'); offset += written.bytesWritten; } const next = Math.floor(size / asset.size * 100);
            if (next !== percent) { percent = next; progress(next); }
        }
        await file.sync(); await file.close(); file = undefined;
        if (size !== asset.size || hash.digest('hex') !== asset.sha256) throw Error('فشل التحقق من سلامة التحديث.');
        await rename(temporary, destination); return destination;
    } catch (error) { await file?.close().catch(() => {}); await unlink(temporary).catch(() => {}); throw error; }
}
