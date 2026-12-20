// SPDX-License-Identifier: GPL-3.0-or-later
export function peer(mode, receive, status) {
    const pc = new RTCPeerConnection({ iceServers: [] });
    let channel,
        closed = false,
        last = -Infinity;
    const expiry = setTimeout(() => {
        if (channel?.readyState !== "open") stop();
    }, 180000);
    function stop() {
        if (closed) return;
        closed = true;
        clearTimeout(expiry);
        channel?.close();
        pc.close();
        status("مغلق");
    }
    function attach(c) {
        if (channel || c.label !== mode) {
            c.close();
            return;
        }
        channel = c;
        c.onopen = () => status("متصل");
        c.onclose = stop;
        c.onmessage = (e) => {
            if (
                closed ||
                typeof e.data !== "string" ||
                e.data.length > 600 ||
                performance.now() - last < 300
            )
                return;
            last = performance.now();
            try {
                const msg = JSON.parse(e.data);
                if (msg && typeof msg === "object") receive(msg);
            } catch {}
        };
    }
    pc.ondatachannel = (e) => attach(e.channel);
    pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") stop();
    };
    async function local(desc) {
        await pc.setLocalDescription(desc);
        if (pc.iceGatheringState !== "complete")
            await new Promise((resolve) => {
                const timer = setTimeout(resolve, 4500);
                pc.onicegatheringstatechange = () => {
                    if (pc.iceGatheringState === "complete") {
                        clearTimeout(timer);
                        resolve();
                    }
                };
            });
        if (!/^a=candidate:/m.test(pc.localDescription.sdp)) {
            stop();
            throw Error("لا يوجد عنوان اقتران محلي متاح على هذه الشبكة");
        }
        return btoa(JSON.stringify(pc.localDescription));
    }
    async function remote(code, type) {
        if (code.length > 24000) throw Error("حجم غير صالح");
        const d = JSON.parse(atob(code.trim()));
        if (
            d.type !== type ||
            !/^m=application /m.test(d.sdp) ||
            /^m=(?!application )/m.test(d.sdp)
        )
            throw Error("كود اقتران غير صالح");
        await pc.setRemoteDescription({ type, sdp: d.sdp });
    }
    return {
        stop,
        send(obj) {
            if (channel?.readyState !== "open")
                throw Error("أكمل الاقتران أولًا");
            channel.send(JSON.stringify(obj));
        },
        offer() {
            attach(pc.createDataChannel(mode));
            return localOffer();
        },
        async answer(code) {
            await remote(code, "offer");
            return local(await pc.createAnswer());
        },
        finish: (code) => remote(code, "answer"),
    };
    async function localOffer() {
        return local(await pc.createOffer());
    }
}
