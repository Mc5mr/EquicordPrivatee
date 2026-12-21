# KyveCord 184 community adaptations

The plugin UI lists the KyveCord maintainers Mc5mr and 6mr_. Upstream credits from the supplied userplugins archive are retained here.

- VoicePanelButtons (Devs.r, Vencord contributors) supplies the four button visibility options.
- VoiceSettings (Sharp, Vencord contributors) supplies the bitrate and release-delay settings and patches.
- FollowUsers (6mr_, Devs.r, based on cegged) supplies follow, priority, cooldown, diagnostics and language logic.
- vc-followUser (Devs.x2b, zfrancesck1, TrashCord contributors) supplies the single-target follow logic.
- $ 6mr (Devs.r) supplies guild filtering for VoiceExplorer. Remote control, history and automation from that package are excluded.

- UserRadar by k1ng_op and Devs.r supplies the notification panel and local activity modules. This port restricts watchlist events to friends.
- FriendsInVoice by mPhpMaster supplies room and member construction and visibility checks. The integration keeps KyveCord navigation, presentation and local preferences.
- PasscodeLock (arg0NNY) and SmoothMessages (x2b) retain the existing compatible versions.

The seven local utilities in tools.ts are independent implementations. They do not change server permissions, execute remote commands, misrepresent call status to others or move other people. Local badges identify project roles in KyveCord and do not represent official Vencord recognition.
