// Runs in the Electron main process. Auto-exposed to the renderer as
// VencordNative.pluginHelpers.VencordPerformanceWatchdog.<method>.
//
// A single append-only log file per opened handle. Mirrors
// DiscordStreamArchiver/native.ts: lazy directory creation, serialized writes,
// best-effort so logging never throws into the renderer hot path.

import * as fsp from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { IpcMainInvokeEvent } from "electron";
import { app, shell } from "electron";

interface Handle {
    filePath: string;
    fd: fsp.FileHandle;
    writeQueue: Promise<void>;
    closed: boolean;
}

const handles = new Map<number, Handle>();
let nextHandle = 1;

app?.on("will-quit", async () => {
    for (const [id] of handles) {
        try { await closeLog(null as any, id); } catch { /* best-effort */ }
    }
});

function defaultLogDir(): string {
    const home = os.homedir();
    const mediaFolder = process.platform === "darwin" ? "Movies" : "Videos";
    return path.join(home, mediaFolder, "VencordPerfWatchdog");
}

function resolveLogPath(requested: string): string {
    const trimmed = requested && requested.trim() ? requested.trim() : "";
    if (!trimmed) return path.join(defaultLogDir(), "watchdog.log");
    // A bare name (no separator) is anchored under the default dir.
    if (!trimmed.includes("/") && !trimmed.includes("\\")) {
        return path.join(defaultLogDir(), trimmed);
    }
    return trimmed;
}

function enqueue<T>(h: Handle, op: () => Promise<T>): Promise<T> {
    const next = h.writeQueue.then(op, op);
    h.writeQueue = next.then(() => undefined, () => undefined);
    return next;
}

export async function openLog(_: IpcMainInvokeEvent, requestedPath: string): Promise<number> {
    const filePath = resolveLogPath(requestedPath);
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    const fd = await fsp.open(filePath, "a");
    const id = nextHandle++;
    handles.set(id, { filePath, fd, writeQueue: Promise.resolve(), closed: false });
    return id;
}

export async function appendLog(_: IpcMainInvokeEvent, id: number, line: string): Promise<void> {
    const h = handles.get(id);
    if (!h || h.closed) return; // best-effort: never throw into the renderer
    await enqueue(h, async () => {
        await h.fd.write(`${new Date().toISOString()} ${line}\n`);
    });
}

export async function closeLog(_: IpcMainInvokeEvent | null, id: number): Promise<void> {
    const h = handles.get(id);
    if (!h || h.closed) return;
    h.closed = true;
    await enqueue(h, async () => { await h.fd.close(); });
    handles.delete(id);
}

export async function revealLog(_: IpcMainInvokeEvent, id: number): Promise<void> {
    const h = handles.get(id);
    if (!h) return;
    shell.showItemInFolder(h.filePath);
}
