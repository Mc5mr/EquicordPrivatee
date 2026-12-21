import { describe, expect, it } from "vitest";
import { computeGapStats } from "@plugin/gapStats";

describe("computeGapStats", () => {
    it("computes fps from frameCount over the window", () => {
        const gaps = new Array(59).fill(16.7);
        const s = computeGapStats(gaps, 60, 1000);
        expect(s.fps).toBe(60);
        expect(s.maxGap).toBeCloseTo(16.7, 1);
        expect(s.bucket50).toBe(0);
    });

    it("counts gaps into >50/100/250 buckets", () => {
        const gaps = [16, 16, 60, 120, 300, 16];
        const s = computeGapStats(gaps, 7, 1000);
        expect(s.bucket50).toBe(3);   // 60, 120, 300
        expect(s.bucket100).toBe(2);  // 120, 300
        expect(s.bucket250).toBe(1);  // 300
        expect(s.maxGap).toBe(300);
    });

    it("computes p95/p99 by nearest-rank", () => {
        const gaps = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
        const s = computeGapStats(gaps, 101, 1000);
        expect(s.p95).toBe(95);
        expect(s.p99).toBe(99);
    });

    it("sums downtime as gap beyond the expected interval", () => {
        const gaps = [16.7, 50, 16.7]; // one 50ms gap ~= 33.3ms over budget
        const s = computeGapStats(gaps, 4, 1000, 16.7);
        expect(s.downtimeMs).toBeCloseTo(33.3, 1);
    });

    it("handles an empty window without NaN", () => {
        const s = computeGapStats([], 0, 1000);
        expect(s.fps).toBe(0);
        expect(s.maxGap).toBe(0);
        expect(s.p95).toBe(0);
        expect(s.downtimeMs).toBe(0);
    });
});
