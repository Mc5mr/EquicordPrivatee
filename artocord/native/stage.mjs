// SPDX-License-Identifier: GPL-3.0-or-later
import { BrowserWindow, ipcMain, desktopCapturer, screen } from "electron";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
let stage;
export async function showStage(folder, bytes, licensed, target) {
    if (bytes === null) {
        stage?.destroy();
        return;
    }
    if (
        !(bytes instanceof Uint8Array) ||
        bytes.length > 9 * 1024 * 1024 ||
        bytes.length < 32 ||
        Buffer.from(bytes.subarray(0, 8)).toString("hex") !== "89504e470d0a1a0a"
    )
        throw Error("Invalid PNG");
    if (stage && !stage.isDestroyed()) throw Error("Cover already active");
    const manual = target === "manual";
    let display;
    if (target && !manual) {
        if (!/^screen:-?\d+(?::\d+)?$/.test(target))
            throw Error("Invalid display");
        const sources = await desktopCapturer.getSources({
            types: ["screen"],
            thumbnailSize: { width: 0, height: 0 },
        });
        const src = sources.find((s) => s.id === target);
        display = screen
            .getAllDisplays()
            .find((d) => String(d.id) === src?.display_id);
        if (!display || stage)
            throw Error(
                "ما قدرنا نطابق شاشة الشير. اختَر نافذة KyveCover يدويًا.",
            );
    }
    const file = join(folder, "cover", "index.html");
    const win = (stage = new BrowserWindow({
        frame: false,
        skipTaskbar: !target,
        resizable: false,
        minimizable: false,
        closable: !!target,
        width: 640,
        height: 360,
        useContentSize: true,
        show: false,
        autoHideMenuBar: true,
        backgroundColor: "#08090c",
        webPreferences: {
            preload: join(folder, "cover", "bridge.cjs"),
            partition: "kyve-stage-" + randomUUID(),
            sandbox: true,
            nodeIntegration: false,
            contextIsolation: true,
            backgroundThrottling: false,
        },
    }));
    const wc = win.webContents;
    win.removeMenu();
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.on("will-navigate", (e) => e.preventDefault());
    win.once("closed", () => {
        if (stage === win) stage = null;
    });
    try {
        await win.loadFile(file);
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => end(false), 8000);
            function end(ok) {
                clearTimeout(timeout);
                ipcMain.removeListener("stage:ready", ready);
                if (ok) resolve();
                else reject(Error("Image load failed"));
            }
            function ready(e, ok) {
                if (
                    e.sender === wc &&
                    e.senderFrame === wc.mainFrame &&
                    wc.getURL() === pathToFileURL(file).href
                )
                    end(ok === true);
            }
            ipcMain.on("stage:ready", ready);
            wc.send("stage:photo", bytes);
        });
        if (!licensed()) throw Error("Session expired");
        if (target) {
            if (display) {
                win.setBounds(display.bounds);
                win.setAlwaysOnTop(true, "screen-saver");
                win.setFullScreen(true);
            }
            wc.on("before-input-event", (_, event) => {
                if (
                    event.type === "keyDown" &&
                    event.key === "Escape" &&
                    !win.isDestroyed()
                )
                    win.destroy();
            });
            return await new Promise((resolve) => {
                win.once("closed", () => resolve(null));
                win.show();
                win.focus();
            });
        }
        win.showInactive();
        return win.getMediaSourceId();
    } catch (e) {
        if (!win.isDestroyed()) win.destroy();
        throw e;
    }
}
