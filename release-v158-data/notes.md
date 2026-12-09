# Mc5mr Equicord 158

- Fix a startup defect introduced in 156/157: voice feature dependencies were captured before Discord finished initializing them. Register patches before startup, then populate live bindings at the existing WebpackReady barrier before starting the features.
- New voice renderers return no UI before readiness and have a local React error boundary. Missing dependencies disable the new features rather than breaking Discord's interface.
- Retain removal of Friends in Voice, on-demand local WASM loading and red voice-state conflict flags.
- Fake-server controls remain experimental. Remote audio continuity has not been verified; server enforcement may still interrupt audio.
- No account, theme or plugin settings are deleted or reset.

Validation: reproduce the former delayed-start failure with eager dependency snapshots; verify corrected startup and all controls with modules initially unavailable and initialized later; Chromium UI and lifecycle tests; real Electron isolated-preload WASM loading; unchanged DSP execution; package/download SHA-256 checks.
