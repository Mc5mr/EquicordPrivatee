// Pure reducer: classify a window, manage episode + per-source cooldown. No
// DOM/Vencord imports. Time is injected via nowMs for deterministic tests.
import type { EpisodeDecision, EpisodeState, Thresholds, WindowSummary } from "./types";

function isBadWindow(s: WindowSummary, thr: Thresholds): boolean {
    return (
        s.gaps.fps < thr.fpsFloor ||
        s.gaps.maxGap > thr.gapStallMs ||
        s.longTasks.totalBlockMs > thr.blockMsThreshold ||
        s.timer.maxDelayMs > thr.loopStallMs
    );
}

export function evaluateWindow(
    summary: WindowSummary,
    thr: Thresholds,
    state: EpisodeState,
    nowMs: number
): EpisodeDecision {
    const bad = isBadWindow(summary, thr);
    const lastNotifyAtBySource: Record<string, number> = { ...state.lastNotifyAtBySource };

    if (!bad) {
        return {
            isBad: false,
            fire: false,
            topSource: null,
            nextState: { consecutiveBad: 0, inEpisode: false, lastNotifyAtBySource }
        };
    }

    const consecutiveBad = state.consecutiveBad + 1;
    const topSource = summary.offenders.length > 0 ? summary.offenders[0].source : "(unattributed)";

    let fire = false;
    if (consecutiveBad >= thr.minBadWindows) {
        const last = lastNotifyAtBySource[topSource];
        if (last === undefined || nowMs - last >= thr.notifyCooldownMs) {
            fire = true;
            lastNotifyAtBySource[topSource] = nowMs;
        }
    }

    return {
        isBad: true,
        fire,
        topSource,
        nextState: { consecutiveBad, inEpisode: true, lastNotifyAtBySource }
    };
}
