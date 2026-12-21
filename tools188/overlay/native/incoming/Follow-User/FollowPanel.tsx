/*
 * Follow Users, a Vencord plugin
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { plugins } from "@api/PluginManager";
import { CogWheel } from "@components/Icons";
import { openPluginModal } from "@components/settings";
import { debounce } from "@shared/debounce";
import { classNameFactory } from "@utils/css";
import { openUserProfile } from "@utils/discord";
import { classes } from "@utils/misc";
import {
    ChannelStore,
    GuildStore,
    showToast,
    useEffect,
    useRef,
    useState,
    useStateFromStores,
    UserStore,
    UserUtils,
    VoiceStateStore
} from "@webpack/common";
import type { ComponentType, CSSProperties, KeyboardEvent } from "react";

import {
    getFollowedIds,
    getVoiceLocation,
    isTogether,
    joinFirstAvailable,
    joinUser,
    nameOf,
    setPaused,
    unfollow,
    unfollowAll
} from "./follow";
import {
    FollowIcon,
    JoinIcon,
    PauseIcon,
    ResumeIcon,
    TransparencyIcon,
    UnfollowIcon
} from "./icons";
import { AUTHOR, DEFAULT_TRANSPARENCY, settings } from "./settings";

export const cl = classNameFactory("vc-follow-user-");

const AUTHOR_ID = AUTHOR.id.toString();
const TRANSPARENCY_ID = "vc-follow-user-transparency";

const saveTransparency = debounce((value: number) => {
    settings.store.transparency = value;
}, 200);

export function glassProps(transparency: number, className: string) {
    return {
        className: classes(cl("glass", { solid: transparency === 0 }), className),
        style: {
            "--vc-follow-user-opacity": 100 - 0.8 * transparency
        } as CSSProperties
    };
}

export function useUser(userId: string) {
    const cached = useStateFromStores([UserStore], () => UserStore.getUser(userId));
    const [fetched, setFetched] = useState<any>(null);

    useEffect(() => {
        if (cached || !userId) return;

        let mounted = true;

        UserUtils.getUser(userId).then(
            user => mounted && setFetched(user),
            () => { }
        );

        return () => {
            mounted = false;
        };
    }, [cached, userId]);

    return cached ?? (fetched?.id === userId ? fetched : null);
}

function PanelAction({
    icon: Icon,
    label,
    danger,
    onClick
}: {
    icon: ComponentType<{ width?: number; height?: number; }>;
    label: string;
    danger?: boolean;
    onClick(): void;
}) {
    return (
        <button
            type="button"
            className={cl("action", { "action-danger": danger })}
            data-vc-follow-user-nav
            onClick={onClick}
        >
            <Icon width={20} height={20} />
            <span className={cl("action-label")}>{label}</span>
        </button>
    );
}

function FollowedUserRow({ userId }: { userId: string; }) {
    const user = useUser(userId);
    const location = useStateFromStores(
        [VoiceStateStore, ChannelStore, GuildStore],
        () => getVoiceLocation(userId)
    );
    const together = useStateFromStores(
        [VoiceStateStore],
        () => isTogether(userId)
    );

    return (
        <div className={cl("followed-row")}>
            {user
                ? <img className={cl("panel-avatar")} src={user.getAvatarURL(undefined, 64)} alt="" />
                : <div className={cl("panel-avatar")}><FollowIcon following /></div>}

            <div className={cl("panel-identity")}>
                <div className={cl("panel-name")}>{nameOf(user)}</div>
                <div className={cl("panel-status")}>
                    {location
                        ? together
                            ? `With you in ${location}`
                            : `In ${location}`
                        : "Not in a visible voice channel"}
                </div>
            </div>

            <button
                type="button"
                className={cl("icon-button")}
                title="Join"
                aria-label={`Join ${nameOf(user)}`}
                onClick={() => joinUser(userId)}
            >
                <JoinIcon width={18} height={18} />
            </button>

            <button
                type="button"
                className={cl("icon-button", "action-danger")}
                title="Unfollow"
                aria-label={`Unfollow ${nameOf(user)}`}
                onClick={() => unfollow(userId)}
            >
                <UnfollowIcon width={18} height={18} />
            </button>
        </div>
    );
}

export function FollowPanel({ onClose }: { onClose(restoreFocus?: boolean): void; }) {
    const { paused, transparency } = settings.use(["paused", "transparency"]);
    const followedIds = useStateFromStores([settings.store], () => getFollowedIds());
    const author = useUser(AUTHOR_ID);

    const [transparencyValue, setTransparencyValue] = useState(
        () => Math.round(settings.store.transparency)
    );
    const [showTransparency, setShowTransparency] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        panelRef.current?.focus({ preventScroll: true });
    }, []);

    const changeTransparency = (value: number) => {
        setTransparencyValue(value);
        saveTransparency(value);
    };

    const run = (action: () => unknown) => () => {
        onClose();
        action();
    };

    return (
        <div
            ref={panelRef}
            {...glassProps(transparencyValue, cl("panel"))}
            role="dialog"
            aria-label="Follow Users"
            tabIndex={-1}
            onKeyDown={e => {
                if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onClose(true);
                }
            }}
        >
            <header className={cl("panel-header")}>
                <div className={cl("panel-identity")}>
                    <div className={cl("panel-name")}>Following</div>
                    <div className={cl("panel-status")}>
                        {followedIds.length
                            ? `${followedIds.length} user${followedIds.length === 1 ? "" : "s"}`
                            : "No followed users"}
                    </div>
                </div>

                <button
                    type="button"
                    className={cl("icon-button")}
                    title="Transparency"
                    aria-label="Transparency"
                    aria-expanded={showTransparency}
                    aria-controls={showTransparency ? TRANSPARENCY_ID : undefined}
                    onClick={() => setShowTransparency(value => !value)}
                >
                    <TransparencyIcon width={18} height={18} />
                </button>
            </header>

            {showTransparency && (
                <div id={TRANSPARENCY_ID} className={cl("transparency")}>
                    <div className={cl("transparency-head")}>
                        <span className={cl("transparency-label")}>Transparency</span>
                        <button
                            type="button"
                            className={cl("reset", {
                                "reset-hidden": transparencyValue === DEFAULT_TRANSPARENCY
                            })}
                            onClick={() => changeTransparency(DEFAULT_TRANSPARENCY)}
                        >
                            Reset
                        </button>
                    </div>

                    <div className={cl("transparency-row")}>
                        <input
                            type="range"
                            className={cl("range")}
                            min={0}
                            max={100}
                            step={1}
                            value={transparencyValue}
                            aria-label="Transparency"
                            aria-valuetext={`${transparencyValue}%`}
                            style={{
                                "--vc-follow-user-fill": `${transparencyValue}%`
                            } as CSSProperties}
                            onChange={e => changeTransparency(Number(e.currentTarget.value))}
                        />
                        <span className={cl("transparency-value")}>
                            {transparencyValue}%
                        </span>
                    </div>
                </div>
            )}

            <div className={cl("actions")}>
                {followedIds.length > 0 && (
                    <PanelAction
                        icon={JoinIcon}
                        label="Join First Available"
                        onClick={run(joinFirstAvailable)}
                    />
                )}

                <PanelAction
                    icon={paused ? ResumeIcon : PauseIcon}
                    label={paused ? "Resume Following" : "Pause Following"}
                    onClick={run(() => setPaused(!paused))}
                />

                {followedIds.length > 0 && (
                    <PanelAction
                        icon={UnfollowIcon}
                        label="Unfollow All"
                        danger
                        onClick={run(unfollowAll)}
                    />
                )}
            </div>

            {followedIds.length > 0 && (
                <>
                    <div className={cl("separator")} role="separator" />

                    <div className={cl("followed-list")}>
                        {followedIds.map(userId => (
                            <FollowedUserRow key={userId} userId={userId} />
                        ))}
                    </div>
                </>
            )}

            <div className={cl("separator")} role="separator" />

            <footer className={cl("footer")}>
                <button
                    type="button"
                    className={cl("footer-button")}
                    onClick={run(() => openPluginModal(plugins["Follow Users"]))}
                >
                    <CogWheel width={16} height={16} />
                    Settings
                </button>

                <button
                    type="button"
                    className={cl("footer-button", "credit")}
                    title="Open profile"
                    onClick={run(() => openUserProfile(AUTHOR_ID))}
                >
                    {author
                        ? <img className={cl("credit-avatar")} src={author.getAvatarURL(undefined, 64)} alt="" />
                        : <span className={cl("credit-avatar")} />}

                    <span className={cl("credit-text")}>
                        Made by @{author?.username ?? "6mr_."}
                    </span>
                </button>
            </footer>
        </div>
    );
}
