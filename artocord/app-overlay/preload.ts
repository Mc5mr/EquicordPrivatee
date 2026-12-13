/* SPDX-License-Identifier: GPL-3.0-or-later */
import { contextBridge, ipcRenderer } from "electron/renderer";
const bridge = {
    info: () => ipcRenderer.invoke("artocord:license-info"),
    activate: (server: string, code: string) => ipcRenderer.invoke("artocord:activate", server, code),
    retry: () => ipcRenderer.invoke("artocord:retry-license"),
    openUpdater: () => ipcRenderer.invoke("artocord:open-updater"),
    updateState: () => ipcRenderer.invoke("artocord:update-state"),
    check: () => ipcRenderer.invoke("artocord:check-update"),
    download: () => ipcRenderer.invoke("artocord:download-update"),
    install: () => ipcRenderer.invoke("artocord:install-update"),
    onUpdate: (callback: (value: unknown) => void) => { const listener = (_event: unknown, value: unknown) => callback(value); ipcRenderer.on("artocord:update", listener); return () => ipcRenderer.removeListener("artocord:update", listener); },
    onNotice: (callback: (value: string) => void) => { const listener = (_event: unknown, value: string) => callback(value); ipcRenderer.on("artocord:notice", listener); return () => ipcRenderer.removeListener("artocord:notice", listener); }
};
contextBridge.exposeInMainWorld("Artocord", bridge);
