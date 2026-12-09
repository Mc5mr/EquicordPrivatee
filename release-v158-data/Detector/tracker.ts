/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export type Peer = { id: string; muted: boolean; deafened: boolean };
export type Evidence = { kind: "mute" | "deaf"; at: number };
type Entry = Peer & { since: number; evidence?: Evidence };
export class Tracker {
    channel = "";
    peers = new Map<string, Entry>();
    sync(channel: string, peers: Peer[], now: number) {
        const changed = new Set<string>();
        if (channel !== this.channel) {
            for (const [id, peer] of this.peers) if (peer.evidence) changed.add(id);
            this.peers.clear(); this.channel = channel;
        }
        const active = new Set<string>();
        for (const peer of peers.slice(0, 500)) {
            active.add(peer.id);
            const old = this.peers.get(peer.id);
            if (!old || old.muted !== peer.muted || old.deafened !== peer.deafened) {
                if (old?.evidence) changed.add(peer.id);
                this.peers.set(peer.id, { ...peer, since: now });
            }
        }
        for (const [id, peer] of this.peers) if (!active.has(id)) {
            if (peer.evidence) changed.add(id);
            this.peers.delete(id);
        }
        return changed;
    }
    packet(id: unknown, flags: unknown, context: unknown, now: number, channel?: string) {
        if (typeof id !== "string" || !Number.isInteger(flags) || (Number(flags) & 1) === 0 ||
            (context != null && context !== "default") || (channel && channel !== this.channel)) return false;
        const peer = this.peers.get(id);
        // Ignore packets during a mute transition. A past speaking bit never becomes evidence later.
        if (!peer || peer.evidence || !(peer.muted || peer.deafened) || now - peer.since < 700) return false;
        peer.evidence = { kind: peer.deafened ? "deaf" : "mute", at: now };
        return true;
    }
    get(id: string) { return this.peers.get(id)?.evidence; }
}

