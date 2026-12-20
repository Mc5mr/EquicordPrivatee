// SPDX-License-Identifier: GPL-3.0-or-later
import { convert } from "./model.mjs";
export function keyboard(e) {
    if (
        !e.altKey ||
        !e.shiftKey ||
        e.code !== "KeyK" ||
        e.isComposing ||
        e.repeat
    )
        return;
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    const input = t.matches("textarea,input[type=text]");
    if (!input && !t.closest("[contenteditable=true]")) return;
    const sel = getSelection();
    if (
        !input &&
        (!sel?.anchorNode ||
            !t.closest("[contenteditable=true]").contains(sel.anchorNode) ||
            !t.closest("[contenteditable=true]").contains(sel.focusNode))
    )
        return;
    const value = input
        ? t.value.slice(t.selectionStart, t.selectionEnd)
        : sel.toString();
    if (!value || value.includes("\n") || /https?:\/\//i.test(value)) return;
    e.preventDefault();
    document.execCommand("insertText", false, convert(value));
}
export function zoom(signal) {
    let video,
        x = 0,
        y = 0,
        scale = 1,
        old,
        point;
    function reset() {
        if (video) {
            video.style.scale = old.scale;
            video.style.translate = old.translate;
        }
        video = null;
        point = null;
        x = y = 0;
        scale = 1;
    }
    function apply() {
        const w = (video.clientWidth * (scale - 1)) / 2,
            h = (video.clientHeight * (scale - 1)) / 2;
        x = Math.min(w, Math.max(-w, x));
        y = Math.min(h, Math.max(-h, y));
        video.style.scale = String(scale);
        video.style.translate = x + "px " + y + "px";
    }
    window.addEventListener(
        "wheel",
        (e) => {
            if (!e.altKey) return;
            const v =
                e.target instanceof HTMLVideoElement
                    ? e.target
                    : document
                          .elementsFromPoint(e.clientX, e.clientY)
                          .find((n) => n instanceof HTMLVideoElement);
            if (!v) return;
            e.preventDefault();
            if (v !== video) {
                reset();
                video = v;
                old = { scale: v.style.scale, translate: v.style.translate };
            }
            scale = Math.max(
                1,
                Math.min(4, scale - Math.sign(e.deltaY) * 0.25),
            );
            if (scale === 1) reset();
            else apply();
        },
        { capture: true, passive: false, signal },
    );
    window.addEventListener(
        "pointerdown",
        (e) => {
            if (
                video &&
                (e.target === video ||
                    document
                        .elementsFromPoint(e.clientX, e.clientY)
                        .includes(video))
            ) {
                point = e;
                e.preventDefault();
            }
        },
        { signal, capture: true },
    );
    window.addEventListener(
        "pointermove",
        (e) => {
            if (point && e.buttons) {
                x += e.clientX - point.clientX;
                y += e.clientY - point.clientY;
                point = e;
                apply();
            }
        },
        { signal },
    );
    window.addEventListener("pointerup", () => (point = null), { signal });
    window.addEventListener(
        "dblclick",
        (e) => {
            if (
                video &&
                (e.target === video ||
                    document
                        .elementsFromPoint(e.clientX, e.clientY)
                        .includes(video))
            ) {
                e.stopPropagation();
                reset();
            }
        },
        { signal, capture: true },
    );
    signal.addEventListener("abort", reset);
}
export function drag(handle, box) {
    handle.style.touchAction = "none";
    handle.style.cursor = "move";
    handle.onpointerdown = (e) => {
        const r = box.getBoundingClientRect();
        handle.setPointerCapture(e.pointerId);
        handle.onpointermove = (m) => {
            box.style.inset =
                Math.max(
                    0,
                    Math.min(
                        innerHeight - r.height,
                        r.top + m.clientY - e.clientY,
                    ),
                ) +
                "px auto auto " +
                Math.max(
                    0,
                    Math.min(
                        innerWidth - r.width,
                        r.left + m.clientX - e.clientX,
                    ),
                ) +
                "px";
        };
        handle.onlostpointercapture = () => (handle.onpointermove = null);
    };
}
