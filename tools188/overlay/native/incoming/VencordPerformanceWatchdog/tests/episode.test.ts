import { describe, expect, it } from "vitest";
import { evaluateWindow } from "@plugin/episode";
import { initialEpisodeState, type Thresholds, type WindowSummary } from "@plugin/types";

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
        timer: { maxDelayMs: 0, fires: 9 },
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

describe("evaluateWindow", () => {
    it("good window does not fire", () => {
        const d = evaluateWindow(summary(), THR, initialEpisodeState(), 1000);
        expect(d.isBad).toBe(false);
        expect(d.fire).toBe(false);
        expect(d.nextState.consecutiveBad).toBe(0);
    });

    it("low fps trips a bad window and fires when minBadWindows=1", () => {
        const bad = summary({
            gaps: { fps: 33, maxGap: 40, p95: 40, p99: 40, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 200 },
            offenders: [{ source: "evil.js:1", callbackCount: 600, totalMs: 800, maxMs: 30, reschedulesPerSec: 600 }]
        });
        const d = evaluateWindow(bad, THR, initialEpisodeState(), 1000);
        expect(d.isBad).toBe(true);
        expect(d.fire).toBe(true);
        expect(d.topSource).toBe("evil.js:1");
        expect(d.nextState.inEpisode).toBe(true);
    });

    it("requires minBadWindows consecutive bad windows before firing", () => {
        const thr = { ...THR, minBadWindows: 2 };
        const bad = summary({ gaps: { ...summary().gaps, fps: 30 } });
        const d1 = evaluateWindow(bad, thr, initialEpisodeState(), 1000);
        expect(d1.isBad).toBe(true);
        expect(d1.fire).toBe(false);
        expect(d1.nextState.consecutiveBad).toBe(1);
        const d2 = evaluateWindow(bad, thr, d1.nextState, 2000);
        expect(d2.fire).toBe(true);
    });

    it("suppresses a repeat notification for the same source within cooldown", () => {
        const bad = summary({
            gaps: { ...summary().gaps, fps: 30 },
            offenders: [{ source: "evil.js:1", callbackCount: 1, totalMs: 9, maxMs: 9, reschedulesPerSec: 1 }]
        });
        const d1 = evaluateWindow(bad, THR, initialEpisodeState(), 1000);
        expect(d1.fire).toBe(true);
        const d2 = evaluateWindow(bad, THR, d1.nextState, 5000); // 4s later < 15s cooldown
        expect(d2.fire).toBe(false);
        const d3 = evaluateWindow(bad, THR, d2.nextState, 17000); // 16s after first
        expect(d3.fire).toBe(true);
    });

    it("a good window clears the episode and bad-window counter", () => {
        const bad = summary({ gaps: { ...summary().gaps, fps: 30 } });
        const d1 = evaluateWindow(bad, THR, initialEpisodeState(), 1000);
        const d2 = evaluateWindow(summary(), THR, d1.nextState, 2000);
        expect(d2.isBad).toBe(false);
        expect(d2.nextState.inEpisode).toBe(false);
        expect(d2.nextState.consecutiveBad).toBe(0);
    });

    it("trips on a single long stall gap even at ok fps", () => {
        const d = evaluateWindow(
            summary({ gaps: { ...summary().gaps, maxGap: 250 } }),
            THR, initialEpisodeState(), 1000
        );
        expect(d.isBad).toBe(true);
    });
});
