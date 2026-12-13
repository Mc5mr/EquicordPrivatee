/* SPDX-License-Identifier: GPL-3.0-or-later */
import { app, BrowserWindow, ipcMain, safeStorage, net, powerMonitor } from 'electron';
import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { createIdentity, LicenseClient } from './common/license-client.mjs';
import { verifyUpdate } from './common/protocol.mjs';
import { downloadVerified } from './common/download.mjs';

const FEED = 'https://raw.githubusercontent.com/Mc5mr/EquicordPrivatee/main/artocord-updates/stable.json';
const STATIC = join(__dirname, '../../static/artocord');
const uiURL = name => 'equibop://static/artocord/' + name + '/index.html';
const TRUST = JSON.parse(readFileSync(join(STATIC, 'trust.json'), 'utf8'));
const STORAGE = join(app.getPath('userData'), 'activation.json');
let client, licenseWindow, updaterWindow, onReady, refreshTimer, expiryTimer, started = false;
let activationNotice = '';
let update = { currentVersion: app.getVersion(), latestVersion: '', state: 'idle', progress: 0, notes: '', error: '' }, manifest, downloaded;
const network = (...args) => net.fetch(...args);
function storageRead() { try { const text = readFileSync(STORAGE, 'utf8'); if (text.length > 20000) throw Error(); return JSON.parse(text); } catch { return undefined; } }
function storageWrite(value) {
    mkdirSync(app.getPath('userData'), { recursive: true }); const temporary = STORAGE + '.' + randomUUID() + '.tmp';
    writeFileSync(temporary, JSON.stringify(value), { flag: 'wx', mode: 0o600 }); renameSync(temporary, STORAGE);
}
function hardwareId() {
    if (process.platform !== 'win32') throw Error('هذا الإصدار مخصص لويندوز.');
    const output = execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const match = output.match(/MachineGuid\s+REG_SZ\s+([a-f0-9-]{32,40})/i);
    if (!match) throw Error('تعذر التحقق من هوية الجهاز.');
    return createHash('sha256').update('artocord-device-v1:' + match[1].toLowerCase()).digest('hex');
}
export const isLicensed = () => !!client?.valid();
function allowedWindow(event, window, name) { return !!window && !window.isDestroyed() && event.sender === window.webContents && event.senderFrame === event.sender.mainFrame && event.senderFrame.url === uiURL(name); }
function ownDiscord(event) {
    if (event.senderFrame !== event.sender.mainFrame || !BrowserWindow.fromWebContents(event.sender)) return false;
    try { return ['https://discord.com','https://canary.discord.com','https://ptb.discord.com'].includes(new URL(event.senderFrame.url).origin); } catch { return false; }
}
function handler(name, guard, fn) { ipcMain.handle('artocord:' + name, (event, ...args) => { if (!guard(event)) throw Error('Access denied'); return fn(...args); }); }
function publishUpdate() { for (const window of BrowserWindow.getAllWindows()) { if (window === updaterWindow) { window.webContents.send('artocord:update', update); continue; } try { if (['discord.com','canary.discord.com','ptb.discord.com'].includes(new URL(window.webContents.getURL()).hostname)) window.webContents.send('artocord:update', update); } catch {} } }
function setUpdate(patch) { update = { ...update, ...patch }; publishUpdate(); }
function windowOptions(title) { return { title, width: 620, height: 650, minWidth: 480, minHeight: 500, autoHideMenuBar: true, icon: join(STATIC, 'icon.ico'), backgroundColor: '#0d1015', webPreferences: { preload: join(__dirname, 'artocordPreload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } }; }
export function showActivation(message = activationNotice) {
    activationNotice = String(message);
    if (licenseWindow && !licenseWindow.isDestroyed()) { if (!licenseWindow.webContents.isLoading()) licenseWindow.webContents.send('artocord:notice', activationNotice); licenseWindow.show(); licenseWindow.focus(); return; }
    licenseWindow = new BrowserWindow(windowOptions('artocord · التفعيل'));
    licenseWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    licenseWindow.webContents.on('will-navigate', event => event.preventDefault());
    licenseWindow.on('closed', () => { licenseWindow = undefined; });
    licenseWindow.loadURL(uiURL('license')).then(() => licenseWindow?.webContents.send('artocord:notice', activationNotice)).catch(error => { console.error('artocord startup error:', error.message); app.exit(1); });
}
function lock(reason) {
    client?.clear(); clearInterval(refreshTimer); clearTimeout(expiryTimer); refreshTimer = expiryTimer = undefined;
    showActivation(reason);
    for (const win of BrowserWindow.getAllWindows()) {
        if (win === licenseWindow || win === updaterWindow) continue;
        try { const u = new URL(win.webContents.getURL()); if (['discord.com','canary.discord.com','ptb.discord.com'].includes(u.hostname)) win.destroy(); } catch {}
    }
}
function arm() {
    clearInterval(refreshTimer); clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => lock('تعذر تجديد التحقق من الاشتراك. اتصل بالخادم ثم حاول مجددًا.'), Math.max(1, client.deadline - client.monotonic()));
    refreshTimer = setInterval(async () => { if (!client || client.inflight) return; try { await client.refresh(); arm(); } catch (e) { lock(e.message); } }, 60000);
}
async function unlocked() { arm(); await onReady(); if (licenseWindow && !licenseWindow.isDestroyed()) licenseWindow.close(); }
export async function startArtocord(options) {
    if (started) return; started = true; onReady = options.onReady;
    const store = { read: storageRead, write: storageWrite };
    let error = '';
    try { const identity = createIdentity(store, safeStorage, hardwareId()); client = new LicenseClient({ identity, storage: store, secureStorage: safeStorage, publicKey: TRUST.licensePublicKey, fetch: network }); }
    catch (e) { error = e.message; }
    handler('license-info', e => allowedWindow(e, licenseWindow, 'license'), () => ({ server: storageRead()?.server || 'http://127.0.0.1:17860', error: activationNotice || error }));
    handler('activate', e => allowedWindow(e, licenseWindow, 'license'), async (url, code) => { if (!client) throw Error(error || 'تعذر فتح هوية الجهاز.'); const result = await client.activate(url, code); await unlocked(); return result; });
    handler('retry-license', e => allowedWindow(e, licenseWindow, 'license'), async () => { if (!client) throw Error(error); await client.refresh(); await unlocked(); });
    handler('open-updater', e => ownDiscord(e) || allowedWindow(e, licenseWindow, 'license'), () => showArtocordUpdater());
    handler('update-state', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), () => update);
    handler('check-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), checkUpdate);
    handler('download-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), downloadUpdate);
    handler('install-update', e => allowedWindow(e, updaterWindow, 'updater'), installUpdate);
    powerMonitor.on('resume', () => { if (!client) return; lock('جارٍ إعادة التحقق بعد استئناف الجهاز.'); client.refresh().then(unlocked).catch(e => showActivation(e.message)); });
    app.on('before-quit', () => { clearInterval(refreshTimer); clearTimeout(expiryTimer); });
    if (client && storageRead()?.license) { showActivation('جارٍ التحقق من التفعيل المحفوظ…'); try { await client.refresh(); await unlocked(); return; } catch (e) { error = e.message; } }
    showActivation(error);
}
export function showArtocordUpdater() {
    if (updaterWindow && !updaterWindow.isDestroyed()) { updaterWindow.show(); updaterWindow.focus(); return; }
    updaterWindow = new BrowserWindow(windowOptions('artocord · Updater'));
    updaterWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); updaterWindow.webContents.on('will-navigate', event => event.preventDefault());
    updaterWindow.on('closed', () => { updaterWindow = undefined; }); updaterWindow.loadURL(uiURL('updater')).catch(error => { console.error('artocord updater window error:', error.message); if (updaterWindow && !updaterWindow.isDestroyed()) updaterWindow.destroy(); });
}
async function checkUpdate() {
    if (['checking','downloading','installing'].includes(update.state)) return update;
    setUpdate({ state: 'checking', error: '' });
    try {
        const response = await network(FEED, { redirect: 'error', signal: AbortSignal.timeout(15000), cache: 'no-store' });
        if (response.status === 404) { setUpdate({ state: 'current', latestVersion: update.currentVersion }); return update; }
        if (!response.ok) throw Error('تعذر الاتصال بخادم التحديث.');
        const text = await response.text(); if (text.length > 100000) throw Error('استجابة التحديث غير صالحة.');
        const envelope = JSON.parse(text);
        // The current signed manifest can legitimately describe this version.
        const { openEnvelope, compareVersions } = await import('./common/protocol.mjs');
        const offered = openEnvelope(envelope, TRUST.updatePublicKey);
        if (offered.app !== 'com.mc5mr.artocord' || typeof offered.version !== 'string') throw Error('ملف تحديث غير صالح.');
        if (compareVersions(offered.version, app.getVersion()) <= 0) { manifest = undefined; setUpdate({ state: 'current', latestVersion: app.getVersion(), notes: offered.notes || '' }); return update; }
        manifest = verifyUpdate(envelope, TRUST.updatePublicKey, app.getVersion()); downloaded = undefined;
        setUpdate({ state: 'available', latestVersion: manifest.version, notes: manifest.notes, progress: 0 });
    } catch (e) { setUpdate({ state: 'error', error: e.message }); }
    return update;
}
async function downloadUpdate() {
    if (update.state !== 'available' || !manifest) throw Error('تحقق من التحديثات أولًا.');
    setUpdate({ state: 'downloading', progress: 0, error: '' });
    try { downloaded = await downloadVerified(manifest.asset, join(app.getPath('userData'), 'updates'), { fetch: network, progress: progress => setUpdate({ progress }) }); setUpdate({ state: 'ready', progress: 100 }); }
    catch (e) { downloaded = undefined; setUpdate({ state: 'error', error: e.message }); }
    return update;
}
async function installUpdate() {
    if (update.state !== 'ready' || !manifest || !downloaded) throw Error('حمّل التحديث وتحقق منه أولًا.');
    const hash = createHash('sha256'); let size = 0;
    for await (const chunk of createReadStream(downloaded)) { size += chunk.length; hash.update(chunk); }
    if (size !== manifest.asset.size || hash.digest('hex') !== manifest.asset.sha256) { setUpdate({ state: 'error', error: 'ملف التحديث تغير بعد تحميله.' }); throw Error(update.error); }
    setUpdate({ state: 'installing' });
    const child = spawn(downloaded, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: true });
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); }); child.unref(); app.quit();
}
