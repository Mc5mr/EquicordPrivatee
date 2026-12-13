/* SPDX-License-Identifier: GPL-3.0-or-later */
import { openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
const normalize = value => value.replaceAll('/', '\\').replace(/^\.\\/, '').toLowerCase();
function reader(file) {
    const fd = openSync(file, 'r'), length = fstatSync(fd).size;
    const read = (at, size) => {
        if (!Number.isSafeInteger(at) || at < 0 || !Number.isSafeInteger(size) || size < 0 || size > 16 * 1024 * 1024 || at + size > length)
            throw Error('Invalid package metadata bounds');
        const buffer = Buffer.alloc(size);
        if (readSync(fd, buffer, 0, size, at) !== size) throw Error('Truncated package metadata');
        return buffer;
    };
    return { read, close: () => closeSync(fd) };
}
export function archiveHeaderHash(file) {
    const source = reader(file);
    try {
        const header = source.read(0, 16);
        if (header.readUInt32LE(0) !== 4) throw Error('Invalid ASAR header');
        return createHash('sha256').update(source.read(16, header.readUInt32LE(12))).digest('hex');
    } finally { source.close(); }
}
export function readWindowsArchiveIntegrity(file) {
    const source = reader(file), { read } = source;
    try {
        const dos = read(0, 64);
        if (dos.toString('ascii', 0, 2) !== 'MZ') throw Error('Not a Windows executable');
        const pe = dos.readUInt32LE(60), fileHeader = read(pe, 24);
        if (fileHeader.readUInt32LE(0) !== 0x4550) throw Error('Invalid PE signature');
        const numberOfSections = fileHeader.readUInt16LE(6), optionalSize = fileHeader.readUInt16LE(20);
        if (numberOfSections > 100) throw Error('Invalid PE sections');
        const optional = read(pe + 24, optionalSize), magic = optional.readUInt16LE(0);
        const directory = magic === 0x20b ? 112 : magic === 0x10b ? 96 : -1;
        if (directory < 0) throw Error('Unsupported PE optional header');
        const resourceRva = optional.readUInt32LE(directory + 16), sections = read(pe + 24 + optionalSize, numberOfSections * 40);
        function offset(rva) {
            for (let i = 0; i < numberOfSections; i++) {
                const at = i * 40, virtualSize = sections.readUInt32LE(at + 8), start = sections.readUInt32LE(at + 12);
                if (rva >= start && rva < start + Math.max(virtualSize, sections.readUInt32LE(at + 16)))
                    return sections.readUInt32LE(at + 20) + rva - start;
            }
            throw Error('Invalid PE resource RVA');
        }
        const base = offset(resourceRva);
        function entries(relative) {
            const head = read(base + relative, 16), count = head.readUInt16LE(12) + head.readUInt16LE(14);
            if (count > 4096) throw Error('Invalid PE resource directory');
            const table = read(base + relative + 16, count * 8), values = [];
            for (let i = 0; i < count; i++) {
                const name = table.readUInt32LE(i * 8), target = table.readUInt32LE(i * 8 + 4);
                let id = name;
                if (name >>> 31) {
                    const at = base + (name & 0x7fffffff), size = read(at, 2).readUInt16LE(0);
                    if (size > 256) throw Error('Invalid resource name');
                    id = read(at + 2, size * 2).toString('utf16le');
                }
                values.push({ id, directory: !!(target >>> 31), offset: target & 0x7fffffff });
            }
            return values;
        }
        const type = entries(0).find(x => String(x.id).toLowerCase() === 'integrity' && x.directory);
        const name = type && entries(type.offset).find(x => String(x.id).toLowerCase() === 'electronasar' && x.directory);
        const data = name && entries(name.offset).find(x => !x.directory);
        if (!data) throw Error('Executable does not contain ElectronAsar integrity metadata');
        const entry = read(base + data.offset, 16), size = entry.readUInt32LE(4);
        if (size > 1024 * 1024) throw Error('Integrity metadata too large');
        const value = JSON.parse(read(offset(entry.readUInt32LE(0)), size).toString('utf8').replace(/^\uFEFF/, '').replace(/\0+$/, ''));
        if (!Array.isArray(value) || !value.every(x => typeof x.file === 'string' && x.alg?.toLowerCase() === 'sha256' && /^[a-f0-9]{64}$/.test(x.value)))
            throw Error('Invalid ElectronAsar integrity metadata');
        return value;
    } finally { source.close(); }
}
export function verifyWindowsArchiveIntegrity(executable, archives) {
    const entries = readWindowsArchiveIntegrity(executable);
    for (const archive of archives) {
        const record = entries.find(entry => normalize(entry.file) === normalize(archive.path));
        if (!record) throw Error('ASAR missing from executable integrity table: ' + archive.path);
        if (record.value !== archiveHeaderHash(archive.file)) throw Error('ASAR header hash mismatch: ' + archive.path);
    }
    return entries;
}
