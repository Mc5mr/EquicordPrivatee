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
                                "desktop" ||
                            c?.video?.mandatory?.chromeMediaSource === "screen";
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
    patch(
        globalThis.MediaStreamTrack?.prototype,
        "clone",
        (orig) =>
            function () {
                const copy = orig.call(this);
                if (!closed && inputs.has(this))
                    inputs.set(copy, inputs.get(this));
                return copy;
            },
    );
    function dispose(sender) {
        const row = live.get(sender);
        if (!row) return;
        live.delete(sender);
        row.source.removeEventListener("ended", row.end);
        clearInterval(row.redraw);
        row.output?.stop();
        row.ctx?.close();
        if (row === cover) cover = null;
    }
    function bind(sender, source) {
        if (closed || !sender) return;
        const old = live.get(sender);
        if (old && source === old.output) return;
        if (old) dispose(sender);
        const kind =
            inputs.get(source) ||
            (source?.kind === "video" && source.getSettings?.().displaySurface
                ? "share"
                : null);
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
    const defaultOrder = [
        "bass",
        "mid",
        "vocal",
        "treble",
        "compressor",
        "echo",
    ];
    function adjust(r) {
        const lab = on("KyveSoundLab"),
            studio = on("KyveStudio") || lab,
            echo = on("EchoStudio") || (lab && config.labEcho);
        const order = (lab && config.order) || defaultOrder;
        // Skip neutral filters, compressor look-ahead and silent echo paths.
        // Keep the existing connections when only the gain changes.
        const route = order
            .filter((k) =>
                k === "echo"
                    ? echo && config.echo
                    : studio && config[k === "compressor" ? "compression" : k],
            )
            .join(",");
        if (r.order !== route) {
            for (const node of [
                r.input,
                r.bass,
                r.vocal,
                r.mid,
                r.treble,
                r.compressor,
                r.mix,
            ])
                node.disconnect();
            let tail = r.input;
            for (const key of route ? route.split(",") : []) {
                if (key === "echo") {
                    tail.connect(r.delay);
                    tail = tail.connect(r.mix);
                } else tail = tail.connect(r[key]);
            }
            tail.connect(r.dest);
            r.order = route;
        }
        r.bass.frequency.value = config.bassHz ?? 170;
        r.vocal.gain.value = studio ? (config.vocal ?? 0) : 0;
        for (const k of ["bass", "mid", "treble"])
            r[k].gain.value = studio ? config[k] : 0;
        r.compressor.threshold.value = studio ? -config.compression : 0;
        r.compressor.ratio.value = studio && config.compression ? 3 : 1;
        r.delay.delayTime.value = config.delay / 1000;
        r.wet.gain.value = echo ? config.echo / 100 : 0;
        r.feedback.gain.value = echo && config.echo ? config.feedback / 100 : 0;
    }
    function graph(r, ctx, dest) {
        r.dest = dest;
        r.input = ctx.createMediaStreamSource(new MediaStream([r.source]));
        for (const [k, type, hz] of [
            ["bass", "lowshelf", 170],
            ["mid", "peaking", 1300],
            ["vocal", "peaking", 3100],
            ["treble", "highshelf", 5500],
        ]) {
            const f = (r[k] = ctx.createBiquadFilter());
            f.type = type;
            f.frequency.value = hz;
        }
        r.compressor = ctx.createDynamicsCompressor();
        r.mix = ctx.createGain();
        r.delay = ctx.createDelay();
        r.feedback = ctx.createGain();
        r.wet = ctx.createGain();
        r.delay.connect(r.feedback).connect(r.delay);
        r.delay.connect(r.wet).connect(r.mix);
        adjust(r);
    }
    let local,
        request = 0;
    function stopLocal() {
        request++;
        const r = local;
        local = null;
        clearTimeout(r?.timeout);
        if (r?.player) {
            r.player.pause();
            r.player.srcObject = null;
        }
        r?.bridge?.stream.getTracks().forEach((t) => t.stop());
        r?.source.stop();
        r?.ctx?.close();
    }
    async function route(input, output) {
        stopLocal();
        const ticket = request;
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: { deviceId: { exact: input || "default" } },
            video: false,
        });
        const source = stream.getAudioTracks()[0];
        if (closed || request !== ticket || !source) {
            stream.getTracks().forEach((t) => t.stop());
            return;
        }
        const r = (local = { source, output });
        source.addEventListener(
            "ended",
            () => {
                if (local === r) stopLocal();
            },
            { once: true },
        );
        try {
            const ctx = (r.ctx = new AudioContext({
                latencyHint: "interactive",
            }));
            if (output) {
                const device = (
                    await navigator.mediaDevices.enumerateDevices()
                ).find(
                    (d) => d.kind === "audiooutput" && d.deviceId === output,
                );
                if (!device || !virtual(device) || isLoop(source, device))
                    throw Error(
                        "اختر مخرجًا افتراضيًا مختلفًا عن مصدر الإدخال لمنع رجوع الصوت",
                    );
                if (!ctx.setSinkId) {
                    r.player = new Audio();
                    if (!r.player.setSinkId)
                        throw Error("تحويل المخرج غير مدعوم");
                    await r.player.setSinkId(output);
                    if (local !== r) return;
                    r.bridge = ctx.createMediaStreamDestination();
                    r.player.srcObject = r.bridge.stream;
                } else {
                    await ctx.setSinkId(output);
                    if (local !== r) return;
                    ctx.onsinkchange = () => {
                        if (local === r && ctx.sinkId !== output) stopLocal();
                    };
                }
            }
            if (local !== r) return;
            const level = ctx.createGain();
            level.gain.value = output ? 1 : 0.18;
            graph(r, ctx, level);
            r.meter = ctx.createAnalyser();
            r.samples = new Float32Array(r.meter.fftSize);
            level.connect(r.meter).connect(r.bridge ?? ctx.destination);
            await ctx.resume();
            if (local === r && r.player) await r.player.play();
            if (local !== r) return;
            if (!output)
                r.timeout = setTimeout(() => {
                    if (local === r) stopLocal();
                }, 8000);
            return source.label;
        } catch (err) {
            if (local === r) stopLocal();
            throw err;
        }
    }
    function isLoop(source, device) {
        const group = source.getSettings?.().groupId;
        if (group && group === device.groupId) return true;
        const cable = (s) =>
            s
                .match(/(?:^|\b)(CABLE(?:-[A-Z])?) (?:input|output)/i)?.[1]
                ?.toUpperCase();
        return (
            !!cable(source.label) && cable(source.label) === cable(device.label)
        );
    }
    function virtual(d) {
        return (
            /CABLE(?:-[A-Z])? (?:Input|Output)|VB-Audio|VoiceMeeter|Virtual Audio Cable/i.test(
                d.label,
            ) && !["default", "communications"].includes(d.deviceId)
        );
    }
    async function processMic(r) {
        if (
            r.ctx ||
            (!on("KyveStudio") && !on("EchoStudio") && !on("KyveSoundLab"))
        )
            return;
        try {
            const ctx = (r.ctx = new AudioContext()),
                dest = ctx.createMediaStreamDestination();
            graph(r, ctx, dest);
            r.output = dest.stream.getAudioTracks()[0];
            await ctx.resume();
            if (
                !r.output ||
                ctx.state !== "running" ||
                live.get(r.sender) !== r ||
                r.sender.track !== r.source
            )
                return;
            const processed = r.output;
            await replace.call(r.sender, processed);
            if (
                r.sender.track === processed &&
                (closed || live.get(r.sender) !== r || r.output !== processed)
            ) {
                await replace.call(r.sender, r.source);
                processed.stop();
            }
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
        clearInterval(r.redraw);
        output.stop();
        r.output = null;
        r.ctx?.close();
        r.ctx = null;
        r.order = null;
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
                if (r.sender.track !== track)
                    throw Error("ما تغيّر مسار الشير. جرّب نافذة KyveCover.");
            } catch (e) {
                track.stop();
                throw e;
            }
            if (closed || !on("ShareCover") || live.get(r.sender) !== r) {
                if (r.sender.track === track && r.source.readyState === "live")
                    await replace.call(r.sender, r.source);
                track.stop();
                throw Error("تغيّر البث");
            }
            // Static canvases need fresh frames for viewers who join later.
            r.redraw = setInterval(() => {
                c.drawImage(canvas, 0, 0);
                track.requestFrame?.();
            }, 500);
            track.requestFrame?.();
            r.output = track;
            cover = r;
            return true;
        } finally {
            changing = false;
        }
    }
    function update() {
        if (local) {
            if (!on("KyveStudio") && !on("EchoStudio") && !on("KyveSoundLab"))
                stopLocal();
            else if (local.wet) adjust(local);
        }
        for (const r of live.values()) {
            if (r.source.readyState === "ended") {
                dispose(r.sender);
                continue;
            }
            if (
                r.kind === "share"
                    ? !on("ShareCover")
                    : !on("KyveStudio") &&
                      !on("EchoStudio") &&
                      !on("KyveSoundLab")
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
        route,
        stopLocal,
        virtual,
        get local() {
            return local?.source.label || (local ? "المايك الأساسي" : "");
        },
        get sink() {
            return local?.output;
        },
        get peak() {
            if (!local?.meter) return 0;
            local.meter.getFloatTimeDomainData(local.samples);
            let peak = 0;
            for (const sample of local.samples)
                peak = Math.max(peak, Math.abs(sample));
            return peak;
        },
        get routed() {
            return !!local?.output;
        },
        get sharing() {
            return [...live.values()].some(
                (r) =>
                    r.kind === "share" &&
                    r.source.readyState === "live" &&
                    r.sender.track === r.source,
            );
        },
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
            stopLocal();
            undo.reverse().forEach((f) => f());
            for (const r of live.values())
                void restore(r)
                    .catch(() => {})
                    .finally(() => dispose(r.sender));
        },
    };
}
