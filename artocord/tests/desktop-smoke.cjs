/* SPDX-License-Identifier: GPL-3.0-or-later */
const { app, BrowserWindow, session, net } = require('electron');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const home = process.env.ARTOCORD_DESKTOP_TEST_HOME;
const profileRoot = path.join(home, 'app-data');
fs.mkdirSync(profileRoot, { recursive: true });
app.setPath('appData', profileRoot);
Object.defineProperty(process, 'resourcesPath', { value: path.join(home, 'resources') });
app.commandLine.appendSwitch('disable-gpu');
const wait = async (fn, timeout = 30000) => {
    const start = Date.now();
    while (!await fn()) {
        if (Date.now() - start > timeout) throw Error('Full desktop startup timed out: ' + JSON.stringify(BrowserWindow.getAllWindows().map(w => ({url:w.webContents.getURL(),visible:w.isVisible(),loading:w.webContents.isLoading()}))));
        await new Promise(resolve => setTimeout(resolve, 75));
    }
};
// Load the actual complete, compiled application entry, including its bootstrap and bundled core.
require(path.join(home, 'dist/js/main.js'));
app.whenReady().then(async () => {
    // A local fixture avoids depending on Discord availability or signing into a real account.
    await session.defaultSession.protocol.handle('https', request => {
        if (['discord.com','canary.discord.com','ptb.discord.com'].includes(new URL(request.url).hostname))
            return new Response('<!doctype html><html><head><title>Desktop startup fixture</title></head><body><main>Discord startup surface</main></body></html>', {
                headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'" }
            });
        return net.fetch(request, { bypassCustomProtocolHandlers: true });
    });
    if (process.env.ARTOCORD_DESKTOP_TEST_PASS === 'activation') {
        await wait(() => BrowserWindow.getAllWindows().some(w => w.webContents.getURL().endsWith('/license/index.html') && !w.webContents.isLoading()));
        const activation = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/license/index.html'));
        await activation.webContents.executeJavaScript('window.Artocord.activate('
            + JSON.stringify(process.env.ARTOCORD_DESKTOP_TEST_URL) + ','
            + JSON.stringify(process.env.ARTOCORD_DESKTOP_TEST_CODE) + ')').catch(error => {
                if (!/Render frame.*disposed|Object has been destroyed|WebFrameMain.*disposed/i.test(error.message)) throw error;
            });
    }
    await wait(() => BrowserWindow.getAllWindows().some(w => /^https:\/\/(?:canary\.|ptb\.)?discord\.com\//.test(w.webContents.getURL()) && w.isVisible() && !w.webContents.isLoading()));
    assert.equal(BrowserWindow.getAllWindows().some(w => w.webContents.getURL().endsWith('/license/index.html')), false);
    const main = BrowserWindow.getAllWindows().find(w => /^https:\/\/(?:canary\.|ptb\.)?discord\.com\//.test(w.webContents.getURL()));
    const prefs = main.webContents.getLastWebPreferences();
    assert.equal(prefs.sandbox, true); assert.equal(prefs.contextIsolation, true); assert.equal(prefs.nodeIntegration, false);
    console.log('ARTOCORD_DESKTOP_STARTUP_PASSED: ' + process.env.ARTOCORD_DESKTOP_TEST_PASS);
    app.exit(0);
}).catch(error => { console.error(error.stack); app.exit(1); });
setTimeout(() => { console.error('Full desktop test exceeded 45 seconds'); app.exit(1); }, 45000).unref();
