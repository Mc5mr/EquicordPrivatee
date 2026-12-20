// SPDX-License-Identifier: GPL-3.0-or-later
import { convert } from "./model.mjs";
export function keyboard(e) {
    if (!e.shiftKey || e.metaKey || e.isComposing || e.repeat ||
        !(e.altKey && !e.ctrlKey && e.code === "KeyK" ||
          e.ctrlKey && !e.altKey && e.code === "F8")) return;
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    const input = t.matches("textarea,input[type=text],input:not([type])");
    const editor = t.closest("[contenteditable=true]");
    const sel = getSelection();
    let value, range;
    if (input) {
        if (t.readOnly || t.disabled) return;
        value = t.selectionStart === t.selectionEnd
            ? t.value : t.value.slice(t.selectionStart, t.selectionEnd);
    } else {
        if (!editor || !sel?.rangeCount || !editor.contains(sel.anchorNode) ||
            !editor.contains(sel.focusNode)) return;
        if (sel.isCollapsed) {
            if (editor.querySelector('[contenteditable=false],img,[data-slate-void]') ||
                editor.innerText.includes("\n")) return;
            range = document.createRange();
            range.selectNodeContents(editor);
            const leaves = editor.querySelectorAll("[data-slate-string]");
            if (leaves.length) {
                const first = leaves[0].firstChild, last = leaves[leaves.length - 1].lastChild;
                if (first?.nodeType !== 3 || last?.nodeType !== 3) return;
                range.setStart(first, 0);
                range.setEnd(last, last.length);
            }
        } else range = sel.getRangeAt(0);
        if (range.cloneContents().querySelector('[contenteditable=false],img,[data-slate-void]')) return;
        value = sel.isCollapsed ? range.toString() : sel.toString();
    }
    if (!value || /[\r\n]|https?:\/\//i.test(value)) return;
    const result = convert(value);
    if (result === value) return;
    e.preventDefault();
    e.stopPropagation();
    if (input && t.selectionStart === t.selectionEnd) t.select();
    if (!input && sel.isCollapsed) {
        sel.removeAllRanges();
        sel.addRange(range);
    }
    document.execCommand("insertText", false, result);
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
                video && e.button === 0 &&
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
            if (point && e.pointerId === point.pointerId && (e.buttons & 1)) {
                x += e.clientX - point.clientX;
                y += e.clientY - point.clientY;
                point = e;
                apply();
            }
        },
        { signal },
    );
    for (const event of ["pointerup", "pointercancel"])
        window.addEventListener(event, e => {
            if (point?.pointerId === e.pointerId) point = null;
        }, { signal });
    window.addEventListener("blur", () => (point = null), { signal });
    window.addEventListener("keydown", e => {
        if (video && e.key === "Escape") reset();
    }, { signal });
    window.addEventListener(
        "dblclick",
        (e) => {
            if (
                video && e.button === 0 &&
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
