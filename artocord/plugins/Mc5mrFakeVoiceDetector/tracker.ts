/* SPDX-License-Identifier: GPL-3.0-or-later */
export type Peer = { id: string; muted: boolean; deafened: boolean; serverMuted: boolean; serverDeafened: boolean; };
export type Evidence = { kind: "mute" | "deaf"; at: number; };
type Entry = Peer & { since: number; evidence?: Evidence; };
export class Tracker {
    channel = "";
    peers = new Map<string, Entry>();
    sync(channel: string, peers: Peer[], now: number) {
        const changed = new Set<string>();
        if (channel !== this.channel) { for (const [id, p] of this.peers) if (p.evidence) changed.add(id); this.peers.clear(); this.channel = channel; }
        const active = new Set<string>();
        for (const p of peers.slice(0, 500)) {
            active.add(p.id); const old = this.peers.get(p.id);
            if (!old || ["muted", "deafened", "serverMuted", "serverDeafened"].some(key => old[key as keyof Peer] !== p[key as keyof Peer])) {
                if (old?.evidence) changed.add(p.id); this.peers.set(p.id, { ...p, since: now });
            }
        }
        for (const [id, p] of this.peers) if (!active.has(id)) { if (p.evidence) changed.add(id); this.peers.delete(id); }
        return changed;
    }
    packet(id: unknown, flags: unknown, context: unknown, now: number, channel?: string) {
        if (typeof id !== "string" || !Number.isInteger(flags) || !(Number(flags) & 1) || (context != null && context !== "default") || (channel && channel !== this.channel)) return false;
        const p = this.peers.get(id);
        if (!p || p.evidence || p.serverMuted || p.serverDeafened || (!p.muted && !p.deafened) || now - p.since < 750) return false;
        p.evidence = { kind: p.deafened ? "deaf" : "mute", at: now }; return true;
    }
    get(id: string) { return this.peers.get(id)?.evidence; }
}
