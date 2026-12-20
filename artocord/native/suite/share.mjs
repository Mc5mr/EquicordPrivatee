// SPDX-License-Identifier: GPL-3.0-or-later
// The same outgoing-stream ownership checks as ShareFreeze. Never target
// a camera, remote stream, or the default voice connection.
export function desktopStream(store, user) {
    if (!user || user === "guest") return null;
    const source = store?.getGoLiveSource?.()?.desktopSource;
    const engine = store?.getMediaEngine?.(),
        rows = new Set();
    const all = engine?.connections;
    for (const c of all?.values?.() ?? Object.values(all ?? {})) rows.add(c);
    if (!rows.size) engine?.eachConnection?.((c) => rows.add(c));
    const own = [...rows].filter(
        (c) =>
            c?.context === "stream" &&
            !c.destroyed &&
            c.streamUserId === user &&
            (!c.userId || c.userId === user) &&
            (c.selfVideo !== false || parseSource(c.goLiveSourceIdentifier)),
    );
    if (own.length !== 1) return null;
    const connection = own[0],
        conn = connection.conn ?? connection;
    const original = source?.id ?? connection.goLiveSourceIdentifier;
    if (
        !parseSource(original) ||
        typeof conn.setDesktopSourceWithOptions !== "function"
    )
        return null;
    return { original, connection, conn };
}
function parseSource(id) {
    const m = /^(window|screen):(-?\d+)(?::\d+)?$/.exec(id);
    return m ? { type: m[1], sourceId: m[2] } : null;
}
export function nativeCover(resolve, stage, notice) {
    let current = null,
        busy = false,
        timer,
        generation = 0;
    function same(row) {
        const now = resolve();
        return now?.conn === row.conn && now.original === row.original;
    }
    async function change(row, id) {
        const src = parseSource(id);
        if (!src) throw Error("مصدر الفيديو غير مدعوم");
        const ok = await row.conn.setDesktopSourceWithOptions({
            hdrCaptureMode: "never",
            allowScreenCaptureKit: true,
            useQuartzCapturer: true,
            useGraphicsCapture: true,
            useVideoHook: id === row.original,
            ...src,
        });
        if (ok === false) throw Error("رفض المحرك تغيير مصدر البث");
    }
    async function release() {
        clearInterval(timer);
        current = null;
        await stage(null);
    }
    async function restore() {
        const row = current;
        if (!row) return;
        if (same(row)) await change(row, row.original);
        await release();
    }
    async function toggle(bytes) {
        if (busy) throw Error("انتظر اكتمال تبديل المصدر");
        busy = true;
        const rev = generation;
        try {
            if (current) {
                await restore();
                return false;
            }
            const row = resolve();
            if (!row || !bytes)
                throw Error("ابدأ شير شاشة أو نافذة واحدة أولًا");
            const id = await stage(bytes);
            try {
                if (
                    rev !== generation ||
                    parseSource(id)?.type !== "window" ||
                    !same(row)
                )
                    throw Error("تغيّر البث قبل عرض الصورة");
                await change(row, id);
            } catch (err) {
                await release();
                throw err;
            }
            current = row;
            if (rev !== generation) {
                await restore();
                return false;
            }
            timer = setInterval(() => {
                if (!busy && current && !same(row)) {
                    void release().catch(() => {});
                    notice("تغيّر مصدر الشير. تحقّق من البث.");
                }
            }, 500);
            return true;
        } finally {
            busy = false;
        }
    }
    return {
        toggle,
        get covered() {
            return !!current;
        },
        get available() {
            return !!resolve();
        },
        stop() {
            generation++;
            if (!busy && current)
                void restore().catch(() =>
                    notice("تعذرت الاستعادة. أوقف الشير من ديسكورد."),
                );
        },
    };
}
