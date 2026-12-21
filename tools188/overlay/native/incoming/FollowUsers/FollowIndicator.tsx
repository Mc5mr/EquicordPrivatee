/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import {
    ChannelStore,
    GuildStore,
    Popout,
    Tooltip,
    useRef,
    useState,
    useStateFromStores,
    VoiceStateStore
} from "@webpack/common";

import { getFollowedIds, getJoinTarget, getPrimaryId, getVoiceLocation, joinNow, nameOf } from "./follow";
import { cl, FollowPanel, glassProps, useUser } from "./FollowPanel";
import { t } from "./i18n";
import { FollowIcon, PauseBarsIcon } from "./icons";
import { settings } from "./settings";

const SafeFollowPanel = ErrorBoundary.wrap(FollowPanel, { noop: false });

export function FollowIndicator() {
    const strings = t();
    const { followedIds: rawIds, paused, transparency } = settings.use([
        "followedIds", "primaryId", "paused", "transparency", "language"
    ]);
    void rawIds;

    const followedIds = getFollowedIds();
    const primaryId = getPrimaryId();
    const primary = useUser(primaryId);
    const target = useStateFromStores([VoiceStateStore, ChannelStore], () => getJoinTarget());
    const location = useStateFromStores(
        [VoiceStateStore, ChannelStore, GuildStore],
        () => (target ? getVoiceLocation(target.userId) : null)
    );
    const [panelOpen, setPanelOpen] = useState(false);
    const indicatorRef = useRef<HTMLDivElement>(null);

    if (!followedIds.length) return null;

    const title = followedIds.length === 1 ? nameOf(primary) : strings.followingCount(followedIds.length);
    const closePanel = (restoreFocus?: boolean) => {
        setPanelOpen(false);
        if (restoreFocus) indicatorRef.current?.focus();
    };

    const badgeState = paused ? "paused" : location ? "active" : "idle";

    return (
        <div className={cl("container")}>
            <Popout
                position="right"
                align="center"
                nudgeAlignIntoViewport
                spacing={16}
                animation={Popout.Animation.NONE}
                shouldShow={panelOpen}
                onRequestClose={() => setPanelOpen(false)}
                targetElementRef={indicatorRef}
                renderPopout={() => <SafeFollowPanel onClose={closePanel} />}
            >
                {() => (
                    <Tooltip
                        text={
                            <div {...glassProps(transparency, cl("tooltip-card"))}>
                                <div className={cl("tooltip-title")}>{paused ? strings.paused : strings.following} {title}</div>
                                <div className={cl("tooltip-detail")}>{location ? `${strings.in} ${location}` : strings.nobodyInVoice}</div>
                                <div className={cl("tooltip-detail")}>{strings.openPanel}</div>
                            </div>
                        }
                        position="right"
                        shouldShow={!panelOpen}
                        tooltipClassName={cl("tooltip")}
                        tooltipContentClassName={cl("tooltip-content")}
                    >
                        {tooltipProps => (
                            <div
                                {...tooltipProps}
                                ref={indicatorRef}
                                className={cl("indicator", { paused, open: panelOpen })}
                                role="button"
                                tabIndex={0}
                                aria-label={title}
                                aria-haspopup="dialog"
                                aria-expanded={panelOpen}
                                onClick={() => {
                                    tooltipProps.onClick?.();
                                    setPanelOpen(false);
                                    joinNow();
                                }}
                                onContextMenu={e => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    tooltipProps.onContextMenu?.();
                                    setPanelOpen(open => !open);
                                }}
                                onKeyDown={e => {
                                    if (e.key !== "Enter" && e.key !== " ") return;
                                    e.preventDefault();
                                    joinNow();
                                }}
                            >
                                {primary
                                    ? <img className={cl("avatar")} src={primary.getAvatarURL(undefined, 96)} alt="" />
                                    : <div className={cl("avatar")}><FollowIcon following /></div>}

                                <div className={cl("badge", { "badge-active": badgeState === "active" })}>
                                    {badgeState === "paused"
                                        ? <PauseBarsIcon width={10} height={10} />
                                        : followedIds.length > 1
                                            ? <span className={cl("badge-count")}>{followedIds.length}</span>
                                            : <FollowIcon following={badgeState === "active"} width={14} height={14} />}
                                </div>
                            </div>
                        )}
                    </Tooltip>
                )}
            </Popout>
        </div>
    );
}
