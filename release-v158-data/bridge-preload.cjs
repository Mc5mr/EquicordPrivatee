/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
(() => {
    const {contextBridge, ipcRenderer} = require('electron');
    const api = Object.freeze({load: () => ipcRenderer.invoke('MC5MR_VOICE_CARDS_WASM_158')});
    if (process.contextIsolated) contextBridge.exposeInMainWorld('Mc5mrVoiceCardNative', api);
    else globalThis.Mc5mrVoiceCardNative = api;
})();

