// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import {localPlatform} from '../native/local-platform.mjs';
test('local badge ignores late startup reads and clears unknown platforms',async()=>{
 const main=localPlatform(),other=localPlatform(),events=[];
 const off=main.subscribe(()=>events.push(main.snapshot()));
 const pending=main.load(async()=>({values:{localPlatform:'Web'}}));
 main.set('Android');
 await pending;
 assert.equal(main.snapshot(),'Android');
 assert.equal(other.snapshot(),'Off');
 main.set('unknown');
 off();
 await main.load(async()=>({values:{localPlatform:'Desktop'}}));
 assert.equal(main.snapshot(),'Desktop');
 assert.deepEqual(events,['Android','Off']);
});
