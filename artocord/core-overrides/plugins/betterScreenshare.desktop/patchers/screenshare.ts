/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createMediaPreferences}from "@utils/artocordMedia/media-preferences.mjs";
import {screenshareStore,screenshareAudioStore}from "../stores";
export let screenshareRuntime:ReturnType<typeof createMediaPreferences>|undefined;
export class ScreensharePatcher {
 public connection?:{connectionState?:string;};
 forceUpdateTransportationOptions=()=>screenshareRuntime?.reapply();
 forceUpdateDesktopSourceOptions=()=>screenshareRuntime?.reapply();
 patch():this{this.unpatch();screenshareRuntime=createMediaPreferences(globalThis,{screenshare:()=>screenshareStore.get().currentProfile,screenAudio:()=>screenshareAudioStore.get().currentProfile});return this;}
 unpatch():this{screenshareRuntime?.stop();screenshareRuntime=undefined;return this;}
}
