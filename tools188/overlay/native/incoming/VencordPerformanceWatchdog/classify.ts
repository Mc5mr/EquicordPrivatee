// Pure stall classifier. No DOM/Vencord imports.
//
// Decision order for a stalled window:
//   1. hidden    — the window was hidden/occluded (expected throttling).
//   2. blocked   — there is on-thread WORK evidence (a long JS task, total
//                  long-task blocking, or a heavy Long-Animation-Frame including
//                  rendering/layout/paint). The thread was busy doing attributable
//                  work — checked FIRST, because the loop heartbeat can miss
//                  distributed blocking (several medium tasks no single sample caught).
//   3. frozen    — no work evidence, but the event loop itself stalled: the renderer
//                  was descheduled/frozen by the OS/Electron.
//   4. throttled — no work evidence and the loop stayed alive: rAF frames simply
//                  weren't delivered (compositor/vsync/GPU), thread idle.
import type { StallClass, Thresholds, WindowSummary } from "./types";

export function classifyWindow(s: WindowSummary, thr: Thresholds): StallClass {
    const gap = s.gaps.maxGap;
    const stalled =
        s.gaps.fps < thr.fpsFloor ||
        gap > thr.gapStallMs ||
        s.longTasks.totalBlockMs > thr.blockMsThreshold ||
        s.timer.maxDelayMs > thr.loopStallMs;
    if (!stalled) return "ok";

    if (s.visibility.hidden || s.visibility.state !== "visible") return "hidden";

    // On-thread work evidence => blocked, independent of how the loop heartbeat
    // sampled. Uses total long-task blocking (catches distributed blocking), the
    // single worst long task, and the heaviest LoAF blocker (covers rendering/
    // layout/paint/GC that longtask alone misses).
    const blockingFloor = Math.min(gap, thr.gapStallMs);
    const topBlocker = s.blockers.length > 0 ? s.blockers[0].totalMs : 0;
    const workEvidence = Math.max(s.longTasks.totalBlockMs, s.longTasks.maxBlockMs, topBlocker);
    if (workEvidence >= blockingFloor) return "blocked";

    // No attributable work. A stalled event loop => frozen; otherwise rAF throttling.
    const loopStalled = s.timer.maxDelayMs >= Math.min(gap / 2, thr.gapStallMs);
    return loopStalled ? "frozen" : "throttled";
}
