/* SPDX-License-Identifier: GPL-3.0-or-later */
// Exclude legacy plugins known to cause conflicts before patch registration.
const retired = new Set(['Mc5mrVoiceCards','VoiceCards','PlatformSpoofer']);
export const isRetiredPlugin = name => retired.has(name);
export function removeRetiredPlugins(registry) {
    const removed = Object.keys(registry).filter(isRetiredPlugin);
    for (const name of removed) delete registry[name];
    return removed;
}
