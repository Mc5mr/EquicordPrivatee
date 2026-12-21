import definePlugin, { PluginNative } from "@utils/types";
import { settings, setSnapshotHandler } from "./settings";
import { installMonitor, type MonitorConfig, type MonitorHandle } from "./rafMonitor";
import { evaluateWindow } from "./episode";
import { classifyWindow } from "./classify";
import { initialEpisodeState, type EpisodeState, type Thresholds, type WindowSummary } from "./types";
import { formatReportLines } from "./report";
import { notifyReport } from "./notify";
import { logger } from "./utils";

const Native = VencordNative.pluginHelpers.VencordPerformanceWatchdog as PluginNative<typeof import("./native")>;

let monitor: MonitorHandle | null = null;
let episodeState: EpisodeState = initialEpisodeState();
let logHandleId: number | null = null;

function readConfig(): MonitorConfig {
    const s = settings.store;
    return {
        sampleWindowMs: s.sampleWindowMs,
        captureStacks: s.captureStacks,
        stackSampleRate: Math.max(1, Math.floor(s.stackSampleRate)),
        trackTimers: s.trackTimers
    };
}

function readThresholds(): Thresholds {
    const s = settings.store;
    return {
        fpsFloor: s.fpsFloor,
        gapStallMs: s.gapStallMs,
        blockMsThreshold: s.blockMsThreshold,
        loopStallMs: s.loopStallMs,
        minBadWindows: Math.max(1, Math.floor(s.minBadWindows)),
        notifyCooldownMs: s.notifyCooldownMs
    };
}

function onWindow(summary: WindowSummary): void {
    const thr = readThresholds();
    const classification = classifyWindow(summary, thr);

    // Debug log (best-effort, never throws into the sensor path).
    if (logHandleId !== null) {
        Native.appendLog(logHandleId, formatReportLines(summary, classification).join(" | ")).catch(() => {});
    }

    const decision = evaluateWindow(summary, thr, episodeState, performance.now());
    episodeState = decision.nextState;

    // Notification policy. Default "blocked-only" keeps the user from being spammed
    // for throttling/frozen/idle windows that aren't a plugin's fault — those are
    // logged but not surfaced. Only an attributable JS block earns a notification.
    const mode = settings.store.notificationMode;
    const allow =
        mode === "off" ? false :
        mode === "blocked-only" ? (classification === "blocked" && decision.fire) :
        decision.fire;
    if (allow) {
        notifyReport(summary, {
            isBad: true,
            classification,
            onClick: () => { if (logHandleId !== null) Native.revealLog(logHandleId).catch(() => {}); }
        });
    }
}

function showSnapshot(): void {
    const last = monitor?.getLastSummary();
    if (!last) {
        notifyReport(
            {
                windowMs: 0,
                gaps: { fps: 0, maxGap: 0, p95: 0, p99: 0, bucket50: 0, bucket100: 0, bucket250: 0, downtimeMs: 0 },
                longTasks: { count: 0, totalBlockMs: 0, maxBlockMs: 0 },
                timer: { maxDelayMs: 0, fires: 0 },
                longtaskSupported: false,
                visibility: { state: "unknown", hidden: false, focused: false },
                heap: null,
                offenders: [],
                blockers: [],
                loafSupported: false,
                sampled: settings.store.captureStacks,
                unsampledMs: 0
            },
            { isBad: false }
        );
        return;
    }
    notifyReport(last, { isBad: false, classification: classifyWindow(last, readThresholds()) });
}

export default definePlugin({
    name: "VencordPerformanceWatchdog",
    description: "Performance monitoring plugin that helps debug the cause of frame issues. Developer only",
    authors: [{ id: 236950175480807424n, name: "max2fly" }],
    settings,

    async start() {
        episodeState = initialEpisodeState();
        setSnapshotHandler(showSnapshot);

        if (settings.store.debugMode) {
            try {
                logHandleId = await Native.openLog(settings.store.logFilePath);
            } catch (e) {
                logger.warn("Failed to open debug log; continuing without file output", e);
                logHandleId = null;
            }
        }

        monitor = installMonitor(readConfig, onWindow);
        logger.info("VencordPerformanceWatchdog started");
    },

    async stop() {
        if (monitor) { monitor.uninstall(); monitor = null; }
        if (logHandleId !== null) {
            const id = logHandleId;
            logHandleId = null;
            try { await Native.closeLog(id); } catch { /* best-effort */ }
        }
        setSnapshotHandler(() => {});
        logger.info("VencordPerformanceWatchdog stopped");
    }
});
