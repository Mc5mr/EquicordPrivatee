/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IpcMainInvokeEvent } from "electron";
import { readFile } from "fs/promises";
import { join } from "path";

import type { NativeWebhookResponse, NightyGiftWebhookConfig } from "./types";
function getNightyConfigPath() {
    const appData = process.env.APPDATA;
    if (!appData) return null;

    return join(appData, "Nighty Selfbot", "data", "scripts", "json", "nitro_sniper", "nitro_sniper_config.json");
}

export async function getNightyGiftWebhookConfig(_: IpcMainInvokeEvent): Promise<NightyGiftWebhookConfig | null> {
    const configPath = getNightyConfigPath();
    if (!configPath) return null;

    try {
        const raw = await readFile(configPath, "utf-8");
        const data = JSON.parse(raw);
        return {
            enabled: Boolean(data.gift_webhook_enabled),
            url: typeof data.gift_webhook_url === "string" ? data.gift_webhook_url : ""
        };
    } catch {
        return null;
    }
}

export async function sendWebhook(_: IpcMainInvokeEvent, webhookUrl: string, payload: string): Promise<NativeWebhookResponse> {
    try {
        const url = verifiedWebhookUrl(webhookUrl);
        if (typeof payload !== "string" || Buffer.byteLength(payload, "utf8") > 256 * 1024) throw new Error("Webhook payload is too large.");

        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: payload,
            redirect: "error",
            signal: AbortSignal.timeout(15_000)
        });

        return {
            status: response.status,
            data: await readWebhookResponse(response)
        };
    } catch (error) {
        return {
            status: -1,
            data: error instanceof Error ? error.message : String(error)
        };
    }
}

function verifiedWebhookUrl(raw: string): URL {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443"
        || !["discord.com", "discordapp.com", "canary.discord.com", "ptb.discord.com"].includes(url.hostname)
        || !/^\/api(?:\/v\d+)?\/webhooks\/\d{10,25}\/[A-Za-z0-9_-]{20,200}$/.test(url.pathname)) {
        throw new Error("A valid HTTPS Discord webhook is required.");
    }
    url.searchParams.set("wait", "true");
    return url;
}

async function readWebhookResponse(response: Response): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = []; let length = 0;
    for (;;) {
        const {done, value} = await reader.read(); if (done) break;
        length += value.byteLength;
        if (length > 128 * 1024) { await reader.cancel(); throw new Error("Webhook response is too large."); }
        chunks.push(value);
    }
    return Buffer.concat(chunks).toString("utf8");
}
