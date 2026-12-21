// Shared data shapes for the watchdog. Pure types only — no runtime imports so
// every consumer (including Vitest) can import this freely.

/** One source's aggregated rAF-callback cost over a window (sampled). */
export interface OffenderRow {
    source: string;
    callbackCount: number;
    totalMs: number;
    maxMs: number;
    reschedulesPerSec: number;
}

/** Inter-frame cadence statistics for one window. */
export interface GapStats {
    fps: number;
    maxGap: number;
    p95: number;
    p99: number;
    bucket50: number;   // gaps > 50ms
    bucket100: number;  // gaps > 100ms
    bucket250: number;  // gaps > 250ms
    downtimeMs: number; // summed time beyond the expected frame interval
}

/** Long-task (PerformanceObserver) totals for one window. */
export interface LongTaskTotals {
    count: number;
    totalBlockMs: number;
    maxBlockMs: number;
}

/**
 * Independent (non-rAF) timer heartbeat — is the event loop itself alive?
 * A fixed-interval setInterval records how late each fire is; a large delay means
 * the main thread was stalled, regardless of whether rAF was delivering frames.
 */
export interface TimerStats {
    maxDelayMs: number; // worst event-loop lag this window (actual gap − expected interval)
    fires: number;      // heartbeat ticks observed this window
}

/** Window visibility / focus at flush time. */
export interface VisibilityInfo {
    state: string;    // document.visibilityState
    hidden: boolean;  // document.hidden
    focused: boolean; // document.hasFocus()
}

/** JS heap usage sample (Chromium `performance.memory`; null where unavailable). */
export interface HeapInfo {
    usedMB: number;
    totalMB: number;
    limitMB: number;
}

/**
 * How a window's stall is explained:
 * - ok        — not a stall
 * - hidden    — stalled, but the window was hidden/occluded (expected throttling)
 * - throttled — rAF stalled but the event loop stayed alive: frames not delivered
 *               (compositor/vsync/GPU), NOT JS blocking
 * - frozen    — event loop also stalled with no long task: the renderer process was
 *               descheduled/frozen (OS/Electron/power), NOT a plugin
 * - blocked   — event loop stalled with on-thread work evidence (a long JS task
 *               or a heavy rendering/layout/paint frame): the main thread was busy
 *               — the attributable, actionable culprit (see `blockers`)
 */
export type StallClass = "ok" | "hidden" | "throttled" | "frozen" | "blocked";

/** Everything measured/derived for a single sample window. */
export interface WindowSummary {
    windowMs: number;          // actual elapsed window duration
    gaps: GapStats;
    longTasks: LongTaskTotals;
    timer: TimerStats;         // independent event-loop liveness heartbeat
    longtaskSupported: boolean; // did the longtask PerformanceObserver attach?
    visibility: VisibilityInfo;
    heap: HeapInfo | null;     // JS heap sample (sawtooth => GC churn; steady climb => leak)
    offenders: OffenderRow[];  // rAF/timer-attributed cost, ranked desc by totalMs (sampled)
    blockers: OffenderRow[];   // Long-Animation-Frame scripts that blocked the thread, ranked desc by totalMs
    loafSupported: boolean;    // did the long-animation-frame observer attach?
    sampled: boolean;          // was captureStacks on this window?
    unsampledMs: number;       // total wrapped-callback ms not attributed to a source
}

/** User-tunable trip thresholds. */
export interface Thresholds {
    fpsFloor: number;
    gapStallMs: number;
    blockMsThreshold: number;
    loopStallMs: number;   // event-loop lag (ms) above this flags the window
    minBadWindows: number;
    notifyCooldownMs: number;
}

/** Mutable episode/cooldown bookkeeping carried across windows. */
export interface EpisodeState {
    consecutiveBad: number;
    inEpisode: boolean;
    lastNotifyAtBySource: Record<string, number>;
}

/** Result of evaluating one window against thresholds. */
export interface EpisodeDecision {
    isBad: boolean;
    fire: boolean;             // should a notification be shown now?
    topSource: string | null; // culprit the notification names
    nextState: EpisodeState;
}

export function initialEpisodeState(): EpisodeState {
    return { consecutiveBad: 0, inEpisode: false, lastNotifyAtBySource: {} };
}
