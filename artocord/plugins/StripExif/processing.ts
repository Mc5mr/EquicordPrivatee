/* SPDX-License-Identifier: GPL-3.0-or-later */
import {isJpeg,isPng,stripJpeg,stripPng} from "./metadata";
export const MAX_FILE_BYTES=25*1024*1024;
export function cleanImage(data:Uint8Array){if(data.byteLength>MAX_FILE_BYTES)return null;return isJpeg(data)?stripJpeg(data):isPng(data)?stripPng(data):null;}
