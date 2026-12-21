import { describe, expect, it } from "vitest";
import { createAggregator } from "@plugin/aggregator";

describe("createAggregator", () => {
    it("aggregates count, total, and max per source", () => {
        const a = createAggregator();
        a.record("plugin-a.js:1", 5);
        a.record("plugin-a.js:1", 15);
        a.record("plugin-b.js:2", 3);
        const rows = a.rank(1000);
        expect(rows[0]).toEqual({
            source: "plugin-a.js:1",
            callbackCount: 2,
            totalMs: 20,
            maxMs: 15,
            reschedulesPerSec: 2
        });
        expect(rows[1].source).toBe("plugin-b.js:2");
    });

    it("sorts by totalMs desc, ties by source asc", () => {
        const a = createAggregator();
        a.record("zzz.js:1", 10);
        a.record("aaa.js:1", 10);
        const rows = a.rank(1000);
        expect(rows.map(r => r.source)).toEqual(["aaa.js:1", "zzz.js:1"]);
    });

    it("reset clears all state", () => {
        const a = createAggregator();
        a.record("x.js:1", 4);
        a.reset();
        expect(a.rank(1000)).toEqual([]);
    });

    it("scales reschedulesPerSec by window length", () => {
        const a = createAggregator();
        a.record("x.js:1", 1);
        a.record("x.js:1", 1);
        expect(a.rank(2000)[0].reschedulesPerSec).toBe(1);
    });
});
