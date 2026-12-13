# Third-party source and licenses
artocord is based on Equicord/Vencord and Equibop/Vesktop under GPL-3.0-or-later. Their copyright notices and license files remain in the shipped source. The complete corresponding source is available in this repository and the pinned upstreams in upstreams.json. Users retain their GPL rights, including modifying and redistributing the covered software; the hosted license service does not change those rights.

StripExif metadata parsing: mint, Vendicated and contributors, GPL-3.0-or-later, https://github.com/pickpocketingapickpocketer/vc-stripexif at 056b2def5b3c2304f965a40a2cf1521957262435. Original copyright retained. artocord replaces the upload interceptor to bound reads, serialize work and cancel on logout.

ResoStore screenshots describe functions. No proprietary ResoStore code or branding is copied. AtlasXCORD was inspected for candidate features; no AtlasXCORD source is included in this change.

Windows build-time venmic type declarations: Vencord/venmic v7.2.5, MPL-2.0, https://github.com/Vencord/venmic/blob/v7.2.5/lib/module.d.ts . Wrapped in an ambient module declaration to type-check the upstream Linux-only feature on Windows; no Linux native library is shipped. License retained in third_party/venmic/LICENSE.

BetterNotesBox restored unchanged from the existing project src/plugins/betterNotes/index.tsx: copyright 2022 Vendicated and contributors, GPL-3.0-or-later. Original author credits retained.

## Bundled licensing-service runtime
The Windows license-service ZIP includes the same Node.js 26 executable used to build and test the service. Its Node.js and bundled third-party license notices are included in runtime/LICENSE. The runtime is distributed unchanged from the official Node.js release; it is separate from the desktop application's Electron runtime.
