// SPDX-License-Identifier: GPL-3.0-or-later
import { BrowserWindow, desktopCapturer, Menu } from "electron";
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
    if (stage && !stage.isDestroyed()) {
        stage.webContents.send("stage:photo", bytes);
        stage.show();
        stage.focus();
        return;
    }
    const file = join(folder, "cover", "index.html");
    const win = (stage = new BrowserWindow({
        width: 960,
        height: 540,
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
    const wc = win.webContents,
        session = wc.session;
    win.removeMenu();
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.on("will-navigate", (e) => e.preventDefault());
    win.once("closed", () => {
        if (stage === win) stage = null;
        session.setDisplayMediaRequestHandler(null);
    });
    session.setDisplayMediaRequestHandler(async (req, done) => {
        let answered = false;
        function finish(result) {
            if (!answered) {
                answered = true;
                done(result);
            }
        }
        const allowed = () =>
            !win.isDestroyed() &&
            licensed() &&
            req.frame === wc.mainFrame &&
            wc.getURL() === pathToFileURL(file).href;
        try {
            if (
                !allowed() ||
                !req.userGesture ||
                !req.videoRequested ||
                req.audioRequested
            )
                return finish({});
            const sources = await desktopCapturer.getSources({
                types: ["window"],
                thumbnailSize: { width: 0, height: 0 },
            });
            if (!allowed()) return finish({});
            const choices = sources
                .filter(
                    (s) =>
                        s.id !== win.getMediaSourceId() &&
                        !s.name.startsWith("KyveCover"),
                )
                .map((s) => ({
                    label: s.name.replaceAll("&", "&&").slice(0, 100),
                    click: () => finish(allowed() ? { video: s } : {}),
                }));
            Menu.buildFromTemplate([
                { label: "اختر نافذة لعرضها للمشاهدين", enabled: false },
                { type: "separator" },
                ...choices,
                { label: "إلغاء", click: () => finish({}) },
            ]).popup({
                window: win,
                callback: () => setTimeout(() => finish({}), 100),
            });
        } catch {
            finish({});
        }
    });
    try {
        await win.loadFile(file);
        wc.send("stage:photo", bytes);
        win.show();
    } catch (err) {
        if (!win.isDestroyed()) win.destroy();
        throw err;
    }
}
