/* Mc5mr chat controls — GPL-3.0-or-later */
type Preferences = { plugins: Record<string, any>; uiElements: { chatBarButtons: Record<string, any>; }; };
export function restoreChatControls150(settings: Preferences) {
    const own = settings.plugins.Mc5mrChatControls ??= { enabled: true };
    let restoredGuard = false;
    if (!own.restoredGuard151) {
        settings.plugins.Mc5mrStreamGuard ??= {};
        settings.plugins.Mc5mrStreamGuard.enabled = true;
        own.restoredGuard151 = true;
        restoredGuard = true;
    }
    if (own.restored150) return restoredGuard;
    for (const name of ["FakeDM", "SelfDestruct", "StreamProof", "Mc5mrChatControls", "ChatInputButtonAPI"]) {
        settings.plugins[name] ??= { enabled: true };
        settings.plugins[name].enabled = true;
    }
    for (const name of ["FakeDM", "SelfDestruct", "StreamProof"]) {
        settings.uiElements.chatBarButtons[name] ??= {};
        settings.uiElements.chatBarButtons[name].enabled = true;
    }
    own.restored150 = true;
    return true;
}

