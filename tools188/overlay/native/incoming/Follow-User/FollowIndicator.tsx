/*
 * Follow Users, a Vencord plugin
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

import { getFollowedIds, joinFirstAvailable } from "./follow";
import { cl, FollowPanel, glassProps } from "./FollowPanel";
import { FollowIcon, PauseBarsIcon } from "./icons";
import { settings } from "./settings";

const SafeFollowPanel = ErrorBoundary.wrap(FollowPanel, { noop: false });

export function FollowIndicator() {
    const { paused, transparency } = settings.use(["paused", "transparency"]);
    const followedIds = useStateFromStores([settings.store], () => getFollowedIds());
    const [panelOpen, setPanelOpen] = useState(false);
    const indicatorRef = useRef<HTMLDivElement>(null);

    if (!followedIds.length) return null;

    const closePanel = (restoreFocus?: boolean) => {
        setPanelOpen(false);

        if (restoreFocus) {
            indicatorRef.current?.focus();
        }
    };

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
                                <div className={cl("tooltip-title")}>
                                    {paused ? "Paused following" : "Following"} {followedIds.length}
                                </div>
                                <div className={cl("tooltip-detail")}>
                                    Click to join the first available user
                                </div>
                                <div className={cl("tooltip-detail")}>
                                    Right-click for options
                                </div>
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
                                aria-label={`Following ${followedIds.length} users`}
                                aria-haspopup="dialog"
                                aria-expanded={panelOpen}
                                onClick={() => {
                                    tooltipProps.onClick?.();
                                    setPanelOpen(false);
                                    joinFirstAvailable();
                                }}
                                onContextMenu={e => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    tooltipProps.onContextMenu?.();
                                    setPanelOpen(value => !value);
                                }}
                                onKeyDown={e => {
                                    if (e.key !== "Enter" && e.key !== " ") return;

                                    e.preventDefault();
                                    joinFirstAvailable();
                                }}
                            >
                                <div className={cl("avatar")}>
                                    <FollowIcon following={!paused} />
                                </div>

                                <div
                                    className={cl("badge", {
                                        "badge-active": !paused
                                    })}
                                >
                                    {paused
                                        ? <PauseBarsIcon width={10} height={10} />
                                        : <span className={cl("badge-count")}>{followedIds.length}</span>}
                                </div>
                            </div>
                        )}
                    </Tooltip>
                )}
            </Popout>
        </div>
    );
}
