// SPDX-License-Identifier: GPL-3.0-or-later
export const platforms = Object.freeze(['Off','Desktop','Web','iOS','Android','Xbox','PlayStation','VR']);
export function localPlatform() {
    let value = 'Off', revision = 0;
    const listeners = new Set();
    function set(next) {
        revision++;
        if (!platforms.includes(next)) next = 'Off';
        if (next === value) return;
        value = next;
        for (const notify of listeners) notify();
    }
    return {
        set,
        async load(read) {
            const token = ++revision;
            try {
                const saved = await read();
                if (revision === token) set(saved?.values?.localPlatform);
            } catch { /* Older hosts have no local badge. */ }
        },
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        snapshot: () => value
    };
}
export const badge = localPlatform();
