/*
 * Follow Users, a Vencord plugin
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { addServerListElement, removeServerListElement, ServerListRenderPosition } from "@api/ServerList";
import { migratePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import type { User, VoiceState } from "@vencord/discord-types";
import {
    ChannelStore,
    Menu,
    SelectedChannelStore,
    UserStore
} from "@webpack/common";

import {
    autoFollow,
    getChannelId,
    getFollowedIds,
    getMemberCount,
    isFollowed,
    isUserLimited,
    notifyJoined,
    setPaused,
    toggleFollow
} from "./follow";
import { FollowIndicator } from "./FollowIndicator";
import { FollowIcon, FollowingIcon } from "./icons";
import { AUTHOR, settings } from "./settings";

const UserContext: NavContextMenuPatchCallback = (children, { user }: { user?: User; }) => {
    if (!user || user.id === UserStore.getCurrentUser().id) return;

    const followed = isFollowed(user.id);
    const icon = followed ? FollowingIcon : FollowIcon;

    children.splice(-1, 0, (
        <Menu.MenuGroup>
            <Menu.MenuItem
                id="vc-follow-user"
                label={followed ? "Unfollow User" : "Follow User"}
                action={() => toggleFollow(user.id)}
                icon={icon}
                leadingAccessory={{ type: "icon", icon }}
            />
        </Menu.MenuGroup>
    ));
};

migratePluginSettings("Follow Users", "FollowUser");

export default definePlugin({
    name: "Follow Users",
    description: "Follow multiple users and automatically join their voice channel",
    authors: [AUTHOR, Devs.r],

    settings,

    dependencies: ["ServerListAPI"],

    settingsAboutComponent: () => (
        <Paragraph>
            GitHub: <Link href="https://github.com/6mmr">cegged</Link>
        </Paragraph>
    ),

    renderIndicator: ErrorBoundary.wrap(FollowIndicator, { noop: true }),

    start() {
        addServerListElement(ServerListRenderPosition.Above, this.renderIndicator);
    },

    stop() {
        removeServerListElement(ServerListRenderPosition.Above, this.renderIndicator);
    },

    contextMenus: {
        "user-context": UserContext
    },

    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[]; }) {
            const {
                onlyManualTrigger,
                paused,
                autoMoveBack,
                channelFull
            } = settings.store;

            const followedIds = getFollowedIds();
            if (!followedIds.length) return;

            const myId = UserStore.getCurrentUser().id;

            for (const { userId, channelId, oldChannelId } of voiceStates) {
                if (channelId === oldChannelId) continue;

                const isMe = userId === myId;
                const isFollowedUser = followedIds.includes(userId);

                if (isMe && !onlyManualTrigger) {
                    const target = followedIds
                        .map(id => getChannelId(id))
                        .find(Boolean);

                    if (!channelId && oldChannelId && oldChannelId === target) {
                        setPaused(true);
                        continue;
                    }

                    if (channelId && channelId === target) {
                        setPaused(false);
                    }
                }

                if (onlyManualTrigger || paused) {
                    if (isFollowedUser && channelId) notifyJoined(channelId, userId);
                    continue;
                }

                if (autoMoveBack && isMe && channelId && oldChannelId) {
                    const target = followedIds
                        .map(id => getChannelId(id))
                        .find(Boolean);

                    if (target && channelId !== target) {
                        autoFollow(target);
                        continue;
                    }
                }

                if (
                    channelFull &&
                    isFollowedUser &&
                    !isMe &&
                    !channelId &&
                    oldChannelId &&
                    oldChannelId !== SelectedChannelStore.getVoiceChannelId()
                ) {
                    const channel = ChannelStore.getChannel(oldChannelId);
                    const justFreedUp =
                        channel &&
                        isUserLimited(channel) &&
                        getMemberCount(oldChannelId) === channel.userLimit - 1;

                    if (justFreedUp) {
                        autoFollow(oldChannelId);
                        continue;
                    }
                }

                if (!isFollowedUser) continue;

                if (channelId) {
                    notifyJoined(channelId, userId);
                    autoFollow(channelId);
                }
            }
        }
    }
});
