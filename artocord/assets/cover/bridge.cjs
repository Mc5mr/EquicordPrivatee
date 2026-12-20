// SPDX-License-Identifier: GPL-3.0-or-later
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("stage", {
    ready: (ok) => ipcRenderer.send("stage:ready", ok === true),
    onPhoto: (fn) => ipcRenderer.on("stage:photo", (_, bytes) => fn(bytes)),
});
