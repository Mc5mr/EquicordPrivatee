/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
import definePlugin from "@utils/types";
import { ChannelStore, FluxDispatcher, PermissionStore, PermissionsBits, React, RelationshipStore, SpeakingStore, UserStore, VoiceStateStore } from "@webpack/common";
import { Tracker } from "./tracker";
import {MicSpeakers} from "./speakers";
const micSpeakers=new MicSpeakers();
let attachedSpeakers: typeof SpeakingStore | undefined;
function speakingChanged(){FluxDispatcher.wait(()=>{if(!enabled||!attachedSpeakers||owner!==UserStore.getCurrentUser()?.id)return;for(const id of micSpeakers.sample(tracker.channel,attachedSpeakers))if(tracker.packet(id,1,"default",Date.now(),tracker.channel))emit(id);});}
function attachSpeakers(){if(!attachedSpeakers&&typeof SpeakingStore?.addChangeListener==='function'&&typeof SpeakingStore?.getSpeakers==='function'&&typeof SpeakingStore?.isSpeaking==='function'&&typeof SpeakingStore?.isSoundSharing==='function'){attachedSpeakers=SpeakingStore;micSpeakers.sample(tracker.channel,attachedSpeakers);attachedSpeakers.addChangeListener(speakingChanged);}}

const tracker = new Tracker();
const listeners = new Map<string, Set<() => void>>();
let enabled = false, owner = "";
const emit = (id: string) => { for (const cb of listeners.get(id) ?? []) cb(); };
function sync() {
    if (!enabled) return;
    const account = UserStore.getCurrentUser()?.id ?? "";
    if (account !== owner) { micSpeakers.reset(); for (const id of tracker.sync("", [], Date.now())) emit(id); owner = account; }
    const id = account && VoiceStateStore.getVoiceStateForUser(account)?.channelId;
    const channel = id && ChannelStore.getChannel(id);
    const visible = !!channel && PermissionStore.can(PermissionsBits.VIEW_CHANNEL, channel);
    const peers = id && visible ? Object.values(VoiceStateStore.getVoiceStatesForChannel(id))
        .filter(s => s.userId !== account && !RelationshipStore.isBlocked(s.userId))
        .map(s => ({ id: s.userId, muted: !!s.selfMute, deafened: !!s.selfDeaf, serverMuted: !!s.mute, serverDeafened: !!s.deaf })) : [];
    for (const user of tracker.sync(id && visible ? id : "", peers, Date.now())) emit(user);
    attachSpeakers();
    if(attachedSpeakers)micSpeakers.sample(tracker.channel,attachedSpeakers);
}
const deferredSync = () => FluxDispatcher.wait(sync);
const disconnected = () => { micSpeakers.reset(); for (const id of tracker.sync("", [], Date.now())) emit(id); owner = ""; };
function speaking(event: any) {
    if (!enabled || owner !== UserStore.getCurrentUser()?.id) return;
    if (tracker.packet(event?.userId, event?.speakingFlags, event?.context, Date.now(), event?.channelId)) emit(event.userId);
}
function Flag({ userId }: { userId: string }) {
    const subscribe = React.useCallback((cb: () => void) => {
        let set = listeners.get(userId); if (!set) listeners.set(userId, set = new Set());
        set.add(cb); return () => { set!.delete(cb); if (!set!.size) listeners.delete(userId); };
    }, [userId]);
    const snapshot = React.useCallback(() => enabled ? tracker.get(userId)?.kind ?? "" : "", [userId]);
    const kind = React.useSyncExternalStore(subscribe, snapshot, snapshot);
    if (!kind) return null;
    const title = kind === "deaf" ? "رُصدت إشارة كلام مع دفن ذاتي؛ تعارض محتمل وليس إثباتًا على الاستماع." : "رُصدت إشارة كلام مع ميوت ذاتي؛ تعارض محتمل وليس إثباتًا.";
    return <span className="mc5mr-voice-flag" title={title} aria-label={title} role="img" style={{ display: "inline-flex", color: "#f04747", marginInlineStart: 5, verticalAlign: "middle", flexShrink: 0 }}>
        <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 2h2v2l13 5-13 5v8H5V2Z" /></svg>
    </span>;
}
const stores = () => [UserStore, PermissionStore, RelationshipStore];
export default definePlugin({
    name: "Mc5mrFakeVoiceDetector", description: "Flag a fresh self-mute/deafen speaking conflict; ignore all server moderation and never infer silent listening.",
    authors: [{ name: "Mc5mr", id: 523157034141745153n }], enabledByDefault: true,
    dependencies: ["MemberListDecoratorsAPI"],
    patches: [{ find: ".VOICE_PANEL}}", replacement: {
        match: /\}\),children:\[(?=.{0,50}#{intl::PRIORITY_SPEAKER})/,
        replace: "$&$self.renderFlag(arguments[0]?.user),"
    } }],
    renderFlag(user: any) { return user?.id ? <Flag userId={user.id} /> : null; },
    renderMemberListDecorator({ user }: any) { return user?.id ? <Flag userId={user.id} /> : null; },
    settingsAboutComponent: () => <p dir="rtl">تظهر الراية الحمراء بجانب الشخص فقط عند وصول إشارة كلام تتعارض مع حالة الميوت أو الدفن الذاتي في مكالمتك الحالية. لا تظهر الراية بسبب دفن أو ميوت السيرفر، ولا يمكن استنتاج الاستماع من إشارة الكلام. الراية ليست إثباتًا قطعيًا. تختفي عند تغيّر الحالة أو مغادرة الروم.</p>,
    start() {
        enabled = true; sync();
        for (const store of stores()) store.addChangeListener(deferredSync);
        FluxDispatcher.subscribe("VOICE_STATE_UPDATES", deferredSync);
        FluxDispatcher.subscribe("CONNECTION_CLOSED", disconnected);
        FluxDispatcher.subscribe("SPEAKING", speaking);
    },
    stop() {
        enabled = false;
        attachedSpeakers?.removeChangeListener(speakingChanged);attachedSpeakers=undefined;micSpeakers.reset();
        for (const store of stores()) store.removeChangeListener(deferredSync);
        FluxDispatcher.unsubscribe("VOICE_STATE_UPDATES", deferredSync);
        FluxDispatcher.unsubscribe("CONNECTION_CLOSED", disconnected);
        FluxDispatcher.unsubscribe("SPEAKING", speaking);
        for (const id of tracker.sync("", [], Date.now())) emit(id);
        owner = "";
    }
});
