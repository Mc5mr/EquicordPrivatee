/* SPDX-License-Identifier: GPL-3.0-or-later */
// Electron reports KiB. Do not expose paths, pids or page titles to the client.
export function memorySnapshot(processes) {
    const groups = new Map();
    for (const { type, memory } of processes) {
        const name = ["Browser", "Tab", "GPU", "Utility"].includes(type)
            ? type
            : "Other";
        const row = groups.get(name) ?? {
            name,
            count: 0,
            resident: 0,
            privateKiB: 0,
        };
        row.count++;
        if (
            Number.isSafeInteger(memory?.workingSetSize) &&
            memory.workingSetSize >= 0
        )
            row.resident += memory.workingSetSize;
        if (
            !Number.isSafeInteger(memory?.privateBytes) ||
            memory.privateBytes < 0
        )
            row.privateKiB = null;
        else if (row.privateKiB !== null) row.privateKiB += memory.privateBytes;
        groups.set(name, row);
    }
    return [...groups.values()].sort((a, b) => b.resident - a.resident);
}

// Two snapshots only when the user requests a measurement.
export async function usage(
    read,
    wait = () => new Promise((resolve) => setTimeout(resolve, 1100)),
) {
    const start = read();
    const cpu = new Map(start.map((p) => [p.pid, p.cpu?.cumulativeCPUUsage]));
    const begin = performance.now();
    await wait();
    const end = read(),
        seconds = (performance.now() - begin) / 1000;
    let count = 0,
        total = 0;
    for (const p of end) {
        const delta = p.cpu?.cumulativeCPUUsage - cpu.get(p.pid);
        if (Number.isFinite(delta) && delta >= 0) {
            count++;
            total += delta;
        }
    }
    return {
        rows: memorySnapshot(end),
        corePercent:
            count && seconds > 0
                ? Math.round((total * 1000) / seconds) / 10
                : null,
    };
}
