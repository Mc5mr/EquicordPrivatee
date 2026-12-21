/*
 * Follow Users — a Vencord/Equicord plugin
 * Based on "Follow User" by cegged <https://github.com/cegged>
 * Multi-user following by 6mr_.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { plugins } from "@api/PluginManager";
import { CogWheel } from "@components/Icons";
import { openPluginModal } from "@components/settings";
import { debounce } from "@shared/debounce";
import { classNameFactory } from "@utils/css";
import { openUserProfile } from "@utils/discord";
import { classes } from "@utils/misc";
import type { User } from "@vencord/discord-types";
import {
    ChannelStore,
    GuildStore,
    SelectedChannelStore,
    useEffect,
    useRef,
    UserStore,
    UserUtils,
    useState,
    useStateFromStores,
    VoiceStateStore
} from "@webpack/common";
import type { ComponentType, CSSProperties, KeyboardEvent } from "react";

import {
    getFollowedIds,
    getJoinTarget,
    getPrimaryId,
    getVoiceLocation,
    isTogether,
    joinNow,
    nameById,
    nameOf,
    setPaused,
    setPrimary,
    unfollow,
    unfollowAll
} from "./follow";
import { t } from "./i18n";
import {
    DiagnosticsIcon,
    FollowIcon,
    JoinIcon,
    PauseIcon,
    ResumeIcon,
    StarIcon,
    TransparencyIcon,
    UnfollowIcon
} from "./icons";
import { clearLog, useLog } from "./log";
import { AUTHOR, DEFAULT_TRANSPARENCY, settings } from "./settings";

export const cl = classNameFactory("vc-follow-users-");

const AUTHOR_ID = AUTHOR.id.toString();
const TRANSPARENCY_ID = "vc-follow-users-transparency";

const saveTransparency = debounce((value: number) => {
    settings.store.transparency = value;
}, 200);

export function glassProps(transparency: number, className: string) {
    return {
        className: classes(cl("glass", { solid: transparency === 0 }), className),
        style: { "--vc-follow-users-opacity": 100 - 0.8 * transparency } as CSSProperties
    };
}

export function useUser(userId: string) {
    const cached = useStateFromStores([UserStore], () => (userId ? UserStore.getUser(userId) : null));
    const [fetched, setFetched] = useState<User | null>(null);

    useEffect(() => {
        if (cached || !userId) return;
        let mounted = true;
        UserUtils.getUser(userId).then(user => mounted && setFetched(user), () => { });
        return () => { mounted = false; };
    }, [cached, userId]);

    return cached ?? (fetched?.id === userId ? fetched : null);
}

function describeStatus(location: string | null, together: boolean) {
    const strings = t();
    if (!location) return strings.notInVoice;
    return together ? `${strings.withYou} ${location}` : `${strings.in} ${location}`;
}

function PanelAction({ icon: Icon, label, danger, onClick }: {
    icon: ComponentType<{ width?: number; height?: number; }>;
    label: string;
    danger?: boolean;
    onClick(): void;
}) {
    return (
        <button type="button" className={cl("action", { "action-danger": danger })} onClick={onClick}>
            <Icon width={20} height={20} />
            <span className={cl("action-label")}>{label}</span>
        </button>
    );
}

function FollowedRow({ userId, primary, onClose }: { userId: string; primary: boolean; onClose(restore?: boolean): void; }) {
    const strings = t();
    const user = useUser(userId);
    const location = useStateFromStores([VoiceStateStore, ChannelStore, GuildStore], () => getVoiceLocation(userId));
    const together = useStateFromStores([VoiceStateStore, SelectedChannelStore], () => isTogether(userId));
    const status = describeStatus(location, together);

    return (
        <div className={cl("row", { "row-primary": primary })}>
            {user
                ? <img className={cl("row-avatar")} src={user.getAvatarURL(undefined, 64)} alt="" />
                : <div className={cl("row-avatar")}><FollowIcon following width={18} height={18} /></div>}

            <div className={cl("row-identity")}>
                <div className={cl("row-name")}>
                    {nameOf(user)}
                    {primary && <span className={cl("row-tag")}>{strings.primaryTarget}</span>}
                </div>
                <div className={cl("row-status")} title={status}>{status}</div>
            </div>

            <button
                type="button"
                className={cl("row-button", { "row-button-on": primary })}
                title={strings.setPrimary}
                aria-label={strings.setPrimary}
                aria-pressed={primary}
                onClick={() => setPrimary(userId)}
            >
                <StarIcon width={16} height={16} filled={primary} />
            </button>

            <button
                type="button"
                className={cl("row-button")}
                title={strings.joinNow}
                aria-label={`${strings.joinNow} ${nameById(userId)}`}
                disabled={!location || together}
                onClick={() => {
                    onClose();
                    joinNow(userId);
                }}
            >
                <JoinIcon width={16} height={16} />
            </button>

            <button
                type="button"
                className={cl("row-button", "row-button-danger")}
                title={strings.unfollow}
                aria-label={`${strings.unfollow} ${nameById(userId)}`}
                onClick={() => unfollow(userId)}
            >
                <UnfollowIcon width={16} height={16} />
            </button>
        </div>
    );
}

function DiagnosticsView() {
    const strings = t();
    const { tasks, diagnostics } = useLog();

    return (
        <div className={cl("diagnostics")}>
            <div className={cl("diagnostics-head")}>
                <span className={cl("transparency-label")}>{strings.diagnostics}</span>
                <button type="button" className={cl("reset")} onClick={clearLog}>{strings.clear}</button>
            </div>

            {!tasks.length && !diagnostics.length && (
                <div className={cl("diagnostics-empty")}>{strings.nothingYet}</div>
            )}

            {tasks.slice(0, 4).map(task => (
                <div key={task.id} className={cl("task", `task-${task.state}`)}>
                    <span className={cl("task-kind")}>{task.kind}</span>
                    <span className={cl("task-state")}>{task.state}</span>
                    {task.reason && <span className={cl("task-reason")}>{task.reason}</span>}
                </div>
            ))}

            <div className={cl("diagnostics-list")}>
                {diagnostics.slice(0, 12).map(entry => (
                    <div key={entry.id} className={cl("diagnostic")}>
                        <time>{new Date(entry.at).toLocaleTimeString()}</time>
                        <span className={cl("diagnostic-stage")}>{entry.stage}</span>
                        <span className={cl("diagnostic-reason")}>{entry.reason}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function FollowPanel({ onClose }: { onClose(restoreFocus?: boolean): void; }) {
    const strings = t();
    const { followedIds: rawIds, paused, showDiagnostics, language } = settings.use([
        "followedIds", "primaryId", "paused", "showDiagnostics", "language"
    ]);
    void rawIds;

    const followedIds = getFollowedIds();
    const primaryId = getPrimaryId();
    const primary = useUser(primaryId);
    const author = useUser(AUTHOR_ID);
    const target = useStateFromStores([VoiceStateStore, ChannelStore], () => getJoinTarget());

    const [transparency, setTransparency] = useState(() => Math.round(settings.store.transparency));
    const [showTransparency, setShowTransparency] = useState(false);
    const [showLog, setShowLog] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        panelRef.current?.focus({ preventScroll: true });
    }, []);

    const changeTransparency = (value: number) => {
        setTransparency(value);
        saveTransparency(value);
    };

    const run = (action: () => unknown) => () => {
        onClose();
        action();
    };

    const together = target ? isTogether(target.userId) : false;
    const headline = followedIds.length === 1 ? nameOf(primary) : strings.followingCount(followedIds.length);
    const status = !followedIds.length
        ? strings.nobody
        : paused
            ? strings.paused
            : `${strings.currentTarget}: ${nameOf(primary)}`;

    return (
        <div
            ref={panelRef}
            {...glassProps(transparency, cl("panel"))}
            role="dialog"
            aria-label="Follow Users"
            tabIndex={-1}
            dir={language === "ar" ? "rtl" : "ltr"}
            onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
                if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onClose(true);
                }
            }}
        >
            <header className={cl("panel-header")}>
                {primary && followedIds.length === 1
                    ? <img className={cl("panel-avatar")} src={primary.getAvatarURL(undefined, 80)} alt="" />
                    : <div className={cl("panel-avatar")}><FollowIcon following /></div>}

                <div className={cl("panel-identity")}>
                    <div className={cl("panel-name")}>{headline}</div>
                    <div className={cl("panel-status")} title={status}>{status}</div>
                </div>

                {showDiagnostics && (
                    <button
                        type="button"
                        className={cl("icon-button")}
                        title={strings.diagnostics}
                        aria-label={strings.diagnostics}
                        aria-expanded={showLog}
                        onClick={() => setShowLog(v => !v)}
                    >
                        <DiagnosticsIcon width={18} height={18} />
                    </button>
                )}

                <button
                    type="button"
                    className={cl("icon-button")}
                    title={strings.transparency}
                    aria-label={strings.transparency}
                    aria-expanded={showTransparency}
                    aria-controls={showTransparency ? TRANSPARENCY_ID : undefined}
                    onClick={() => setShowTransparency(v => !v)}
                >
                    <TransparencyIcon width={18} height={18} />
                </button>
            </header>

            {showTransparency && (
                <div id={TRANSPARENCY_ID} className={cl("transparency")}>
                    <div className={cl("transparency-head")}>
                        <span className={cl("transparency-label")}>{strings.transparency}</span>
                        <button
                            type="button"
                            className={cl("reset", { "reset-hidden": transparency === DEFAULT_TRANSPARENCY })}
                            onClick={() => changeTransparency(DEFAULT_TRANSPARENCY)}
                        >
                            {strings.reset}
                        </button>
                    </div>
                    <div className={cl("transparency-row")}>
                        <input
                            type="range"
                            className={cl("range")}
                            min={0}
                            max={100}
                            step={1}
                            value={transparency}
                            aria-label={strings.transparency}
                            style={{ "--vc-follow-users-fill": `${transparency}%` } as CSSProperties}
                            onChange={e => changeTransparency(Number(e.currentTarget.value))}
                        />
                        <span className={cl("transparency-value")}>{transparency}%</span>
                    </div>
                </div>
            )}

            {showLog && showDiagnostics && <DiagnosticsView />}

            <div className={cl("list")} role="list">
                {followedIds.map(id => (
                    <FollowedRow key={id} userId={id} primary={id === primaryId} onClose={onClose} />
                ))}
            </div>

            <div className={cl("actions")} role="group">
                {target && !together && (
                    <PanelAction icon={JoinIcon} label={strings.joinPrimary} onClick={run(() => joinNow())} />
                )}
                <PanelAction
                    icon={paused ? ResumeIcon : PauseIcon}
                    label={paused ? strings.resume : strings.pause}
                    onClick={run(() => setPaused(!paused))}
                />
                <PanelAction icon={UnfollowIcon} label={strings.unfollowAll} danger onClick={run(unfollowAll)} />
            </div>

            <div className={cl("separator")} role="separator" />

            <footer className={cl("footer")}>
                <button
                    type="button"
                    className={cl("footer-button")}
                    onClick={run(() => openPluginModal(plugins["Follow Users"]))}
                >
                    <CogWheel width={16} height={16} />
                    {strings.settings}
                </button>

                <button
                    type="button"
                    className={cl("footer-button", "credit")}
                    title={strings.madeBy}
                    onClick={run(() => openUserProfile(AUTHOR_ID).catch(() => { }))}
                >
                    {author
                        ? <img className={cl("credit-avatar")} src={author.getAvatarURL(undefined, 64)} alt="" />
                        : <span className={cl("credit-avatar")} />}
                    <span className={cl("credit-text")}>{strings.madeBy} @{author?.username ?? "6mr_."}</span>
                </button>
            </footer>
        </div>
    );
}
