Mc5mr Equicord 138

- AFK starts in quiet mode: one active voice session per account, with random actions and fake camera/share activity disabled. Different accounts can run independently. Advanced behavior remains an explicit choice.
- Added green AFK health notifications showing the account, room and reason/code when a session stops, reconnects, recovers or is moved by Discord. Clicking opens the AFK panel. Tokens and transport secrets are excluded.
- Added encrypted review holds after authentication failures, invalid sessions and rate-limit disconnects. Holds survive restarting Discord. Authentication problems require manual account review and token refresh; rate-limit holds require manual review after a local precautionary cooldown.
- Removed repeated automatic identification after non-resumable sessions. Transient network recovery resumes an existing session with a bounded backoff. Server-authorized channel moves are accepted without forcing a return after a kick or inactivity policy.
- Redesigned /delete confirmation with the original conversation name, an own-message count, an irreversible-deletion warning and explicit confirmation. Added responsive live progress and Stop controls. DM/group scope, own-message boundaries, cancellation and account-change protection are retained.
- Integrated compatible pinned Vencord/Equicord and Arabic-plugin updates. Original source credits and licenses are retained. Native microphone patch files are pinned to a release and SHA256-verified before loading; requests are restricted to the Discord main frame.

Validation: synthetic Gateway/HTTP/vault/RTC tests and real React/Chromium UI tests. The release is published only after TypeScript, development and production builds, installer packaging, embedded-plugin checks and binary distribution reconstruction pass. All four public downloads are then checked against the tested Windows build.

There is no guarantee against Discord rate limits, account restrictions or password-reset requests. Personal-account automation is restricted by Discord. The local cooldown is a precaution, not a documented safe request rate. More than ten minutes of idle connection is tested with a synthetic clock; this is not a live-account uptime guarantee. Live private-call admission, advanced simultaneous sessions, remote fake icons and DAVE negotiation still need owner testing. Three-service hosting does not remove these limitations; no account tokens are uploaded to a hosting service by this build.

Fully close Discord, run Reinstall / Repair with the new installer, restart Discord and open Mc5mrAFK from the upper-right moon button. Keep quiet mode on for the conservative behavior. Disabling it does not guarantee that Discord will accept advanced actions.

