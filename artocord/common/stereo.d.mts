export type StereoOptions={enabled:boolean;raw:boolean;duplicateMono:boolean;};
export type StereoStatus={inputChannels:number;outputChannels:number;mode:string;error:string;activeGraphs:number;};
export function stereoSdp(sdp:string):string;
export function microphoneConstraints(constraints:MediaStreamConstraints,raw?:boolean):MediaStreamConstraints;
export function createStereoEngine(scope:typeof globalThis,options:()=>StereoOptions,changed?:(status:StereoStatus)=>void):{status():StereoStatus;stop():void;};
