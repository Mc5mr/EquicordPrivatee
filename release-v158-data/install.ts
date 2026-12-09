import cards from "./VoiceCards/index";
import detector from "./Detector/index";
import serverVoice from "./ServerVoice/index";
declare const e1n: any;
declare const m0: Promise<void>;
const plugins = e1n.Plugins.plugins;
const Common = e1n.Webpack.Common;
let ready = false;
let Shield: any;
m0.then(() => {
    const required = ["React", "ReactDOM", "UserStore", "VoiceStateStore", "FluxDispatcher", "ChannelStore", "PermissionStore", "PermissionsBits", "MediaEngineStore", "RelationshipStore", "RTCConnectionStore", "RestAPI"];
    const missing = required.filter(name => !Common[name]);
    if (missing.length) { console.error("[Mc5mr 158] New voice features unavailable; missing modules:", missing.join(", ")); return; }
    const React = Common.React;
    Shield = class extends React.Component {
        state = { failed: false };
        static getDerivedStateFromError() { return { failed: true }; }
        componentDidCatch(error: unknown) { console.error("[Mc5mr 158] Contained voice feature error", error); }
        render() { return this.state.failed ? null : this.props.children; }
    };
    ready = true;
});
const safe = (Component: any) => (props: any) => ready ? Common.React.createElement(Shield, null, Common.React.createElement(Component, props)) : null;
for (const plugin of [cards, detector, serverVoice] as any[]) {
    const start = plugin.start, stop = plugin.stop;
    plugin.start = function () { if (ready) return start?.call(plugin); };
    plugin.stop = function () { if (ready) return stop?.call(plugin); };
    if (plugin.headerBarButton) plugin.headerBarButton.render = safe(plugin.headerBarButton.render);
    if (plugin.settingsAboutComponent) plugin.settingsAboutComponent = safe(plugin.settingsAboutComponent);
    if (plugin.renderMemberListDecorator) plugin.renderMemberListDecorator = safe(plugin.renderMemberListDecorator);
    for (const option of Object.values(plugin.settings?.def ?? {}) as any[]) if (option.component) option.component = safe(option.component);
}
const flag = detector.renderFlag;
detector.renderFlag = user => {
    if (!ready) return null;
    const Flag = () => flag.call(detector, user);
    return Common.React.createElement(Shield, null, Common.React.createElement(Flag));
};
delete plugins.Mc5mrVoiceHub;
plugins.Mc5mrVoiceCards = cards;
plugins.Mc5mrServerVoiceLab = serverVoice;
plugins.Mc5mrFakeVoiceDetector = detector;
