// SPDX-License-Identifier: GPL-3.0-or-later
export function dmControls(host, notice, on, account) {
    const common = host.Webpack.Common;
    let active, interval, end;
    const subscribers = new Set();
    function stop() {
        clearInterval(interval);
        clearTimeout(end);
        if (!active) return;
        active = null;
        for (const notify of subscribers) notify();
    }
    function toggle(channel) {
        const id = channel?.id;
        if (!id || ![1, 3].includes(channel.type)) return;
        const cancel = active?.id === id;
        stop();
        if (cancel) return;
        const owner = account(),
            started = Date.now();
        const action = host.Webpack.findByProps?.("startTyping", "stopTyping");
        const pulse = () => {
            if (
                owner !== account() ||
                !on("FakeTyping") ||
                common.SelectedChannelStore?.getChannelId?.() !== id
            )
                return stop();
            if (Date.now() - started > 50500) return clearInterval(interval);
            try {
                const result = action?.startTyping
                    ? action.startTyping(id)
                    : common.FluxDispatcher.dispatch({
                          type: "TYPING_START_LOCAL",
                          channelId: id,
                      });
                Promise.resolve(result).catch(() => {
                    if (active?.started === started) {
                        stop();
                        notice("ما قدرنا نشغّل مؤشر الكتابة");
                    }
                });
            } catch {
                stop();
                notice("مؤشر الكتابة غير متاح");
            }
        };
        active = { id, started };
        // The last native pulse expires after about ten seconds.
        interval = setInterval(pulse, 8300);
        end = setTimeout(stop, 60000);
        pulse();
        for (const notify of subscribers) notify();
    }
    function button(name) {
        if (name !== "FakeTyping") return;
        const icon = ({
            width = 21,
            height = 21,
            color = "currentColor",
        } = {}) => {
            const h = common.React.createElement;
            return h(
                "svg",
                {
                    width,
                    height,
                    viewBox: "0 0 24 24",
                    stroke: color,
                    strokeWidth: 1.8,
                    fill: "none",
                    strokeLinecap: "round",
                    "aria-hidden": true,
                },
                h("path", {
                        d: "M4 4h16q2 0 2 2v10q0 2-2 2h-9l-6 4v-4H4q-2 0-2-2V6q0-2 2-2Z M7 11h.2M12 11h.2M17 11h.2",
                }),
            );
        };
        function render({ channel, isMainChat }) {
            const { React } = common,
                h = React.createElement;
            const [, refresh] = React.useReducer((x) => x + 1, 0);
            React.useEffect(() => {
                subscribers.add(refresh);
                return () => subscribers.delete(refresh);
            }, []);
            if (!isMainChat || ![1, 3].includes(channel?.type) || !on(name))
                return null;
            const running = active?.id === channel.id;
            const tip = running
                    ? "وقف الكتابة"
                    : "Typing · يظهر للطرف الثاني لمدة دقيقة";
            const B = host.Api.ChatButtons?.ChatBarButton;
            const click = () => toggle(channel);
            return h(
                B || "button",
                B
                    ? {
                          tooltip: tip,
                          onClick: click,
                          buttonProps: { "aria-pressed": running },
                      }
                    : { title: tip, onClick: click },
                h(icon, { color: running ? "#54f2cc" : "currentColor" }),
            );
        }
        return { icon, render };
    }
    return { stop, button, toggle };
}
