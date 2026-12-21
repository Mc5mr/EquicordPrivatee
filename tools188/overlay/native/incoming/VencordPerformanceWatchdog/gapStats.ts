// Pure inter-frame cadence math. No DOM/Vencord imports.
import type { GapStats } from "./types";

function percentileNearestRank(sorted: number[], p: number): number {
    if (sorted.length === 0) return 0;
    // Nearest-rank: rank = ceil(p/100 * N), clamped to [1, N].
    const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
    return sorted[rank - 1];
}

export function computeGapStats(
    gaps: number[],
    frameCount: number,
    windowMs: number,
    expectedIntervalMs: number = 1000 / 60
): GapStats {
    const seconds = windowMs > 0 ? windowMs / 1000 : 0;
    const fps = seconds > 0 ? Math.round(frameCount / seconds) : 0;

    let maxGap = 0;
    let bucket50 = 0;
    let bucket100 = 0;
    let bucket250 = 0;
    let downtimeMs = 0;
    for (const g of gaps) {
        if (g > maxGap) maxGap = g;
        if (g > 50) bucket50++;
        if (g > 100) bucket100++;
        if (g > 250) bucket250++;
        const over = g - expectedIntervalMs;
        if (over > 0) downtimeMs += over;
    }

    const sorted = gaps.slice().sort((a, b) => a - b);
    return {
        fps,
        maxGap,
        p95: percentileNearestRank(sorted, 95),
        p99: percentileNearestRank(sorted, 99),
        bucket50,
        bucket100,
        bucket250,
        downtimeMs
    };
}
