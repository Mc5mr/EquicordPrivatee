import { describe, expect, it } from "vitest";
import { initialEpisodeState } from "@plugin/types";

describe("harness", () => {
    it("imports shared types module", () => {
        const s = initialEpisodeState();
        expect(s.consecutiveBad).toBe(0);
        expect(s.inEpisode).toBe(false);
    });
});
