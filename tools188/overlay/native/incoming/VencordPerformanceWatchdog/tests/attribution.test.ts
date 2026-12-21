import { describe, expect, it } from "vitest";
import { stackToSourceKey } from "@plugin/attribution";

describe("stackToSourceKey", () => {
    it("drops the wrapper frame and keys the first non-internal caller with file:line:col", () => {
        const stack = [
            "Error",
            "    at captureStack (https://discord.com/assets/rafMonitor.ts:10:5)",
            "    at wrapped (https://discord.com/assets/rafMonitor.ts:42:9)",
            "    at tick (https://discord.com/assets/SomePlugin.js:1234:11)",
            "    at runFrame (https://discord.com/assets/react-dom.abc.js:90:3)"
        ].join("\n");
        expect(stackToSourceKey(stack)).toBe("someplugin.js:1234:11");
    });

    it("skips React/Vencord-internal frames after the wrapper", () => {
        const stack = [
            "Error",
            "    at wrapped (https://discord.com/assets/rafMonitor.ts:42:9)",
            "    at scheduler (https://discord.com/assets/react-dom-scheduler.js:5:1)",
            "    at flush (https://discord.com/assets/Vencord.js:7:1)",
            "    at draw (https://discord.com/assets/MyPlugin.js:88:2)"
        ].join("\n");
        expect(stackToSourceKey(stack)).toBe("myplugin.js:88:2");
    });

    it("distinguishes call sites by column in a minified single-bundle build", () => {
        // Production: every plugin is one file on line 1; only the column differs.
        // Frame 0 is the monitor's wrapper (same column in both); frame 1 is the
        // distinct scheduling plugin.
        const pluginA = [
            "Error",
            "    at o (https://x/vencordDesktopRenderer.js:1:48010)",
            "    at d (https://x/vencordDesktopRenderer.js:1:96231)"
        ].join("\n");
        const pluginB = [
            "Error",
            "    at o (https://x/vencordDesktopRenderer.js:1:48010)",
            "    at f (https://x/vencordDesktopRenderer.js:1:77777)"
        ].join("\n");
        const keyA = stackToSourceKey(pluginA);
        const keyB = stackToSourceKey(pluginB);
        expect(keyA).toBe("vencorddesktoprenderer.js:1:96231");
        expect(keyB).toBe("vencorddesktoprenderer.js:1:77777");
        expect(keyA).not.toBe(keyB);
    });

    it("keys bare-url (function-less) minified frames", () => {
        const stack = [
            "Error",
            "    at https://discord.com/assets/rafMonitor.ts:42:9",
            "    at https://discord.com/assets/97531.a1b2c3.js:5:99999"
        ].join("\n");
        expect(stackToSourceKey(stack)).toBe("97531.a1b2c3.js:5:99999");
    });

    it("falls back to the direct caller when every frame after the wrapper is internal", () => {
        const stack = [
            "Error",
            "    at wrapped (https://discord.com/assets/rafMonitor.ts:42:9)",
            "    at tick (https://discord.com/assets/react-dom.js:5:1)"
        ].join("\n");
        expect(stackToSourceKey(stack)).toBe("react-dom.js:5:1");
    });

    it("returns (unknown) when no usable frame exists", () => {
        expect(stackToSourceKey(undefined)).toBe("(unknown)");
        expect(stackToSourceKey("Error\n    at <anonymous>")).toBe("(unknown)");
    });

    it("returns (unknown) when only the wrapper frame is present", () => {
        const stack = "Error\n    at wrapped (https://discord.com/assets/rafMonitor.ts:42:9)";
        expect(stackToSourceKey(stack)).toBe("(unknown)");
    });
});
