/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export const offlineInVoice = (status: unknown, connected: boolean) => status === "offline" && connected;
export type Peer = { id: string; muted: boolean; deafened: boolean; };
export type Evidence = { kind: "mute" | "deaf"; at: number; };
type State = Peer & { since: number; speaking: boolean; evidence?: Evidence; };
// A raw SPEAKING voice bit is independent of UI speaking-duration calculations.
// Evidence lasts only for this voice session and this particular mute/deafen state.
export class VoiceSignalTracker {
    private channel = "";
    private peers = new Map<string, State>();
    sync(channel: string, peers: Peer[], now: number) {
        let changed = false;
        if (channel !== this.channel) { changed = this.peers.size > 0; this.clear(); this.channel = channel; }
        const active = new Set<string>();
        for (const peer of peers.slice(0, 500)) {
            active.add(peer.id);
            const old = this.peers.get(peer.id);
            if (!old || old.muted !== peer.muted || old.deafened !== peer.deafened) {
                changed ||= !!old?.evidence;
                this.peers.set(peer.id, { ...peer, since: now, speaking: old?.speaking ?? false });
            }
        }
        for (const [id, state] of this.peers) if (!active.has(id)) { changed ||= !!state.evidence; this.peers.delete(id); }
        return changed;
    }
    packet(userId: unknown, flags: unknown, context: unknown, now: number) {
        if (typeof userId !== "string" || typeof flags !== "number" || !Number.isFinite(flags) || (context != null && context !== "default")) return false;
        const state = this.peers.get(userId);
        if (!state) return false;
        state.speaking = !!(flags & 1);
        return this.settle(now);
    }
    settle(now: number) {
        let changed = false;
        for (const state of this.peers.values()) if (state.speaking && (state.muted || state.deafened) && !state.evidence && now - state.since >= 300) {
            state.evidence = { kind: state.deafened ? "deaf" : "mute", at: now }; changed = true;
        }
        return changed;
    }
    pending(now: number) {
        let wait = Infinity;
        for (const state of this.peers.values()) if (state.speaking && (state.muted || state.deafened) && !state.evidence) wait = Math.min(wait, Math.max(0, 300 - (now - state.since)));
        return wait;
    }
    get(userId: string) { return this.peers.get(userId)?.evidence; }
    clear() { this.channel = ""; this.peers.clear(); }
}
