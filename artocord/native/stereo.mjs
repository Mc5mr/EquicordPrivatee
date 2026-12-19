// SPDX-License-Identifier: GPL-3.0-or-later
// A request to the local Opus encoder, never a claim about received audio.
export function stereoControl(resolve) {
    const listeners = new Set(), bindings = new Map();
    let stores, emitter, timer, epoch = 0, state = "off";
    function status(value) {
        if (value === state) return;
        state = value;
        for (const fn of listeners) fn();
    }
    function own(c) {
        const id = stores?.UserStore.getCurrentUser()?.id;
        return !!id && c?.userId === id && c.context === "default" && !c.destroyed && !c.streamUserId;
    }
    function detach(c, restore) {
        const b = bindings.get(c);
        bindings.delete(c);
        b.active = false;
        try {
            if (b.target.setTransportOptions !== b.wrapper) return;
            if (b.descriptor) Object.defineProperty(b.target,"setTransportOptions",b.descriptor);
            else delete b.target.setTransportOptions;
            if (restore && !b.failed && b.target === c.conn && own(c)) {
                Promise.resolve(b.original.call(b.target,{audioEncoder:b.previous})).catch(()=>{});
            }
        } catch { /* A closed transport cannot be restored. */ }
    }
    function attach(c) {
        const target = c.conn, original = target?.setTransportOptions;
        if (typeof original !== "function") return;
        const encoder = c.getCodecOptions?.("opus")?.audioEncoder;
        if (!encoder || ![1,2].includes(encoder.channels) ||
            (encoder.name && String(encoder.name).toLowerCase() !== "opus")) return;
        const descriptor = Object.getOwnPropertyDescriptor(target,"setTransportOptions");
        if (descriptor && !descriptor.writable) return;
        const b = {target, original, descriptor, previous:{...encoder}, active:true, failed:false};
        function failed() {
            if (!b.active) return;
            b.failed = true;
            status("unsupported");
        }
        b.wrapper = function(options,...args) {
            const next = options?.audioEncoder;
            if (!b.active || b.failed || !next || !own(c) || c.conn !== target ||
                (next.name && String(next.name).toLowerCase() !== "opus"))
                return original.call(this,options,...args);
            b.previous = {...b.previous,...next};
            if (next.channels === 2) return original.call(this,options,...args);
            try {
                const result = original.call(this,{...options,audioEncoder:{...next,channels:2}},...args);
                if (result === false) {
                    failed();
                    return original.call(this,options,...args);
                }
                if (result?.then) return Promise.resolve(result).then(value=>{
                    if (value !== false) return value;
                    failed();
                    if (b.active && own(c) && c.conn === target) return original.call(this,options,...args);
                    return false;
                },()=>{
                    failed();
                    if (b.active && own(c) && c.conn === target) return original.call(this,options,...args);
                });
                return result;
            } catch {
                failed();
                return original.call(this,options,...args);
            }
        };
        target.setTransportOptions = b.wrapper;
        bindings.set(c,b);
        try {
            const result = original.call(target,{audioEncoder:{...encoder,channels:2}});
            if (result === false) failed();
            else Promise.resolve(result).then(value=>{if(value===false)failed();},failed);
        } catch { failed(); }
    }
    function sync() {
        if (!stores) return;
        try {
            const engine = stores.MediaEngineStore.getMediaEngine();
            if (emitter !== engine?.emitter) {
                emitter?.removeListener?.("connection",schedule);
                emitter = engine?.emitter;
                if (emitter?.removeListener) emitter.on?.("connection",schedule);
            }
            const all = engine?.connections;
            const local = new Set(Array.from(all instanceof Map ? all.values() : all ?? []).filter(own));
            for (const [c,b] of bindings)
                if (!local.has(c) || c.conn !== b.target) detach(c,false);
            let supported = true;
            for (const c of local) {
                if (!bindings.has(c)) attach(c);
                const b = bindings.get(c);
                if (!b || b.failed || b.target.setTransportOptions !== b.wrapper) supported = false;
            }
            status(!engine ? "unsupported" : !local.size ? "waiting" : supported ? "requested" : "unsupported");
        } catch { status("unsupported"); }
    }
    function schedule() {
        if (stores && timer == null) timer = setTimeout(()=>{ timer = undefined; sync(); },80);
    }
    function enable(on) {
        epoch++;
        if (!on) {
            for (const c of bindings.keys()) detach(c,true);
            for (const store of [stores?.MediaEngineStore,stores?.UserStore]) store?.removeChangeListener?.(schedule);
            emitter?.removeListener?.("connection",schedule);
            stores = emitter = undefined;
            clearTimeout(timer);
            timer = undefined;
            status("off");
            return;
        }
        if (!stores) {
            try {
                stores = resolve();
                stores.MediaEngineStore.addChangeListener(schedule);
                stores.UserStore.addChangeListener(schedule);
            } catch { enable(false); status("unsupported"); return; }
        }
        sync();
    }
    return {
        enable, snapshot:()=>state,
        subscribe(fn) { listeners.add(fn); return ()=>listeners.delete(fn); },
        async initialize(saved) {
            const token = ++epoch;
            try {
                const prefs = await saved;
                if (token === epoch) enable(prefs?.values?.stereoMicrophone === true);
            } catch { if (token === epoch) status("unsupported"); }
        }
    };
}
