/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {createRequire}from 'node:module';
// Official host archives are data during extraction and reinjection. Electron's
// virtual ASAR filesystem must not interpret them as already installed packages.
const require=createRequire(path.resolve('artocord-native-fs.cjs'));
export default process.versions.electron?require('original-fs'):fs;
