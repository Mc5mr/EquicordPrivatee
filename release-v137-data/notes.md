Mc5mr Equicord 137

- Added Mc5mrAFK: the upper-right moon button opens an Arabic account/session panel with avatars, add-account and add-room controls.
- Added encrypted local token storage, manual server/DM-call targets, displayed mute/deafen/fake-camera state and paused fake-stream announcements.
- Added optional selected random activities, saved-room movement, per-room Gateway sessions, shared account pacing, bounded recovery and Stop All.
- Corrected RTC 4014 handling for server migration; kicks and rejected connections stop rather than forcing rejoin.
- Selecting a saved account clears any typed token. The global add button starts a fresh account form, and each account's plus starts a clean room form.
- Moving rooms cancels unsent stream announcements, removes the previous stream announcement, and ignores state/error callbacks from a replaced voice transport.
- Voice rate-limit disconnects stop every auxiliary session for that account; terminated private calls do not automatically reconnect.
- Kept the existing commands, stream controls and other plugins.

Validation: the private Windows build at ddae3db326fc39ac749b3a1e5c77530a7a8aadba passed TypeScript, client/installer packaging and embedded plugin checks. Synthetic Gateway/DM routing, per-room isolation, rate-limit shutdown, encrypted-vault behavior, native DAVE delegation, room-movement cleanup, stale transport callbacks and real React/Chromium panel interactions are covered. Release files are reconstructed from that exact build and checked with SHA256 before and after publication.

AFK transports remain silent and do not capture microphone, camera or screen. Fake camera/share are announced states, not usable video feeds. Live private-call admission, simultaneous server sessions, remote fake icons and DAVE negotiation still require owner testing inside Discord. There is no guarantee against account restrictions or rate limits; Discord restricts personal-account automation.

Fully close Discord, run Reinstall / Repair with this installer, restart Discord, enable Mc5mrAFK and open the moon icon in the upper-right corner.

