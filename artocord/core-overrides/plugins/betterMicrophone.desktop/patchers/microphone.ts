/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createMediaPreferences}from "@utils/artocordMedia/media-preferences.mjs";
import {microphoneStore}from "../stores";
export class MicrophonePatcher {
 private runtime?:ReturnType<typeof createMediaPreferences>;
 forceUpdateTransportationOptions=()=>this.runtime?.reapply();
 patch():this{this.unpatch();this.runtime=createMediaPreferences(globalThis,{microphone:()=>microphoneStore.get().currentProfile});return this;}
 unpatch():this{this.runtime?.stop();this.runtime=undefined;return this;}
}
