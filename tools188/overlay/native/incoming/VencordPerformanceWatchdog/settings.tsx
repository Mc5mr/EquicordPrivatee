import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { OptionType } from "@utils/types";

// index.tsx registers the actual "show current health" action here, avoiding a
// circular import between settings and the runtime.
let snapshotHandler: (() => void) | null = null;
export function setSnapshotHandler(fn: () => void): void {
    snapshotHandler = fn;
}

function ReportButton() {
    return (
        <Button
            size="small"
            variant="primary"
            onClick={() => snapshotHandler?.()}
        >
            Show rAF Health Report
        </Button>
    );
}

export const settings = definePluginSettings({
    sampleWindowMs: {
        type: OptionType.NUMBER,
        default: 1000,
        description: "How often (ms) to aggregate and evaluate a window."
    },
    fpsFloor: {
        type: OptionType.NUMBER,
        default: 45,
        description: "A window with rolling fps below this is flagged as a stall."
    },
    gapStallMs: {
        type: OptionType.NUMBER,
        default: 100,
        description: "A single inter-frame gap above this many ms flags the window as a stall."
    },
    blockMsThreshold: {
        type: OptionType.NUMBER,
        default: 150,
        description: "Total long-task blocking time (ms) in a window that flags it as a stall."
    },
    loopStallMs: {
        type: OptionType.NUMBER,
        default: 100,
        description: "Worst event-loop lag (ms) from the independent heartbeat above which the window is flagged — catches main-thread stalls even when rAF cadence recovers."
    },
    minBadWindows: {
        type: OptionType.NUMBER,
        default: 1,
        description: "Consecutive bad windows required before a notification fires (raise to 2 to ignore one-second blips)."
    },
    notifyCooldownMs: {
        type: OptionType.NUMBER,
        default: 15000,
        description: "Minimum time (ms) between notifications blaming the same source."
    },
    notificationMode: {
        type: OptionType.SELECT,
        description: "When to pop a notification. 'Blocked only' fires solely when a stall is attributed to JS blocking the main thread (a real, actionable culprit) — recommended; throttling/frozen/idle windows go to the debug log only. 'All stalls' notifies on every flagged window (noisy). 'Off' uses the debug log only.",
        options: [
            { label: "Blocked only — a real culprit (recommended)", value: "blocked-only", default: true },
            { label: "All stalls (noisy)", value: "all-stalls" },
            { label: "Off — debug log only", value: "off" }
        ]
    },
    captureStacks: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Attribute slow rAF callbacks to a source via sampled registration stacks. Turn off to measure the monitor's own (near-zero) overhead."
    },
    stackSampleRate: {
        type: OptionType.NUMBER,
        default: 16,
        description: "Capture a registration stack on 1-in-N scheduled callbacks (higher = cheaper, coarser attribution)."
    },
    trackTimers: {
        type: OptionType.BOOLEAN,
        default: false,
        description: "Also wrap setTimeout/setInterval (some plugins burn the main thread via timers, not rAF)."
    },
    debugMode: {
        type: OptionType.BOOLEAN,
        default: false,
        description: "Append every window summary to a log file (watchdog.log). Requires a full app restart to take effect (native module). Turn off when done."
    },
    logFilePath: {
        type: OptionType.STRING,
        default: "",
        description: "Log file path. Empty = OS default (~/Videos/VencordPerfWatchdog/watchdog.log; ~/Movies on macOS)."
    },
    report: {
        type: OptionType.COMPONENT,
        description: "Show the current rAF health snapshot as a notification.",
        component: ReportButton
    }
});
