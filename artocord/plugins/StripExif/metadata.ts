/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 * artocord changes: inspect all progressive JPEG scans and bound segment/chunk counts.
 */

export interface StripResult {
    /** Byte ranges of the original file to keep, in order */
    parts: Uint8Array[];
    /** Number of metadata segments/chunks that were removed */
    removed: number;
    /** Bytes saved by the removal */
    savedBytes: number;
}

const JPEG_MAGIC = [0xFF, 0xD8, 0xFF];
const PNG_MAGIC = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

function hasMagic(data: Uint8Array, magic: number[]) {
    return data.length > magic.length && magic.every((b, i) => data[i] === b);
}

export function isJpeg(data: Uint8Array) {
    return hasMagic(data, JPEG_MAGIC);
}

export function isPng(data: Uint8Array) {
    return hasMagic(data, PNG_MAGIC);
}

/**
 * Removes metadata segments from a JPEG without re-encoding.
 *
 * Dropped: APP1 (EXIF incl. GPS, XMP), APP12 (Ducky), APP13 (Photoshop/IPTC),
 * COM (comments), and any trailing bytes after the EOI marker (which can leak
 * pre-crop image data, à la "acropalypse").
 * Kept: APP0 (JFIF), APP2 (ICC color profile), APP14 (Adobe color transform)
 * and all structural segments, so the image renders pixel-identically.
 *
 * Returns null if the file does not parse as a JPEG (caller should keep the
 * original and warn).
 */
export function stripJpeg(data: Uint8Array): StripResult | null {
    if (!isJpeg(data)) return null;
    const DROP = new Set([0xE1, 0xEC, 0xED, 0xFE]);
    const parts: Uint8Array[] = [data.subarray(0, 2)];
    let removed = 0, savedBytes = 0, pos = 2, segments = 0, scanned = false;
    while (pos < data.length && ++segments <= 8192) {
        if (data[pos] !== 0xFF) return null;
        let markerAt = pos;
        while (markerAt + 1 < data.length && data[markerAt + 1] === 0xFF) markerAt++;
        if (markerAt + 1 >= data.length) return null;
        const marker = data[markerAt + 1];
        if (marker === 0xD9) {
            if (!scanned) return null;
            parts.push(data.subarray(pos, markerAt + 2));
            const trailing = data.length - markerAt - 2;
            if (trailing) { removed++; savedBytes += trailing; }
            return {parts, removed, savedBytes};
        }
        if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
            parts.push(data.subarray(pos, markerAt + 2)); pos = markerAt + 2; continue;
        }
        if (marker === 0xD8 || marker === 0 || markerAt + 4 > data.length) return null;
        const size = (data[markerAt + 2] << 8) | data[markerAt + 3];
        const segEnd = markerAt + 2 + size;
        if (size < 2 || segEnd > data.length) return null;
        if (marker === 0xDA) {
            scanned = true;
            let scanEnd = -1;
            for (let i = segEnd; i + 1 < data.length; i++) {
                if (data[i] !== 0xFF) continue;
                const begin = i;
                while (i + 1 < data.length && data[i + 1] === 0xFF) i++;
                const next = data[i + 1];
                if (next === 0 || (next >= 0xD0 && next <= 0xD7)) { i++; continue; }
                scanEnd = begin; break;
            }
            if (scanEnd < 0) return null;
            parts.push(data.subarray(pos, scanEnd)); pos = scanEnd; continue;
        }
        if (DROP.has(marker)) { removed++; savedBytes += segEnd - pos; }
        else parts.push(data.subarray(pos, segEnd));
        pos = segEnd;
    }
    return null;
}

/**
 * Removes metadata chunks from a PNG without re-encoding.
 *
 * Dropped: eXIf, tEXt, zTXt, iTXt (XMP lives here), tIME, and any trailing
 * bytes after IEND (the "acropalypse" leak).
 * Kept: all structural and color chunks (IHDR, PLTE, IDAT, gAMA, iCCP, sRGB,
 * tRNS, acTL/fcTL/fdAT for APNG, ...), so the image renders identically.
 * Chunk CRCs stay valid because chunks are only removed, never rewritten.
 *
 * Returns null if the file does not parse as a PNG.
 */
export function stripPng(data: Uint8Array): StripResult | null {
    if (!isPng(data)) return null;

    const DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

    const parts: Uint8Array[] = [data.subarray(0, 8)];
    let removed = 0;
    let savedBytes = 0;
    let pos = 8;
    let chunks = 0;

    while (pos + 12 <= data.length && ++chunks <= 8192) {
        const len = (data[pos] << 24 | data[pos + 1] << 16 | data[pos + 2] << 8 | data[pos + 3]) >>> 0;
        const type = String.fromCharCode(data[pos + 4], data[pos + 5], data[pos + 6], data[pos + 7]);
        const chunkEnd = pos + 12 + len;
        if (chunkEnd > data.length || !/^[A-Za-z]{4}$/.test(type)) return null;

        if (DROP.has(type)) {
            removed++;
            savedBytes += 12 + len;
        } else {
            parts.push(data.subarray(pos, chunkEnd));
        }

        if (type === "IEND") {
            savedBytes += data.length - chunkEnd;
            if (chunkEnd < data.length) removed++;
            return { parts, removed, savedBytes };
        }
        pos = chunkEnd;
    }

    return null; // no IEND: truncated or not a PNG
}
