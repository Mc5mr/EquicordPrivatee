// SPDX-License-Identifier: GPL-3.0-or-later
// Only bind senders whose original capture was positively identified.
export function media(on, config, notice) {
    const inputs = new WeakMap(),
        live = new Map(),
        undo = [];
    let closed = false,
        cover = null,
        changing = false;
    function patch(obj, key, wrap) {
        const orig = obj?.[key];
        if (!orig) return;
        const fn = wrap(orig);
        obj[key] = fn;
        undo.push(() => {
            if (obj[key] === fn) obj[key] = orig;
        });
    }
    for (const key of ["getUserMedia", "getDisplayMedia"])
        patch(
            navigator.mediaDevices,
            key,
            (orig) =>
                async function (c) {
                    const stream = await orig.call(this, c);
                    if (!closed) {
                        const share =
                            key === "getDisplayMedia" ||
                            c?.video?.mandatory?.chromeMediaSource ===
                                "desktop";
                        if (share)
                            for (const t of stream.getVideoTracks())
                                inputs.set(t, "share");
                        else if (
                            c?.audio &&
                            !c.audio.mandatory?.chromeMediaSource
                        )
                            for (const t of stream.getAudioTracks())
                                inputs.set(t, "mic");
                    }
                    return stream;
                },
        );
    function dispose(sender) {
        const row = live.get(sender);
        if (!row) return;
        live.delete(sender);
        row.source.removeEventListener("ended", row.end);
        row.output?.stop();
        row.ctx?.close();
        if (row === cover) cover = null;
    }
    function bind(sender, source) {
        if (closed || !sender) return;
        const old = live.get(sender);
        if (old && source === old.output) return;
        if (old) dispose(sender);
        const kind = inputs.get(source);
        if (!kind || source.readyState !== "live") return;
        const row = { source, kind, sender, end: () => dispose(sender) };
        live.set(sender, row);
        source.addEventListener("ended", row.end, { once: true });
        if (kind === "mic") void processMic(row);
    }
    const proto = globalThis.RTCPeerConnection?.prototype;
    for (const k of ["addTrack", "addTransceiver"])
        patch(
            proto,
            k,
            (orig) =>
                function (track, ...rest) {
                    const result = orig.call(this, track, ...rest),
                        sender = result.sender || result;
                    bind(sender, track);
                    return result;
                },
        );
    const replace = globalThis.RTCRtpSender?.prototype?.replaceTrack;
    patch(
        globalThis.RTCRtpSender?.prototype,
        "replaceTrack",
        (orig) =>
            async function (track) {
                await orig.call(this, track);
                bind(this, track);
            },
    );
    function adjust(r) {
        const studio = on("KyveStudio"),
            echo = on("EchoStudio");
        for (const k of ["bass", "mid", "treble"])
            r[k].gain.value = studio ? config[k] : 0;
        r.compressor.threshold.value = studio ? -config.compression : 0;
        r.compressor.ratio.value = studio && config.compression ? 3 : 1;
        r.delay.delayTime.value = config.delay / 1000;
        r.wet.gain.value = echo ? config.echo / 100 : 0;
        r.feedback.gain.value = echo ? config.feedback / 100 : 0;
    }
    async function processMic(r) {
        if (r.ctx || (!on("KyveStudio") && !on("EchoStudio"))) return;
        try {
            const ctx = (r.ctx = new AudioContext()),
                dest = ctx.createMediaStreamDestination();
            let node = ctx.createMediaStreamSource(new MediaStream([r.source]));
            for (const [k, type, hz] of [
                ["bass", "lowshelf", 170],
                ["mid", "peaking", 1300],
                ["treble", "highshelf", 5500],
            ]) {
                const f = (r[k] = ctx.createBiquadFilter());
                f.type = type;
                f.frequency.value = hz;
                node = node.connect(f);
            }
            r.compressor = ctx.createDynamicsCompressor();
            node.connect(r.compressor).connect(dest);
            r.delay = ctx.createDelay();
            r.feedback = ctx.createGain();
            r.wet = ctx.createGain();
            r.compressor.connect(r.delay).connect(r.feedback).connect(r.delay);
            r.delay.connect(r.wet).connect(dest);
            adjust(r);
            r.output = dest.stream.getAudioTracks()[0];
            await ctx.resume();
            if (
                !r.output ||
                ctx.state !== "running" ||
                live.get(r.sender) !== r ||
                r.sender.track !== r.source
            )
                return;
            await replace.call(r.sender, r.output);
        } catch {
            if (live.get(r.sender) === r) dispose(r.sender);
            notice("تعذر ربط المايك");
        }
    }
    async function restore(r) {
        if (!r.output) return;
        const output = r.output;
        if (r.sender.track === output) await replace.call(r.sender, r.source);
        if (output !== r.output) return;
        output.stop();
        r.output = null;
        r.ctx?.close();
        r.ctx = null;
        if (cover === r) cover = null;
    }
    async function toggle(blob) {
        if (changing) throw Error("انتظر");
        changing = true;
        try {
            if (cover) {
                await restore(cover);
                return false;
            }
            const shares = [...live.values()].filter(
                (r) =>
                    r.kind === "share" &&
                    r.source.readyState === "live" &&
                    r.source === r.sender.track,
            );
            if (shares.length !== 1 || !blob)
                throw Error("اختر صورة وابدأ بث WebRTC واحدًا مدعومًا");
            const r = shares[0],
                img = await createImageBitmap(blob);
            const canvas = document.createElement("canvas");
            canvas.width = 1280;
            canvas.height = 720;
            const c = canvas.getContext("2d"),
                scale = Math.min(1280 / img.width, 720 / img.height),
                w = img.width * scale,
                h = img.height * scale;
            c.fillRect(0, 0, 1280, 720);
            c.drawImage(img, (1280 - w) / 2, (720 - h) / 2, w, h);
            img.close();
            if (closed || !on("ShareCover") || r.sender.track !== r.source)
                throw Error("تغيّر البث");
            const track = canvas.captureStream(1).getVideoTracks()[0];
            try {
                await replace.call(r.sender, track);
            } catch (e) {
                track.stop();
                throw e;
            }
            if (closed || !on("ShareCover") || live.get(r.sender) !== r) {
                track.stop();
                throw Error("تغيّر البث");
            }
            r.output = track;
            cover = r;
            return true;
        } finally {
            changing = false;
        }
    }
    function update() {
        for (const r of live.values()) {
            if (r.source.readyState === "ended") {
                dispose(r.sender);
                continue;
            }
            if (
                r.kind === "share"
                    ? !on("ShareCover")
                    : !on("KyveStudio") && !on("EchoStudio")
            ) {
                if (r.output)
                    void restore(r).catch(() =>
                        notice("تعذر الاسترجاع، أعد الاتصال"),
                    );
            } else if (r.kind === "mic") {
                if (r.ctx) adjust(r);
                else void processMic(r);
            }
        }
    }
    return {
        toggle,
        update,
        get covered() {
            return !!cover;
        },
        get mic() {
            return [...live.values()].some(
                (r) => r.ctx && r.sender.track === r.output,
            );
        },
        stop() {
            closed = true;
            undo.reverse().forEach((f) => f());
            for (const r of live.values())
                void restore(r)
                    .catch(() => {})
                    .finally(() => dispose(r.sender));
        },
    };
}
