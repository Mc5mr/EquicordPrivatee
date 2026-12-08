/* Mc5mr chat controls — GPL-3.0-or-later */
type Preferences = { plugins: Record<string, any>; uiElements: { chatBarButtons: Record<string, any>; }; };
export function restoreChatControls150(settings: Preferences) {
    const own = settings.plugins.Mc5mrChatControls ??= { enabled: true };
    if (own.restored150) return false;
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

