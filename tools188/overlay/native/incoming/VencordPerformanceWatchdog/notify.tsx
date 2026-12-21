// Renderer-side notification surface. Builds a rich body from the pure report
// formatter and shows a Vencord notification (which auto-persists to the
// Notification Log, giving a free history of detected jank).

import { showNotification } from "@api/Notifications";
import { Paragraph } from "@components/Paragraph";
import { formatReportLines, reportTitle } from "./report";
import type { StallClass, WindowSummary } from "./types";

export function notifyReport(
    summary: WindowSummary,
    opts: { isBad: boolean; onClick?: () => void; classification?: StallClass }
): void {
    const lines = formatReportLines(summary, opts.classification);
    showNotification({
        title: reportTitle(opts.isBad),
        body: lines.join("\n"),
        richBody: (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {lines.map((l, i) => (
                    <Paragraph key={i} style={i === 0 ? { fontWeight: 600 } : undefined}>
                        {l}
                    </Paragraph>
                ))}
            </div>
        ),
        color: opts.isBad ? "var(--status-danger, #f23f43)" : "var(--brand-500, #5865f2)",
        onClick: opts.onClick,
        noPersist: false
    });
}
