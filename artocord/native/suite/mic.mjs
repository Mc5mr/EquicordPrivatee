// SPDX-License-Identifier: GPL-3.0-or-later
import { cableInput } from "./model.mjs";
export function matchInput(store, deviceId, label, cable) {
    const devices = store?.getInputDevices?.() || {};
    const rows = Array.from(devices.values?.() ?? Object.values(devices));
    if (cable) return cableInput(label, rows);
    if (deviceId === "default") return { id: "default", name: "Default" };
    const clean = (s) =>
        String(s || "")
            .toLowerCase()
            .replace(/\s*\([a-f0-9]{4}:[a-f0-9]{4}\)$/i, "")
            .replace(/\s+/g, " ")
            .trim();
    const exact = rows.find((d) => d.id === deviceId);
    if (exact) return exact;
    const matches = rows.filter(
        (d) =>
            d.id &&
            !["default", "communications"].includes(d.id) &&
            clean(label) &&
            clean(d.name) === clean(label),
    );
    return matches.length === 1 ? matches[0] : null;
}
export async function selectInput(host, store, device) {
    if (!device?.id)
        throw Error(
            "ما لقينا مدخل مطابق واحد. حدّد المايك من إعدادات صوت ديسكورد.",
        );
    const common = host.Webpack.Common;
    if (store?.getInputDeviceId?.() === device.id) return;
    if (common.MediaEngineActions?.setInputDevice)
        await common.MediaEngineActions.setInputDevice(device.id);
    else if (common.FluxDispatcher?.dispatch)
        await common.FluxDispatcher.dispatch({
            type: "AUDIO_SET_INPUT_DEVICE",
            id: device.id,
        });
    else throw Error("تغيير مدخل ديسكورد غير متاح");
    for (let i = 0; i < 12; i++) {
        if (store?.getInputDeviceId?.() === device.id) return;
        await new Promise((resolve) => setTimeout(resolve, 75));
    }
    throw Error(
        "ديسكورد ما أكّد تغيير المايك. اختَر " +
            device.name +
            " من إعدادات الصوت.",
    );
}
