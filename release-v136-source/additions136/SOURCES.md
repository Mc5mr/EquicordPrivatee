# Reviewed additions in 136

- DraftVault 0.3.1 beta: https://github.com/d12w/DraftVault/tree/91282282146cebf8cb7be2893cddc1d99a4c7ee3 (DraftVault-0.3.1-beta.zip). GPL-3.0-or-later, d12w. The archive's README and metadata are retained. Integration records the source author and closes the vault modal when an account reconnects.
- BetterRes: https://github.com/theokyr/vencord-plugins/tree/576f2bb4415c827accd6d1bc8f77a67a2eb87828/plugins/betterRes. GPL-3.0-or-later, kamaras. Uses native plugin settings; removes the optional SettingsHub UI and unrelated premium-feature permission patches. Existing stream presets and their restrictions remain intact.

Both additions are opt-in and use ordinary plugin enable/disable controls. DraftVault stores drafts only in local IndexedDB; restoring a version fills the composer and does not send a message. BetterRes changes quality choices; it cannot guarantee the encoder will deliver every requested size or rate.

PlatformSpoofer retains its original Drag/neoarz attribution and setting values. The current Gateway IDENTIFY payload is patched while keeping authentication and unrelated properties intact. Tests use isolated cached Discord function fixtures with synthetic inputs, never account tokens or live Gateway connections. Remote presence icons and experimental console/VR identity values require a live Discord session to verify.
