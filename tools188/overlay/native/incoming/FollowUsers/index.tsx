/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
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
import type { Channel, User, VoiceState } from "@vencord/discord-types";
import { Menu, UserStore } from "@webpack/common";

import {
    getFollowedIds,
    getPrimaryId,
    handleVoiceStates,
    isFollowed,
    nameById,
    resetRuntime,
    setPaused,
    setPrimary,
    toggleFollow,
    unfollowAll
} from "./follow";
import { FollowIndicator } from "./FollowIndicator";
import { t } from "./i18n";
import { FollowIcon, StarIcon, UnfollowIcon } from "./icons";
import { resetLog } from "./log";
import { AUTHOR, settings } from "./settings";

const UserContext: NavContextMenuPatchCallback = (children, { user }: { user?: User; }) => {
    if (!user || user.id === UserStore.getCurrentUser()?.id) return;

    const followed = isFollowed(user.id);
    const strings = t();

    children.splice(-1, 0, (
        <Menu.MenuGroup>
            <Menu.MenuItem
                id="follow-users-toggle"
                label={followed ? strings.unfollow : strings.follow}
                action={() => toggleFollow(user.id)}
                icon={followed ? UnfollowIcon : FollowIcon}
                leadingAccessory={{ type: "icon", icon: followed ? UnfollowIcon : FollowIcon }}
            />
            {followed && getPrimaryId() !== user.id && (
                <Menu.MenuItem
                    id="follow-users-primary"
                    label={strings.setPrimary}
                    action={() => setPrimary(user.id)}
                    icon={StarIcon}
                    leadingAccessory={{ type: "icon", icon: StarIcon }}
                />
            )}
        </Menu.MenuGroup>
    ));
};

const ChannelContext: NavContextMenuPatchCallback = (children, { channel }: { channel: Channel; }) => {
    if (!channel || channel.type !== 2) return;

    const strings = t();
    const followedIds = getFollowedIds();
    const primaryId = getPrimaryId();
    const paused = settings.store.paused;

    const items = [
        <Menu.MenuItem
            key="current"
            id="follow-users-current"
            label={`${strings.currentTarget}: ${primaryId ? nameById(primaryId) : strings.nobody}`}
            disabled
        />,
        <Menu.MenuItem
            key="status"
            id="follow-users-status"
            label={`${strings.status}: ${paused ? strings.paused : strings.following}`}
            disabled
        />,
        <Menu.MenuSeparator key="separator" />
    ];

    if (!followedIds.length) {
        items.push(<Menu.MenuItem key="empty" id="follow-users-empty" label={strings.nobody} disabled />);
    } else {
        for (const userId of followedIds) {
            items.push(
                <Menu.MenuItem
                    key={userId}
                    id={`follow-user-${userId}`}
                    label={`${nameById(userId)}${userId === primaryId ? " ★" : ""}`}
                    action={() => setPrimary(userId)}
                />
            );
        }
        items.push(
            <Menu.MenuSeparator key="separator-2" />,
            <Menu.MenuItem
                key="pause"
                id="follow-users-pause"
                label={paused ? strings.resume : strings.pause}
                action={() => setPaused(!paused)}
            />,
            <Menu.MenuItem
                key="remove-all"
                id="follow-users-remove-all"
                label={strings.unfollowAll}
                color="danger"
                action={unfollowAll}
            />
        );
    }

    children.splice(-1, 0, (
        <Menu.MenuItem id="follow-users-list" label={`${strings.followList} (${followedIds.length})`}>
            {items}
        </Menu.MenuItem>
    ));
};

migratePluginSettings("Follow Users", "FollowUser");

export default definePlugin({
    name: "Follow Users",
    description: "Follow multiple users across voice channels with primary priority, audio mirroring, slot-freed auto-join, and live diagnostics.",
    authors: [AUTHOR, Devs.r],

    settings,

    settingsAboutComponent: () => (
        <Paragraph>
            {t().basedOn} <Link href="https://github.com/6mmr">طمره</Link> • 6mr_.
        </Paragraph>
    ),

    dependencies: ["ServerListAPI"],

    renderIndicator: ErrorBoundary.wrap(FollowIndicator, { noop: true }),

    start() {
        addServerListElement(ServerListRenderPosition.Above, this.renderIndicator);
    },

    stop() {
        removeServerListElement(ServerListRenderPosition.Above, this.renderIndicator);
        resetRuntime();
        resetLog();
    },

    contextMenus: {
        "user-context": UserContext,
        "channel-context": ChannelContext
    },

    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[]; }) {
            handleVoiceStates(voiceStates as any);
        }
    }
});
