// Pure formatter shared by the notification body and the debug log line.
// No DOM/Vencord imports.
import type { StallClass, WindowSummary } from "./types";

export function reportTitle(isBad: boolean): string {
    return isBad ? "⚠ Performance Watchdog" : "Performance Watchdog";
}

function round(n: number): number {
    return Math.round(n);
}

export function formatReportLines(
    summary: WindowSummary,
    classification?: StallClass,
    topN = 3
): string[] {
    const g = summary.gaps;
    const lt = summary.longTasks;
    const v = summary.visibility;
    const cls = classification ? ` → ${classification.toUpperCase()}` : "";
    const lines: string[] = [];
    lines.push(
        `fps ${g.fps} · maxGap ${round(g.maxGap)}ms · p95 ${round(g.p95)}ms · ` +
        `loopLag ${round(summary.timer.maxDelayMs)}ms · ` +
        `block ${round(lt.totalBlockMs)}ms (${lt.count}lt, obs=${summary.longtaskSupported ? "on" : "off"}) · ` +
        `loaf=${summary.loafSupported ? "on" : "off"} · ` +
        (summary.heap ? `heap=${summary.heap.usedMB}/${summary.heap.totalMB}MB · ` : "") +
        `vis=${v.state}/foc=${v.focused ? "true" : "false"}${cls}`
    );

    // Blocking scripts (Long-Animation-Frame attribution) — the actual culprits
    // behind a BLOCKED window, since the rAF table can't see non-rAF blocking.
    const blk = summary.blockers.slice(0, topN);
    for (let i = 0; i < blk.length; i++) {
        const b = blk[i];
        lines.push(
            `blocker ${i + 1}. ${b.source} — ${round(b.totalMs)}ms total, ${round(b.maxMs)}ms max, ${b.callbackCount}×`
        );
    }

    if (summary.offenders.length === 0) {
        lines.push(summary.sampled ? "no attributed rAF offenders this window" : "attribution off (captureStacks disabled)");
        return lines;
    }

    const top = summary.offenders.slice(0, topN);
    for (let i = 0; i < top.length; i++) {
        const o = top[i];
        lines.push(
            `${i + 1}. ${o.source} — ${round(o.totalMs)}ms total, ${round(o.maxMs)}ms max, ${o.callbackCount} cbs`
        );
    }
    if (summary.sampled) {
        lines.push(`(sampled attribution; ${round(summary.unsampledMs)}ms unattributed)`);
    }
    return lines;
}
