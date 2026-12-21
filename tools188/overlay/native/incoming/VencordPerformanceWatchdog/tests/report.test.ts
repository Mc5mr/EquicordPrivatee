import { describe, expect, it } from "vitest";
import { formatReportLines, reportTitle } from "@plugin/report";
import type { WindowSummary } from "@plugin/types";

const S: WindowSummary = {
    windowMs: 1000,
    gaps: { fps: 33, maxGap: 250, p95: 120, p99: 240, bucket50: 4, bucket100: 2, bucket250: 1, downtimeMs: 300 },
    longTasks: { count: 3, totalBlockMs: 210, maxBlockMs: 90 },
    timer: { maxDelayMs: 180, fires: 9 },
    longtaskSupported: true,
    visibility: { state: "visible", hidden: false, focused: true },
    heap: { usedMB: 512, totalMB: 780, limitMB: 4096 },
    offenders: [
        { source: "evil.js:1", callbackCount: 600, totalMs: 800, maxMs: 30, reschedulesPerSec: 600 },
        { source: "ok.js:2", callbackCount: 60, totalMs: 20, maxMs: 2, reschedulesPerSec: 60 }
    ],
    blockers: [
        { source: "[setTimeout] app.js:1:602185 poll", callbackCount: 3, totalMs: 240, maxMs: 200, reschedulesPerSec: 3 }
    ],
    loafSupported: true,
    sampled: true,
    unsampledMs: 12
};

describe("report formatting", () => {
    it("title reflects severity", () => {
        expect(reportTitle(true)).toContain("Watchdog");
        expect(reportTitle(false)).toContain("Watchdog");
    });

    it("first line summarizes cadence + blocking", () => {
        const lines = formatReportLines(S);
        expect(lines[0]).toContain("fps 33");
        expect(lines[0]).toContain("maxGap 250");
        expect(lines[0]).toContain("block 210");
    });

    it("first line includes loop lag, longtask-observer state, and visibility", () => {
        const lines = formatReportLines(S);
        expect(lines[0]).toContain("loopLag 180");
        expect(lines[0]).toContain("obs=on");
        expect(lines[0]).toContain("vis=visible");
        expect(lines[0]).toContain("foc=true");
    });

    it("shows obs=off when the longtask observer did not attach", () => {
        const lines = formatReportLines({ ...S, longtaskSupported: false });
        expect(lines[0]).toContain("obs=off");
    });

    it("shows heap usage when sampled and omits it when null", () => {
        expect(formatReportLines(S)[0]).toContain("heap=512/780MB");
        expect(formatReportLines({ ...S, heap: null })[0]).not.toContain("heap=");
    });

    it("reports loaf state and lists blocking scripts as the culprits", () => {
        const lines = formatReportLines(S);
        expect(lines[0]).toContain("loaf=on");
        const joined = lines.join("\n");
        expect(joined).toContain("blocker 1.");
        expect(joined).toContain("[setTimeout] app.js:1:602185 poll");
        expect(joined).toContain("240");
    });

    it("shows loaf=off and no blocker lines when LoAF is unavailable", () => {
        const lines = formatReportLines({ ...S, loafSupported: false, blockers: [] });
        expect(lines[0]).toContain("loaf=off");
        expect(lines.join("\n")).not.toContain("blocker 1.");
    });

    it("appends the classification when provided", () => {
        const lines = formatReportLines(S, "blocked");
        expect(lines[0]).toContain("BLOCKED");
    });

    it("omits the classification arrow when none is given", () => {
        const lines = formatReportLines(S);
        expect(lines[0]).not.toContain("→");
    });

    it("lists up to topN offenders with totals", () => {
        const lines = formatReportLines(S, undefined, 1);
        const joined = lines.join("\n");
        expect(joined).toContain("evil.js:1");
        expect(joined).toContain("800");
        expect(joined).not.toContain("ok.js:2");
    });

    it("notes sampling and unattributed time", () => {
        const joined = formatReportLines(S).join("\n");
        expect(joined.toLowerCase()).toContain("sampled");
    });

    it("handles no offenders", () => {
        const lines = formatReportLines({ ...S, offenders: [] });
        expect(lines.join("\n")).toContain("no attributed");
    });
});
