/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
(() => {
    const {ipcMain} = require('electron');
    const {readFileSync} = require('node:fs');
    const {join} = require('node:path');
    ipcMain.handle('MC5MR_VOICE_CARDS_WASM_158', event => {
        let origin;
        try { origin = new URL(event.senderFrame.url); } catch { throw Error('Unavailable voice-card origin'); }
        if (origin.protocol !== 'https:' || !['discord.com','ptb.discord.com','canary.discord.com'].includes(origin.hostname)) throw Error('Unavailable voice-card origin');
        return new Uint8Array(readFileSync(join(__dirname, 'mc5mr-voice-cards.wasm')));
    });
})();

