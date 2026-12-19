/* SPDX-License-Identifier: GPL-3.0-or-later */
// Apply to a local microphone connection only. Don't change Discord's saved
// settings, input mode, self/server mute, soundshare, or the native binary.
const stages = [
    ["echoCancellation", "setEchoCancellation"],
    ["noiseSuppression", "setNoiseSuppression"],
    ["automaticGainControl", "setAutomaticGainControl"],
    ["noiseCancellation", "setNoiseCancellation"],
    ["noiseCancellationDuringProcessing", "setNoiseCancellationDuringProcessing"],
    ["noiseCancellationAfterProcessing", "setNoiseCancellationAfterProcessing"]
];

export function microphoneControl(resolveStores) {
    let noiseOnly = false;
    let sources, active = false, pending, revision = 0;
    let attempts = new WeakMap(), records = new WeakMap(), failed = new WeakSet(), state = "off";
    const listeners = new Set();
    function setStatus(next) {
        if (state === next) return;
        state = next;
        for (const callback of listeners) callback();
    }
    function owned(connection, user) {
        return !!user && connection?.context === "default" && !connection.destroyed
            && !connection.streamUserId && connection.userId === user;
    }
    function read(connection, key) {
        if (key === "noiseCancellation" && typeof connection.getNoiseCancellation === "function")
            return connection.getNoiseCancellation();
        return connection[key];
    }
    function silenceProcessing(connection) {
        let changes = records.get(connection);
        if (!changes) records.set(connection, changes = new Map());
        let missing = failed.has(connection), unverifiable = false;
        for (const [key, method] of stages) {
            if (noiseOnly && !key.startsWith("noise")) continue;
            try {
                if (typeof connection[method] !== "function") { missing = true; continue; }
                const agc = key === "automaticGainControl";
                const prior = read(connection, key);
                const observed = agc ? prior?.enabled : prior;
                if (observed === false) continue;
                // Some versions expose only setters for these two stages.
                const writeOnly = typeof observed !== "boolean";
                if (writeOnly && key !== "noiseCancellationDuringProcessing" && key !== "noiseCancellationAfterProcessing") {
                    missing = true;
                    continue;
                }
                if (writeOnly) {
                    unverifiable = true;
                    if (changes.has(key)) continue;
                }
                // Discord may re-enable processing on reconnect or a device change.
                // Never retry a rejected setter continuously.
                let rates = attempts.get(connection);
                if (!rates) attempts.set(connection,rates = new Map());
                const now = Date.now(), rate = rates.get(key);
                if (rate?.blocked || (rate && now-rate.since<4000 && rate.count>=3)) { missing = true; continue; }
                const attempt = rate && now-rate.since<4000 ? rate : {since:now,count:0};
                rates.set(key,attempt);
                attempt.count++;
                if (!changes.has(key)) changes.set(key, writeOnly ? undefined : agc ? { ...prior } : prior);
                connection[method](agc ? { ...prior, enabled: false, enableAnalog: false, enableDigital: false } : false);
                if (!writeOnly) {
                    const value = read(connection, key);
                    if ((agc ? value?.enabled : value) !== false) { missing = true; attempt.blocked=true; }
                }
            } catch { const rate=attempts.get(connection)?.get(key); if(rate)rate.blocked=true; failed.add(connection); missing = true; }
        }
        return missing ? "partial" : unverifiable ? "requested" : "confirmed";
    }
    function sync() {
        if (!active) return;
        try {
            const user = sources.UserStore.getCurrentUser()?.id;
            const connections = sources.MediaEngineStore.getMediaEngine()?.connections;
            if (!user || connections == null) return setStatus("waiting");
            if (typeof connections[Symbol.iterator] !== "function") return setStatus("unsupported");
            const own = Array.from(connections).filter(connection => owned(connection, user));
            if (!own.length) return setStatus("waiting");
            const summary = own.map(silenceProcessing);
            setStatus(summary.includes("partial") ? "partial" : summary.includes("requested") ? "requested" : "confirmed");
        } catch { setStatus("unsupported"); }
    }
    function schedule() {
        if (!active || pending != null) return;
        pending = setTimeout(() => { pending = undefined; sync(); }, 100);
    }
    function stop() {
        active = false;
        clearTimeout(pending);
        pending = undefined;
        try { sources?.FluxDispatcher?.unsubscribe("RTC_CONNECTION_STATE", schedule); } catch {}
        for (const store of [sources?.MediaEngineStore, sources?.UserStore]) {
            try { store?.removeChangeListener?.(schedule); } catch {}
        }
        let reconnect = false;
        if (sources) try {
            const user = sources.UserStore.getCurrentUser()?.id;
            for (const connection of sources.MediaEngineStore.getMediaEngine()?.connections ?? []) {
                if (!owned(connection, user)) continue;
                const changes = records.get(connection);
                if (!changes) continue;
                for (const [key, method] of stages) {
                    if (!changes.has(key)) continue;
                    const original = changes.get(key);
                    // Never guess the previous value of a write-only flag.
                    if (original === undefined) { reconnect = true; continue; }
                    try {
                        const current = read(connection, key);
                        if ((key === "automaticGainControl" ? current?.enabled : current) === false)
                            connection[method](original);
                    } catch { reconnect = true; }
                }
            }
        } catch { reconnect = true; }
        attempts = new WeakMap();
        records = new WeakMap();
        failed = new WeakSet();
        sources = undefined;
        setStatus(reconnect ? "reconnect" : "off");
    }
    function enable(on, filterOnly = false) {
        revision++;
        if (!on) { stop(); return; }
        if (active && noiseOnly !== filterOnly) stop();
        noiseOnly = filterOnly;
        if (active) { sync(); return; }
        try {
            const candidate = resolveStores();
            if (!candidate?.MediaEngineStore?.getMediaEngine || !candidate?.UserStore?.getCurrentUser)
                return setStatus("unsupported");
            sources = candidate;
            active = true;
            sources.MediaEngineStore.addChangeListener(schedule);
            sources.UserStore.addChangeListener(schedule);
            try { sources.FluxDispatcher?.subscribe("RTC_CONNECTION_STATE", schedule); } catch {}
            sync();
        } catch { stop(); setStatus("unsupported"); }
    }
    function configure(values) {
        const raw = values.rawMicrophone === true;
        enable(raw || values.disableNoiseFilter === true, !raw);
    }
    return {
        configure,
        enable,
        async initialize(readSettings) {
            const generation = ++revision;
            try {
                const saved = await readSettings();
                if (generation === revision && saved?.values) configure(saved.values);
            } catch { /* optional in older hosts */ }
        },
        snapshot: () => state,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
    };
}
