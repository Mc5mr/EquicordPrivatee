# Mc5mr Equicord 157

- Remove Friends in Voice from plugin registration, including its page, subscriptions and watchers.
- Load the voice-card DSP from a local packaged WASM file only when Start is pressed. No AudioContext, microphone capture, WASM compilation or 16 MiB DSP instance is created while stopped. Stop releases the context, microphone, worklet port and media-store listener; ordinary mute/deafen suspends processing.
- Preserve all six voice cards, echo 0–100%, output gain 0–200%, routing safeguards and the existing fixed-memory DSP. This does not claim zero RAM use for Discord or measure whole-client performance on the user's machine.
- Add a red flag next to voice/member-list names when a new raw speaking signal is received while the peer advertises mute/deafen in the current call. Ignore transition packets, clear evidence when state/channel/account changes or the connection closes, retain at most 500 peers and use no polling timer. The flag is a state-conflict signal, not proof of intentional fakery or silent listening.
- Retain experimental fake-server controls with local native audio restoration instead of replacing them with ordinary server-mute buttons. Fix button visibility after joining/changing permissions. Avoid native connection enumeration and peer playback scans while the controls are idle.
- The fake-server controls request real own-member server flags and attempt to separate them from local audio. Permission checks, ordinary self mute/deafen, hardware mute, authentication errors and rate limits remain respected. Continued speaking/listening at a remote receiver has not been verified in a real Discord call; server enforcement can still interrupt audio. They remain explicitly experimental. Existing server states and failure cleanup may require manual removal.

Validation: detector state/transition fixtures, fake-server lifecycle/native audio fixtures, voice-card lifecycle tests, unchanged real WASM execution, JavaScript syntax checks, Chromium UI interaction/cleanup checks, pinned baseline package digests and generated asset digests. These tests do not replace a real call and microphone test.

- Register detector metadata for the plugin list and settings modal; replace withdrawn 156 with 157.
