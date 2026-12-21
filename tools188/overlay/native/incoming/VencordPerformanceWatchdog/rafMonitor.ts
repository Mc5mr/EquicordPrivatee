// Runtime sensor core. Wraps window.requestAnimationFrame/cancelAnimationFrame
// (and optionally timers), runs an own heartbeat for cadence, observes
// longtasks, and flushes a WindowSummary every sampleWindowMs. Restores every
// patched global on uninstall(). Keep the per-frame path allocation-light.

import { createAggregator } from "./aggregator";
import { computeGapStats } from "./gapStats";
import { stackToSourceKey } from "./attribution";
import type { HeapInfo, LongTaskTotals, TimerStats, VisibilityInfo, WindowSummary } from "./types";

export interface MonitorConfig {
    sampleWindowMs: number;
    captureStacks: boolean;
    stackSampleRate: number;
    trackTimers: boolean;
}

export interface MonitorHandle {
    uninstall(): void;
    getLastSummary(): WindowSummary | null;
}

const EXPECTED_INTERVAL_MS = 1000 / 60;
// Independent event-loop heartbeat interval. Fine enough to resolve sub-second
// stalls, coarse enough to be free (10 fires/sec, a few number ops each).
const TIMER_HEARTBEAT_MS = 100;

function readVisibility(): VisibilityInfo {
    if (typeof document === "undefined") return { state: "unknown", hidden: false, focused: false };
    return {
        state: document.visibilityState,
        hidden: document.hidden,
        focused: typeof document.hasFocus === "function" ? document.hasFocus() : false
    };
}

function readHeap(): HeapInfo | null {
    const mem = (performance as unknown as {
        memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
    }).memory;
    if (!mem) return null;
    const mb = (b: number) => Math.round(b / (1024 * 1024));
    return { usedMB: mb(mem.usedJSHeapSize), totalMB: mb(mem.totalJSHeapSize), limitMB: mb(mem.jsHeapSizeLimit) };
}

// Minimal shapes for the Long Animation Frames API (not in the TS DOM lib yet).
interface LoafScript {
    sourceURL?: string;
    sourceFunctionName?: string;
    sourceCharPosition?: number;
    invokerType?: string;
    invoker?: string;
    duration?: number;
    forcedStyleAndLayoutDuration?: number; // time this script forced synchronous layout
}
interface LoafEntry {
    scripts?: LoafScript[];
    blockingDuration?: number;
    duration?: number;
    startTime?: number;
    styleAndLayoutStart?: number; // when the frame's style+layout phase began
}

function basename(url: string): string {
    const noQuery = url.split("?")[0].split("#")[0];
    const parts = noQuery.split(/[/\\]/);
    return parts[parts.length - 1] || noQuery;
}

// Where a script lives: file:charPosition function. In a minified bundle the char
// position is the only thing distinguishing call sites (resolve via source map).
// The file basename also reveals origin: vencorddesktoprenderer.js = Vencord/a
// plugin; web.<hash>.js / <hash>.js = Discord's own bundle.
function loafLocation(sc: LoafScript): string {
    const file = sc.sourceURL ? basename(sc.sourceURL) : (sc.invoker || "(anonymous)");
    const pos = sc.sourceCharPosition !== undefined ? `:${sc.sourceCharPosition}` : "";
    const fn = sc.sourceFunctionName ? ` ${sc.sourceFunctionName}` : "";
    return `${file}${pos}${fn}`;
}

// A blocking-script key: how it was invoked + where it lives.
function loafScriptKey(sc: LoafScript): string {
    return `[${sc.invokerType || "?"}] ${loafLocation(sc)}`;
}

export function installMonitor(
    getConfig: () => MonitorConfig,
    onWindow: (s: WindowSummary) => void
): MonitorHandle {
    const realRaf = window.requestAnimationFrame.bind(window);
    const realCaf = window.cancelAnimationFrame.bind(window);
    const realSetTimeout = window.setTimeout;
    const realSetInterval = window.setInterval;

    const agg = createAggregator();
    const loafAgg = createAggregator(); // Long-Animation-Frame blocking scripts

    // Per-window mutable accumulators (reused; not reallocated per frame).
    let gaps: number[] = [];
    let frameCount = 0;
    let unsampledMs = 0;
    let rafSampleCounter = 0;
    let timerSampleCounter = 0;

    let longCount = 0;
    let longTotalMs = 0;
    let longMaxMs = 0;
    let longtaskSupported = false;
    let loafSupported = false;

    // Independent event-loop heartbeat accumulators (per window).
    let maxTimerDelay = 0;
    let timerFires = 0;
    let lastTimerTs = performance.now();

    let lastTickTs = 0;
    let windowStartTs = performance.now();
    let lastSummary: WindowSummary | null = null;

    // --- rAF wrapper (the hot path) ----------------------------------------
    const rafWrapper: typeof window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
        const cfg = getConfig();
        let key: string | null = null;
        if (cfg.captureStacks) {
            rafSampleCounter++;
            if (rafSampleCounter >= cfg.stackSampleRate) {
                rafSampleCounter = 0;
                key = stackToSourceKey(new Error().stack);
            }
        }
        return realRaf((ts: number) => {
            const t0 = performance.now();
            try {
                cb(ts);
            } finally {
                const dur = performance.now() - t0;
                if (key !== null) agg.record(key, dur);
                else unsampledMs += dur;
            }
        });
    };

    // --- timer wrappers (optional) -----------------------------------------
    function wrapTimerCallback(handler: TimerHandler, key: string | null): TimerHandler {
        if (typeof handler !== "function") return handler; // string form: leave as-is
        return ((...args: unknown[]) => {
            const t0 = performance.now();
            try {
                return (handler as (...a: unknown[]) => unknown)(...args);
            } finally {
                const dur = performance.now() - t0;
                if (key !== null) agg.record(key, dur);
                else unsampledMs += dur;
            }
        }) as TimerHandler;
    }

    function makeTimerPatch(real: typeof window.setTimeout) {
        return function patched(this: unknown, handler: TimerHandler, timeout?: number, ...rest: unknown[]): number {
            const cfg = getConfig();
            let key: string | null = null;
            if (cfg.trackTimers && cfg.captureStacks && typeof handler === "function") {
                timerSampleCounter++;
                if (timerSampleCounter >= cfg.stackSampleRate) {
                    timerSampleCounter = 0;
                    key = stackToSourceKey(new Error().stack);
                }
            }
            const wrapped = cfg.trackTimers ? wrapTimerCallback(handler, key) : handler;
            return (real as (handler: TimerHandler, timeout?: number, ...rest: unknown[]) => number).call(this, wrapped, timeout, ...rest);
        } as unknown as typeof window.setTimeout;
    }

    // --- heartbeat: own rAF chain measuring cadence ------------------------
    let heartbeatHandle = 0;
    const heartbeat = (ts: number): void => {
        if (lastTickTs !== 0) gaps.push(ts - lastTickTs);
        lastTickTs = ts;
        frameCount++;
        heartbeatHandle = realRaf(heartbeat);
    };

    // --- longtask observer -------------------------------------------------
    let observer: PerformanceObserver | null = null;
    try {
        observer = new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
                longCount++;
                longTotalMs += entry.duration;
                if (entry.duration > longMaxMs) longMaxMs = entry.duration;
            }
        });
        // NOTE: the key is `type` (singular) — `entryType` is not a valid
        // PerformanceObserverInit member, so observe() would throw every time and
        // long tasks would never be recorded (obs=off).
        // No `buffered: true`: buffered dumps all pre-attach entries into the FIRST
        // window, hugely inflating its block total. We only want live, per-window data.
        observer.observe({ type: "longtask" });
        longtaskSupported = true;
    } catch {
        observer = null; // longtask unsupported: cadence/attribution still work
        longtaskSupported = false;
    }

    // --- long-animation-frame observer (rich blocking-script attribution) --
    // LoAF gives per-script sourceURL/function/invokerType for whatever blocked
    // the frame — the only instrument that attributes NON-rAF main-thread blocks.
    let loafObserver: PerformanceObserver | null = null;
    try {
        loafObserver = new PerformanceObserver(list => {
            for (const e of list.getEntries() as unknown as LoafEntry[]) {
                const scripts = e.scripts ?? [];
                for (const sc of scripts) {
                    loafAgg.record(loafScriptKey(sc), sc.duration ?? 0);
                    // Forced synchronous layout caused by THIS script — names the
                    // layout-thrash culprit (incl. a plugin in vencordDesktopRenderer.js)
                    // even though the cost otherwise shows as "non-script".
                    const forced = sc.forcedStyleAndLayoutDuration ?? 0;
                    if (forced > 0) loafAgg.record(`(forced-layout) ${loafLocation(sc)}`, forced);
                }
                if (scripts.length === 0) {
                    // Pure non-script frame: split the block into rendering
                    // (style/layout/paint) vs the rest (GC / browser-internal), using
                    // the frame's style+layout phase start, so a layout storm is told
                    // apart from a GC pause.
                    const block = e.blockingDuration ?? e.duration ?? 0;
                    if (block > 0) {
                        const end = (e.startTime ?? 0) + (e.duration ?? 0);
                        const renderMs = e.styleAndLayoutStart && e.styleAndLayoutStart > 0
                            ? Math.min(block, Math.max(0, end - e.styleAndLayoutStart))
                            : 0;
                        const otherMs = Math.max(0, block - renderMs);
                        if (renderMs > 0) loafAgg.record("(rendering: style/layout/paint)", renderMs);
                        if (otherMs > 0) loafAgg.record("(non-script: gc/other)", otherMs);
                    }
                }
            }
        });
        loafObserver.observe({ type: "long-animation-frame" }); // no buffered: keep the first window honest
        loafSupported = true;
    } catch {
        loafObserver = null; // LoAF unsupported (older Chromium): block totals still work
        loafSupported = false;
    }

    // --- independent event-loop heartbeat ----------------------------------
    // Runs on the REAL setInterval (captured before patching), so it is never
    // wrapped/attributed. If the event loop stalls, this fires late and records a
    // large delay — the decisive signal that distinguishes a blocked/frozen thread
    // from mere rAF throttling.
    const timerHeartbeat = realSetInterval(() => {
        const now = performance.now();
        const delay = (now - lastTimerTs) - TIMER_HEARTBEAT_MS;
        if (delay > maxTimerDelay) maxTimerDelay = delay;
        lastTimerTs = now;
        timerFires++;
    }, TIMER_HEARTBEAT_MS);

    // --- per-window flush --------------------------------------------------
    function flush(): void {
        const now = performance.now();
        const windowMs = now - windowStartTs;
        const cfg = getConfig();
        const longTasks: LongTaskTotals = { count: longCount, totalBlockMs: longTotalMs, maxBlockMs: longMaxMs };
        const timer: TimerStats = { maxDelayMs: maxTimerDelay, fires: timerFires };
        const summary: WindowSummary = {
            windowMs,
            gaps: computeGapStats(gaps, frameCount, windowMs, EXPECTED_INTERVAL_MS),
            longTasks,
            timer,
            longtaskSupported,
            visibility: readVisibility(),
            heap: readHeap(),
            offenders: agg.rank(windowMs),
            blockers: loafAgg.rank(windowMs),
            loafSupported,
            sampled: cfg.captureStacks,
            unsampledMs
        };
        lastSummary = summary;
        try { onWindow(summary); } catch { /* policy layer must not break sensors */ }

        // reset window accumulators (lastTimerTs keeps running across windows)
        agg.reset();
        loafAgg.reset();
        gaps = [];
        frameCount = 0;
        unsampledMs = 0;
        longCount = 0;
        longTotalMs = 0;
        longMaxMs = 0;
        maxTimerDelay = 0;
        timerFires = 0;
        windowStartTs = now;
    }

    // --- install -----------------------------------------------------------
    window.requestAnimationFrame = rafWrapper;
    // cancelAnimationFrame is left as the real one (we return real handles), but
    // bind a stable reference so identity-restore in uninstall is symmetric.
    window.cancelAnimationFrame = realCaf;
    window.setTimeout = makeTimerPatch(realSetTimeout);
    window.setInterval = makeTimerPatch(realSetInterval);

    heartbeatHandle = realRaf(heartbeat);
    const flushTimer = realSetInterval(flush, getConfig().sampleWindowMs);

    return {
        uninstall(): void {
            window.requestAnimationFrame = realRaf;
            window.cancelAnimationFrame = realCaf;
            window.setTimeout = realSetTimeout;
            window.setInterval = realSetInterval;
            realCaf(heartbeatHandle);
            clearInterval(flushTimer);
            clearInterval(timerHeartbeat);
            if (observer) { try { observer.disconnect(); } catch { /* ignore */ } }
            if (loafObserver) { try { loafObserver.disconnect(); } catch { /* ignore */ } }
        },
        getLastSummary(): WindowSummary | null {
            return lastSummary;
        }
    };
}
