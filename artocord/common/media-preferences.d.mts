export type AudioProfile={channelsEnabled?:boolean;channels?:number;rateEnabled?:boolean;rate?:number;voiceBitrateEnabled?:boolean;voiceBitrate?:number;};
export type ScreenProfile={resolutionEnabled?:boolean;width?:number;height?:number;framerateEnabled?:boolean;framerate?:number;videoBitrateEnabled?:boolean;videoBitrate?:number;videoCodecEnabled?:boolean;videoCodec?:string;};
export function audioPreferences<T>(constraints:T,profile?:AudioProfile):T;
export function screenPreferences<T>(constraints:T,profile?:ScreenProfile,legacy?:boolean):T;
export function createMediaPreferences(scope:typeof globalThis,options:{microphone?:()=>AudioProfile;screenshare?:()=>ScreenProfile;screenAudio?:()=>AudioProfile;}):{reapply():void;stop():void;};
