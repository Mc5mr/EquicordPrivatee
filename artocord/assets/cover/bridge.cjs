// SPDX-License-Identifier: GPL-3.0-or-later
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("stage", {
    onPhoto: (fn) => ipcRenderer.on("stage:photo", (_, bytes) => fn(bytes)),
});
