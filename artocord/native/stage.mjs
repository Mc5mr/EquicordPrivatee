// SPDX-License-Identifier: GPL-3.0-or-later
import { BrowserWindow, ipcMain } from "electron";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
let stage;
export async function showStage(folder, bytes, licensed) {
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
    const file = join(folder, "cover", "index.html");
    const win = (stage = new BrowserWindow({
        frame: false,
        skipTaskbar: true,
        resizable: false,
        minimizable: false,
        closable: false,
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
        win.showInactive();
        return win.getMediaSourceId();
    } catch (e) {
        if (!win.isDestroyed()) win.destroy();
        throw e;
    }
}
