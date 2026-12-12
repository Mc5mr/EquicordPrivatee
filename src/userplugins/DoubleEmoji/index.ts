/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Independent local UI implementation for the Mc5mr project.
 */
import definePlugin from "@utils/types";

const selected = new Set<HTMLElement>();
const marker = "mc5mr-double-emoji-selected";
const styleId = "mc5mr-double-emoji-style";
const pickerSelector = "#emoji-picker-tab-panel, [class*='emojiPicker'], [class*='expressionPicker']";
const itemSelector = "[class*='emojiItem'], [class*='EmojiItem']";

function onPick(event: MouseEvent) {
    if (event.button !== 0 || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!(event.target instanceof Element)) return;
    const picker = event.target.closest(pickerSelector);
    const item = event.target.closest<HTMLElement>(itemSelector);
    if (!picker || !item || !picker.contains(item) || item.matches("[disabled], [aria-disabled='true']")) return;

    // Discord's normal Shift-click keeps the emoji picker open.
    if (!event.shiftKey) {
        try {
            Object.defineProperty(event, "shiftKey", { configurable: true, value: true });
        } catch {
            return;
        }
    }
    for (const node of selected) {
        if (!node.isConnected || node === item) {
            node.classList.remove(marker);
            selected.delete(node);
        }
    }
    if (selected.size >= 128) {
        const first = selected.values().next().value;
        if (first) {
            first.classList.remove(marker);
            selected.delete(first);
        }
    }
    item.classList.add(marker);
    selected.add(item);
}

export default definePlugin({
    name: "DoubleEmoji",
    description: "Keep the emoji picker open during selection and highlight recently selected emoji locally.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }],
    enabledByDefault: false,
    start() {
        document.getElementById(styleId)?.remove();
        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = `.${marker} { outline: 1px solid var(--brand-500, #5865f2); outline-offset: -1px; border-radius: 4px; }`;
        document.head.appendChild(style);
        document.addEventListener("click", onPick, true);
    },
    stop() {
        document.removeEventListener("click", onPick, true);
        for (const node of selected) node.classList.remove(marker);
        selected.clear();
        document.getElementById(styleId)?.remove();
    }
});
