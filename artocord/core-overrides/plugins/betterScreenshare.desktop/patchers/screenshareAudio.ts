/* SPDX-License-Identifier: GPL-3.0-or-later */
import {screenshareRuntime}from "./screenshare";
export class ScreenshareAudioPatcher{
 forceUpdateTransportationOptions=()=>screenshareRuntime?.reapply();
 patch():this{return this;}
 unpatch():this{return this;}
}
