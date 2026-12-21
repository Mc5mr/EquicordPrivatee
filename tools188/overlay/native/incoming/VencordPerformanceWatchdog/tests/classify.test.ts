import { describe, expect, it } from "vitest";
import { classifyWindow } from "@plugin/classify";
import type { Thresholds, WindowSummary } from "@plugin/types";

const THR: Thresholds = {
    fpsFloor: 45,
    gapStallMs: 100,
    blockMsThreshold: 150,
    loopStallMs: 100,
    minBadWindows: 1,
    notifyCooldownMs: 15000
};

function summary(over: Partial<WindowSummary> = {}): WindowSummary {
    return {
        windowMs: 1000,
        gaps: { fps: 60, maxGap: 16, p95: 16, p99: 16, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 0 },
        longTasks: { count: 0, totalBlockMs: 0, maxBlockMs: 0 },
        timer: { maxDelayMs: 5, fires: 9 },
        longtaskSupported: true,
        visibility: { state: "visible", hidden: false, focused: true },
        heap: null,
        offenders: [],
        blockers: [],
        loafSupported: true,
        sampled: true,
        unsampledMs: 0,
        ...over
    };
}

// A stalled window (big rAF gap) shared by the discriminator cases below.
function stalled(over: Partial<WindowSummary> = {}): WindowSummary {
    return summary({
        gaps: { fps: 12, maxGap: 567, p95: 567, p99: 567, bucket50: 1, bucket100: 1, bucket250: 1, downtimeMs: 500 },
        ...over
    });
}

describe("classifyWindow", () => {
    it("returns ok for a healthy window", () => {
        expect(classifyWindow(summary(), THR)).toBe("ok");
    });

    it("returns hidden when a stalled window was not visible", () => {
        expect(classifyWindow(stalled({ visibility: { state: "hidden", hidden: true, focused: false } }), THR))
            .toBe("hidden");
    });

    it("returns throttled when rAF stalled but the event loop stayed alive", () => {
        // loopStallFloor = min(567/2, 100) = 100; a 10ms loop lag is well under it.
        expect(classifyWindow(stalled({ timer: { maxDelayMs: 10, fires: 9 } }), THR)).toBe("throttled");
    });

    it("returns frozen when the event loop also stalled with no long task", () => {
        expect(classifyWindow(
            stalled({ timer: { maxDelayMs: 460, fires: 4 }, longTasks: { count: 0, totalBlockMs: 0, maxBlockMs: 0 } }),
            THR
        )).toBe("frozen");
    });

    it("returns blocked when the loop stalled alongside a long JS task", () => {
        expect(classifyWindow(
            stalled({ timer: { maxDelayMs: 460, fires: 4 }, longTasks: { count: 1, totalBlockMs: 540, maxBlockMs: 540 } }),
            THR
        )).toBe("blocked");
    });

    it("calls it blocked on distributed long-task blocking even when the loop heartbeat sampled low", () => {
        // Several medium tasks totalling 251ms; no single 100ms heartbeat interval
        // caught a big lag (maxDelay 26), but the thread was clearly busy.
        const s = summary({
            gaps: { fps: 48, maxGap: 67, p95: 67, p99: 67, bucket50: 1, bucket100: 0, bucket250: 0, downtimeMs: 50 },
            longTasks: { count: 3, totalBlockMs: 251, maxBlockMs: 90 },
            timer: { maxDelayMs: 26, fires: 9 }
        });
        expect(classifyWindow(s, THR)).toBe("blocked");
    });

    it("calls it blocked when a heavy LoAF blocker stalled the loop with no long task", () => {
        // Rendering-bound block: longtask sees nothing (maxBlockMs 0) but LoAF
        // reports a 297ms layout/paint frame. The thread was busy, not frozen.
        const s = stalled({
            gaps: { fps: 40, maxGap: 50, p95: 50, p99: 50, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 0 },
            timer: { maxDelayMs: 199, fires: 6 },
            longTasks: { count: 0, totalBlockMs: 0, maxBlockMs: 0 },
            blockers: [{ source: "(non-script: layout/style/paint/gc)", callbackCount: 1, totalMs: 297, maxMs: 297, reschedulesPerSec: 1 }]
        });
        expect(classifyWindow(s, THR)).toBe("blocked");
    });

    it("flags an event-loop stall even when rAF cadence recovered", () => {
        // maxGap 50 (< gapStallMs) and fps 56 (>= floor) would otherwise read ok,
        // but a 130ms loop lag (> loopStallMs) means the thread stalled. No long
        // task observed => frozen.
        const s = summary({
            gaps: { fps: 56, maxGap: 50, p95: 17, p99: 50, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 0 },
            timer: { maxDelayMs: 130, fires: 8 },
            longTasks: { count: 0, totalBlockMs: 0, maxBlockMs: 0 }
        });
        expect(classifyWindow(s, THR)).toBe("frozen");
    });

    it("flags a low-fps window with a live loop as throttled, not blocked", () => {
        const s = summary({
            gaps: { fps: 30, maxGap: 40, p95: 30, p99: 40, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 120 },
            timer: { maxDelayMs: 5, fires: 9 }
        });
        expect(classifyWindow(s, THR)).toBe("throttled");
    });

    it("treats a long-task blocking trip with a stalled loop as blocked", () => {
        const s = summary({
            gaps: { fps: 58, maxGap: 40, p95: 20, p99: 40, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 0 },
            longTasks: { count: 2, totalBlockMs: 200, maxBlockMs: 160 },
            timer: { maxDelayMs: 160, fires: 8 }
        });
        // stalled via blockMsThreshold (200 > 150); loopStallFloor = min(40/2,100)=20; 160>=20 blocked.
        expect(classifyWindow(s, THR)).toBe("blocked");
    });
});
