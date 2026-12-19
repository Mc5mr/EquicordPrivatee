/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {EventEmitter} from 'node:events';
import {prepareProfile,pinProfile,attachSessionLifecycle} from '../native/session-lifecycle.mjs';
test('profile guard follows a moved drive, never silently recreates a missing profile',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const profile=path.join(root,'profile'),runtime=path.join(root,'host'),real=path.join(root,'new drive');
 fs.mkdirSync(profile);fs.writeFileSync(path.join(profile,'other'),'unchanged');
 prepareProfile({profile,runtime},'stable');
 fs.renameSync(profile,real);
 assert.throws(()=>prepareProfile({profile,runtime},'stable'));
 assert(!fs.existsSync(profile));
 fs.symlinkSync(real,profile,'junction');
 prepareProfile({profile,runtime},'stable');
 assert.equal(fs.readFileSync(path.join(real,'other'),'utf8'),'unchanged');
 assert.throws(()=>prepareProfile({profile,runtime},'second'));
});
test('both Electron paths and the initial Chromium profile stay together',()=>{
 const p={};pinProfile({setPath:(n,v)=>p[n]=v,commandLine:{getSwitchValue:()=>'',removeSwitch:()=>{},appendSwitch:(k,v)=>p[k]=v}},'profile');
 assert.deepEqual(p,{userData:'profile',sessionData:'profile','user-data-dir':'profile'});
});
test('flush only local Discord windows across suspension, close and quit',async()=>{
 const app=new EventEmitter(),powerMonitor=new EventEmitter(),web=new EventEmitter(),win=new EventEmitter();let n=0,c=0;
 web.session={flushStorageData(){n++},cookies:{flushStore(){c++;return Promise.resolve();}}};
 app.whenReady=()=>Promise.resolve();
 attachSessionLifecycle({app,powerMonitor});await Promise.resolve();
 app.emit('web-contents-created',null,web);app.emit('browser-window-created',null,win);
 web.emit('did-navigate',{},'https://discord.com.invalid/');app.emit('before-quit');assert.equal(n,0);
 web.emit('did-navigate-in-page',{},'https://discord.com/channels/@me',true);
 powerMonitor.emit('suspend');win.emit('query-session-end');win.emit('close');app.emit('before-quit');
 assert.equal(n,4);assert.equal(c,4);web.emit('destroyed');app.emit('before-quit');assert.equal(n,4);
});

import {desktopLaunchArguments}from '../native/host-manager.mjs';
test('Squirrel first-run is always the first argument, only until the correct profile is ready',t=>{
 const r=fs.mkdtempSync(path.join(os.tmpdir(),'kyve-args-'));
 t.after(()=>fs.rmSync(r,{recursive:true,force:true}));
 assert.deepEqual(desktopLaunchArguments(r,'stable'),['--squirrel-firstrun']);
 assert.deepEqual(desktopLaunchArguments(r,'second',true),['--squirrel-firstrun','--start-minimized']);
 fs.writeFileSync(path.join(r,'artocord-host-ready.json'),JSON.stringify({channel:'stable'}));
 assert.deepEqual(desktopLaunchArguments(r,'stable',true),['--start-minimized']);
 assert.deepEqual(desktopLaunchArguments(r,'second'),['--squirrel-firstrun']);
});
test('pass the correct profile at process creation even when the directory contains spaces',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kyve boot '));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const p=path.join(root,'artocord-second-desktop');
 assert.deepEqual(desktopLaunchArguments(root,'second',true,p),['--squirrel-firstrun','--start-minimized','--user-data-dir='+p]);
 assert.throws(()=>desktopLaunchArguments(root,'stable',true,p));
});
test('normal exit waits for one browser commit and resumes quit exactly once',async()=>{
 const app=new EventEmitter(),powerMonitor=new EventEmitter(),web=new EventEmitter();
 let complete,quits=0,stops=0,flushes=0;
 const event={preventDefault(){stops++}};
 app.whenReady=()=>Promise.resolve();app.quit=()=>{quits++;app.emit('before-quit',event);app.emit('will-quit')};
 web.session={flushStorageData(){flushes++},cookies:{flushStore(){return new Promise(r=>complete=r)}}};
 attachSessionLifecycle({app,powerMonitor});await Promise.resolve();
 app.emit('web-contents-created',{},web);web.emit('did-navigate',{},'https://discord.com/channels/@me');
 app.emit('before-quit',event);app.emit('before-quit',event);
 assert.equal(quits,0);assert.equal(flushes,1);
 complete();await new Promise(r=>setImmediate(r));
 assert.equal(quits,1);assert.equal(stops,2);assert.equal(powerMonitor.listenerCount('suspend'),0);
});
