/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import { app, type IpcMainInvokeEvent } from "electron";
export function memory(event: IpcMainInvokeEvent) {
    try {
        if (event.senderFrame !== event.sender.mainFrame || !["https://discord.com", "https://canary.discord.com", "https://ptb.discord.com"].includes(new URL(event.senderFrame.url).origin)) return { ok: false as const };
        const processes = app.getAppMetrics();
        const workingKB = processes.reduce((n, p) => n + (Number.isFinite(p.memory.workingSetSize) ? p.memory.workingSetSize : 0), 0);
        const hasPrivate = processes.every(p => typeof p.memory.privateBytes === "number" && Number.isFinite(p.memory.privateBytes));
        const privateKB = hasPrivate ? processes.reduce((n, p) => n + (p.memory.privateBytes ?? 0), 0) : null;
        return { ok: true as const, processCount: processes.length, workingMB: workingKB / 1024, privateMB: privateKB === null ? null : privateKB / 1024 };
    } catch { return { ok: false as const }; }
}
