/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const read = file => {
    try {
        if (!fs.lstatSync(file).isFile() || fs.statSync(file).size > 2048) return;
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
};
function write(file, data) {
    const tmp = file + '.' + randomUUID() + '.tmp';
    try {
        fs.writeFileSync(tmp, JSON.stringify(data), {flag:'wx'});
        fs.renameSync(tmp, file);
    } finally { try { fs.unlinkSync(tmp); } catch {} }
}
function live(pid) {
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; }
}
export function activeHost(root) {
    return live(read(join(root, 'kyvecord-running.json'))?.pid);
}
export function markHost(app,root) {
    const file = join(root, 'kyvecord-running.json');
    try { write(file,{pid:process.pid}); } catch { return; }
    app.once('will-quit', () => {
        if (read(file)?.pid === process.pid) try { fs.unlinkSync(file); } catch {}
    });
}
// Runs only in the per-channel gateway after a successful licence refresh.
// Manual updates remain available after an interrupted install. Avoid a restart
// loop if a setup exits successfully without actually installing the update.
export async function startupUpdate({manager,cache,running,licensed,render,now=Date.now}) {
    const marker = join(cache,'startup-attempt.json');
    if (!licensed() || running()) return false;
    try {
        const state = await manager.check({timeout:4500});
        if (state.state !== 'available') return false;
        const attempt = read(marker);
        if (attempt?.from === state.currentVersion && attempt.to === state.latestVersion &&
            now() - attempt.time >= 0 && now() - attempt.time < 6*3600000) return false;
        if (!licensed() || running()) return false;
        fs.mkdirSync(cache,{recursive:true});
        write(marker,{from:state.currentVersion,to:state.latestVersion,time:now()});
        render({step:'update',percent:0});
        const result = await manager.downloadUpdate();
        if (result.state !== 'ready' || !licensed() || running()) return false;
        render({step:'install',percent:100});
        const handoff = await manager.install();
        return handoff.state === 'installing';
    } catch { return false; }
}
