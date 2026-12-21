// Pure per-source cost accumulator. No DOM/Vencord imports. Uses parallel
// number maps (not an object per call) to stay allocation-light on the hot path.
import type { OffenderRow } from "./types";

export interface Aggregator {
    record(key: string, durationMs: number): void;
    rank(windowMs: number): OffenderRow[];
    reset(): void;
}

export function createAggregator(): Aggregator {
    const count = new Map<string, number>();
    const total = new Map<string, number>();
    const max = new Map<string, number>();

    function record(key: string, durationMs: number): void {
        count.set(key, (count.get(key) ?? 0) + 1);
        total.set(key, (total.get(key) ?? 0) + durationMs);
        const m = max.get(key) ?? 0;
        if (durationMs > m) max.set(key, durationMs);
    }

    function rank(windowMs: number): OffenderRow[] {
        const seconds = windowMs > 0 ? windowMs / 1000 : 1;
        const rows: OffenderRow[] = [];
        for (const [source, callbackCount] of count) {
            rows.push({
                source,
                callbackCount,
                totalMs: total.get(source) ?? 0,
                maxMs: max.get(source) ?? 0,
                reschedulesPerSec: callbackCount / seconds
            });
        }
        rows.sort((a, b) =>
            b.totalMs - a.totalMs || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0)
        );
        return rows;
    }

    function reset(): void {
        count.clear();
        total.clear();
        max.clear();
    }

    return { record, rank, reset };
}
