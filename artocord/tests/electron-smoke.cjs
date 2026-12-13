/* SPDX-License-Identifier: GPL-3.0-or-later */
const {app,BrowserWindow,powerMonitor,protocol}=require('electron');const assert=require('node:assert/strict');const path=require('node:path');const fs=require('node:fs');
protocol.registerSchemesAsPrivileged([{scheme:'equibop',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
app.setName('artocord-smoke');app.setPath('userData',process.env.ARTOCORD_SMOKE_PROFILE);app.commandLine.appendSwitch('disable-gpu');

const wait=async(fn,ms=15000)=>{const start=Date.now();while(!await fn()){if(Date.now()-start>ms)throw Error('Electron smoke timeout');await new Promise(r=>setTimeout(r,75));}};
let booted=0;
app.whenReady().then(async()=>{
 const staticProtocol=require(path.join(path.dirname(process.env.ARTOCORD_SMOKE_BUNDLE),'static.cjs'));
 protocol.handle('equibop',request=>{const url=new URL(request.url);return url.hostname==='static'?staticProtocol.handleVesktopStaticProtocol(url.pathname):new Response(null,{status:404});});
 const runtime=require(process.env.ARTOCORD_SMOKE_BUNDLE);
 assert.equal(runtime.isLicensed(),false);
 await runtime.startArtocord({onReady:async()=>{booted++;const anchor=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});await anchor.loadURL("about:blank");}});
 await wait(()=>BrowserWindow.getAllWindows().some(w=>w.webContents.getURL().endsWith('/license/index.html')&&!w.webContents.isLoading()));
 const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/license/index.html'));
 assert.ok(win);const prefs=win.webContents.getLastWebPreferences();assert.equal(prefs.contextIsolation,true);assert.equal(prefs.sandbox,true);assert.equal(prefs.nodeIntegration,false);
 const info=await win.webContents.executeJavaScript('window.Artocord.info()');assert.ok(info.server);assert.equal(booted,0);
 const evil=new BrowserWindow({show:false,webPreferences:{preload:path.join(path.dirname(process.env.ARTOCORD_SMOKE_BUNDLE),'artocordPreload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false}});
 await evil.loadURL('data:text/html,<title>Untrusted test frame</title>');
 const denied=await evil.webContents.executeJavaScript('Promise.all([window.Artocord.activate("http://127.0.0.1:17860","BAD"),window.Artocord.install()].map(p=>p.then(()=>false,()=>true)))');
 assert.deepEqual(denied,[true,true]);evil.destroy();
 await win.webContents.executeJavaScript('window.Artocord.activate('+JSON.stringify(process.env.ARTOCORD_SMOKE_URL)+','+JSON.stringify(process.env.ARTOCORD_SMOKE_CODE)+')').catch(error=>{if(!runtime.isLicensed()||booted!==1)throw error;});
 await wait(()=>runtime.isLicensed()&&booted===1);
 console.log('ARTOCORD_SMOKE_ACTIVE');
 await wait(()=>fs.existsSync(process.env.ARTOCORD_SMOKE_ACK));
 powerMonitor.emit('resume');
 await wait(()=>!runtime.isLicensed()&&BrowserWindow.getAllWindows().some(w=>w.webContents.getURL().endsWith('/license/index.html')));
 assert.equal(booted,1);
 console.log('ARTOCORD_SMOKE_PASSED: activation gate, real DPAPI persistence, sandbox, IPC isolation and revoked subscription');
 app.exit(0);
}).catch(error=>{console.error(error.stack);app.exit(1);});
setTimeout(()=>{console.error('Electron smoke exceeded 45 seconds');app.exit(1);},45000).unref();
