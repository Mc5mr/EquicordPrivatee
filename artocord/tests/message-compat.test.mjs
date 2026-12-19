/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {guardHistory,useNativeHistory} from '../native/message-compat.mjs';
import {desktopDefaults} from '../native/desktop-preferences.mjs';
test('default channel loading leaves normal message response, permission checks and other plugins intact',()=>{
 const make=(...items)=>({patches:items.map(find=>({find}))});
 const plugins={BetterBackreading:make('"MessageManager.initialFetch"','"scrollManager.loadMore"','MessageActionCreators','scrollUI'),MessageLoggerEnhanced:make('_tryFetchMessagesCached','images'),ShowHiddenChannels:make('"MessageManager"')};
 const original=JSON.stringify(plugins);
 useNativeHistory(plugins,false);assert.equal(JSON.stringify(plugins),original);
 assert.equal(desktopDefaults.nativeHistory,true);
 useNativeHistory(plugins,true);
 assert.deepEqual(plugins.BetterBackreading,make('scrollUI'));
 assert.deepEqual(plugins.MessageLoggerEnhanced,make('images'));
 assert.deepEqual(plugins.ShowHiddenChannels,make('"MessageManager"'));
});
test('optional logger storage cannot hold a successful page hostage',async()=>{
 for(const processMessageFetch of [()=>{throw Error('closed')},async()=>{throw Error('busy')},()=>new Promise(()=>{})]){
    const logger={processMessageFetch};guardHistory(logger,8);
    await logger.processMessageFetch({});
 }
 let calls=0;
 const logger={processMessageFetch(obj){calls++;obj.ready=true;}},obj={};
 guardHistory(logger);await logger.processMessageFetch(obj);
 assert.equal(obj.ready,true);assert.equal(calls,1);
});
