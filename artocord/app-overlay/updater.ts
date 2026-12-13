/* SPDX-License-Identifier: GPL-3.0-or-later */
import { IpcEvents } from "shared/IpcEvents";
import { handle } from "./utils/ipcWrappers";
import { showArtocordUpdater } from "./artocord/runtime.mjs";
handle(IpcEvents.UPDATER_IS_OUTDATED, () => false);
handle(IpcEvents.UPDATER_OPEN, () => showArtocordUpdater());
