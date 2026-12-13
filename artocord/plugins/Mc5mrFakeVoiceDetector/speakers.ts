/* Copyright (c) 2026 Mc5mr. SPDX-License-Identifier: GPL-3.0-or-later */
export interface SpeechSource {getSpeakers(context:"default"):string[];isSpeaking(id:string,context:"default"):boolean;isSoundSharing(id:string,context:"default"):boolean;}
/** Baseline each room and react only to newly observed microphone speakers. */
export class MicSpeakers {
    channel="";previous=new Set<string>();
    reset(){this.channel="";this.previous.clear();}
    sample(channel:string,source:SpeechSource){
        const raw=channel?source.getSpeakers("default"):[];
        const ids=new Set(Array.isArray(raw)?raw.slice(0,500).filter(id=>typeof id==="string"&&source.isSpeaking(id,"default")&&!source.isSoundSharing(id,"default")):[]);
        const fresh=channel===this.channel?[...ids].filter(id=>!this.previous.has(id)):[];
        this.channel=channel;this.previous=ids;return fresh;
    }
}
