/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export function offlineInVoice(status: unknown, connected: boolean) { return status === "offline" && connected; }
export class VoiceSignalTracker {
    private flags = new Map<string, { value: string; since: number; }>();
    observe(id: string, input: { muted: boolean; deafened: boolean; speaking: boolean; duration: number; soundSharing: boolean; }, now: number) {
        const value = `${input.muted}:${input.deafened}`;
        if ((!input.muted && !input.deafened) || input.soundSharing) { this.flags.delete(id); return { conflict: undefined, wait: 0 }; }
        let entry = this.flags.get(id);
        if (!entry || entry.value !== value) { entry = { value, since: now }; this.flags.set(id, entry); }
        if (!input.speaking) return { conflict: undefined, wait: 0 };
        const wait = Math.max(0, 1000 - (now - entry.since), 1000 - input.duration);
        return { conflict: wait === 0 ? input.deafened ? "deaf" as const : "mute" as const : undefined, wait };
    }
    prune(active: Set<string>) { for (const id of this.flags.keys()) if (!active.has(id)) this.flags.delete(id); }
    clear() { this.flags.clear(); }
}
