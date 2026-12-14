/* SPDX-License-Identifier: GPL-3.0-or-later */
import { app, BrowserWindow, ipcMain, safeStorage, net, powerMonitor } from 'electron';
import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { createIdentity, LicenseClient } from './common/license-client.mjs';
import { UpdateManager } from './common/update-manager.mjs';
import { DiscordUpdateMonitor } from './common/discord-updates.mjs';
import { discoverService } from './common/service-discovery.mjs';

const FEED = 'https://raw.githubusercontent.com/Mc5mr/EquicordPrivatee/main/artocord-updates/stable.json';
const STATIC = join(__dirname, '../../static/artocord');
const uiURL = name => 'equibop://static/artocord/' + name + '/index.html';
const TRUST = JSON.parse(readFileSync(join(STATIC, 'trust.json'), 'utf8'));
const STORAGE = join(app.getPath('userData'), 'activation.json');
let client, licenseWindow, updaterWindow, onReady, refreshTimer, expiryTimer, started = false;
let activationNotice = '';
let updates,discordUpdates,updateTimer,updateStartTimer;let defaultServer='http://127.0.0.1:17860';
const network = (url,options={}) => {const target=new URL(String(url));if(client?.valid()&&client.envelope&&target.origin===defaultServer&&target.pathname.startsWith('/updates/')){const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+Buffer.from(JSON.stringify(client.envelope)).toString('base64url'));options={...options,headers};}if(client?.valid()&&client.envelope&&defaultServer.startsWith('https:')&&target.origin==='https://github.com'&&/^\/Mc5mr\/EquicordPrivate\/releases\/download\/artocord-v\d+\/artocord-Setup-\d+\.\d+\.\d+\.exe$/.test(target.pathname)){const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+Buffer.from(JSON.stringify(client.envelope)).toString('base64url'));return net.fetch(defaultServer+'/updates/'+target.pathname.split('/').pop(),{...options,headers});}return net.fetch(url,options);};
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
function publishUpdate(update) { for (const window of BrowserWindow.getAllWindows()) { if (window === updaterWindow) { window.webContents.send('artocord:update', update); continue; } try { if (['discord.com','canary.discord.com','ptb.discord.com'].includes(new URL(window.webContents.getURL()).hostname)) window.webContents.send('artocord:update', update); } catch {} } }
function publishDiscordUpdate(state){for(const win of BrowserWindow.getAllWindows()){if(win===updaterWindow){win.webContents.send('artocord:discord-update',state);continue;}try{if(['discord.com','canary.discord.com','ptb.discord.com'].includes(new URL(win.webContents.getURL()).hostname))win.webContents.send('artocord:discord-update',state);}catch{}}}
async function checkBackgroundUpdates(){if(!isLicensed())return;if(['idle','current','unpublished','error'].includes(updates.snapshot().state))await updates.check();await discordUpdates.check();}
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
async function unlocked() {
    arm();
    try { await onReady(); }
    catch (error) { lock('تعذر فتح نافذة artocord: ' + error.message); throw error; }
    if (licenseWindow && !licenseWindow.isDestroyed()) licenseWindow.close();
    if(!updateTimer){updateStartTimer=setTimeout(()=>void checkBackgroundUpdates(),45000);updateTimer=setInterval(()=>void checkBackgroundUpdates(),15*60000);updateTimer.unref?.();}
}
export async function startArtocord(options) {
    if (started) return; started = true; onReady = options.onReady;
    const discoveryFile=join(app.getPath('userData'),'service-discovery.json');let cached;try{cached=JSON.parse(readFileSync(discoveryFile,'utf8'));}catch{}
    const discovery=await discoverService({fetch:network,publicKey:TRUST.licensePublicKey,cached});if(discovery){defaultServer=discovery.origin;mkdirSync(app.getPath('userData'),{recursive:true});writeFileSync(discoveryFile,JSON.stringify(discovery.envelope));const saved=storageRead();if(saved?.license&&saved.server!==defaultServer)storageWrite({...saved,server:defaultServer});}
    updates = new UpdateManager({
        version: app.getVersion(), publicKey: TRUST.updatePublicKey, feed: discovery?defaultServer+'/updates/stable.json':FEED, allowedOrigins:discovery?[defaultServer]:[],
        directory: join(app.getPath('userData'), 'updates'), fetch: network, notify: publishUpdate,
        launch: async file => {
            const child = spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: true });
            await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
            child.unref();
        }, quit: () => app.quit()
    });
    discordUpdates=new DiscordUpdateMonitor({fetch:network,notify:publishDiscordUpdate});
    const store = { read: storageRead, write: storageWrite };
    let error = '';
    try { const identity = createIdentity(store, safeStorage, hardwareId()); client = new LicenseClient({ identity, storage: store, secureStorage: safeStorage, publicKey: TRUST.licensePublicKey, fetch: network }); }
    catch (e) { error = e.message; }
    handler('license-info', e => allowedWindow(e, licenseWindow, 'license'), () => ({ server: storageRead()?.server || defaultServer, error: activationNotice || error }));
    handler('activate', e => allowedWindow(e, licenseWindow, 'license'), async (url, code) => { if (!client) throw Error(error || 'تعذر فتح هوية الجهاز.'); const result = await client.activate(url, code); await unlocked(); return result; });
    handler('retry-license', e => allowedWindow(e, licenseWindow, 'license'), async () => { if (!client) throw Error(error); await client.refresh(); await unlocked(); });
    handler('open-updater', e => ownDiscord(e) || allowedWindow(e, licenseWindow, 'license'), () => showArtocordUpdater());
    handler('update-state', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), () => updates.snapshot());
    handler('check-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), async () => {const [state]=await Promise.all([updates.check(),discordUpdates.check()]);return state;});
    handler('download-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), () => updates.downloadUpdate());
    handler('install-update', e => allowedWindow(e, updaterWindow, 'updater'), () => updates.install());
    handler('discord-update-state',e=>ownDiscord(e)||allowedWindow(e,updaterWindow,'updater'),()=>discordUpdates.snapshot());
    handler('apply-discord-update',e=>(ownDiscord(e)||allowedWindow(e,updaterWindow,'updater'))&&isLicensed(),()=>{discordUpdates.acknowledge();for(const win of BrowserWindow.getAllWindows()){try{if(['discord.com','canary.discord.com','ptb.discord.com'].includes(new URL(win.webContents.getURL()).hostname))win.webContents.reloadIgnoringCache();}catch{}}return true;});
    powerMonitor.on('resume', () => { if (!client) return; lock('جارٍ إعادة التحقق بعد استئناف الجهاز.'); client.refresh().then(unlocked).catch(e => showActivation(e.message)); });
    app.on('before-quit', () => { clearInterval(refreshTimer); clearTimeout(expiryTimer);clearInterval(updateTimer);clearTimeout(updateStartTimer); });
    if (client && storageRead()?.license) { showActivation('جارٍ التحقق من التفعيل المحفوظ…'); try { await client.refresh(); await unlocked(); return; } catch (e) { error = e.message; } }
    showActivation(error);
}
export function showArtocordUpdater() {
    if (updaterWindow && !updaterWindow.isDestroyed()) { updaterWindow.show(); updaterWindow.focus(); return; }
    updaterWindow = new BrowserWindow(windowOptions('artocord · Updater'));
    updaterWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); updaterWindow.webContents.on('will-navigate', event => event.preventDefault());
    updaterWindow.on('closed', () => { updaterWindow = undefined; }); updaterWindow.loadURL(uiURL('updater')).catch(error => { console.error('artocord updater window error:', error.message); if (updaterWindow && !updaterWindow.isDestroyed()) updaterWindow.destroy(); });
}
