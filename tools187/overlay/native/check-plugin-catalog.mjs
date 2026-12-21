/* SPDX-License-Identifier: GPL-3.0-or-later */
import assert from 'node:assert/strict';
import {isRetiredPlugin} from './retired-plugins.mjs';

export function checkPluginCatalog(names) {
    assert.ok(Array.isArray(names));
    assert.deepEqual(names.filter(isRetiredPlugin),[],'Retired plugin present');
    assert.equal(new Set(names).size,names.length,'Duplicate plugin');
    assert.equal(names.length,766,'Unexpected number of plugins for the pinned core');
    return names.length;
}
