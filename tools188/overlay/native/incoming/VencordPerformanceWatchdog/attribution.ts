// Pure stack → source-key heuristic. No DOM/Vencord imports.
//
// Given a `new Error().stack` captured AT SCHEDULE TIME inside the monitor's own
// rAF/timer wrapper, derive a stable key for the code that scheduled the work.
//
// Contract: the stack is captured inside the wrapper, so the FIRST stack frame is
// always the monitor's own wrapper (the capture site). We drop that frame and key
// on the immediate caller — the code that actually called requestAnimationFrame /
// setTimeout. The key includes the COLUMN, which is essential: in a production
// Vencord build every plugin is bundled into one minified file
// (vencordDesktopRenderer.js) on line 1, so only the column distinguishes call
// sites. Resolve a production key (file:line:col) against the shipped .js.map, or
// run a dev build for readable names.

const INTERNAL_MARKERS = [
    "rafMonitor",
    "VencordPerformanceWatchdog",
    "/Vencord",
    "Vencord.js",
    "react-dom",
    "react.",
    "scheduler",
    "/react/"
];

// Matches "(url:line:col)" or "url:line:col" at the end of a stack frame.
const FRAME_RE = /(?:\()?((?:https?:\/\/|file:\/\/|blob:|webpack-internal:)?[^\s()]+?):(\d+):(\d+)\)?$/;

function basename(url: string): string {
    const noQuery = url.split("?")[0].split("#")[0];
    const parts = noQuery.split(/[\/\\]/);
    return parts[parts.length - 1] || noQuery;
}

function isInternal(url: string): boolean {
    return INTERNAL_MARKERS.some(m => url.includes(m));
}

interface Frame {
    file: string;
    line: string;
    col: string;
    internal: boolean;
}

function parseFrames(stack: string): Frame[] {
    const frames: Frame[] = [];
    for (const line of stack.split("\n")) {
        const m = FRAME_RE.exec(line.trim());
        if (!m) continue;
        const [, url, lineNo, col] = m;
        const file = basename(url).toLowerCase();
        if (!file || file === "<anonymous>") continue;
        frames.push({ file, line: lineNo, col, internal: isInternal(url) });
    }
    return frames;
}

export function stackToSourceKey(stack: string | undefined): string {
    if (!stack) return "(unknown)";
    const frames = parseFrames(stack);
    if (frames.length === 0) return "(unknown)";

    // Frame 0 is the monitor's own wrapper (the capture site) — drop it.
    const rest = frames.slice(1);
    if (rest.length === 0) return "(unknown)";

    // Prefer the first non-internal caller: in a dev build this skips React /
    // Vencord shared schedulers to reach the plugin; in a minified bundle the
    // markers are inert (one shared URL), so this is just the direct caller.
    // Fall back to the direct caller if every remaining frame looks internal.
    for (const f of rest) {
        if (f.internal) continue;
        return `${f.file}:${f.line}:${f.col}`;
    }
    const f = rest[0];
    return `${f.file}:${f.line}:${f.col}`;
}
