import cards from "./VoiceCards/index";
import detector from "./Detector/index";
import serverVoice from "./ServerVoice/index";
declare const e1n: any;
const plugins = e1n.Plugins.plugins;
delete plugins.Mc5mrVoiceHub;
plugins.Mc5mrVoiceCards = cards;
plugins.Mc5mrServerVoiceLab = serverVoice;
plugins.Mc5mrFakeVoiceDetector = detector;
