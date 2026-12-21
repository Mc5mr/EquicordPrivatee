/* SPDX-License-Identifier: GPL-3.0-or-later */
import {installPainter} from "./painter.mjs";
import {screen} from "electron";
import {showStage} from "./stage.mjs";
import { app, BrowserWindow, ipcMain, safeStorage, net, powerMonitor, dialog } from 'electron';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {accountPlugins} from './account-plugins.mjs';
import {inspectVoiceFiles} from './voice-inventory.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { createIdentity, LicenseClient, serviceOrigin } from '../common/license-client.mjs';
import { UpdateManager } from '../common/update-manager.mjs';
import {channelInfo}from './channels.mjs';
import {sharedActivationStore,initializeSharedIdentity}from './shared-activation.mjs';
import {proofStorage}from './secure-storage.mjs';
import {installedCompanion,openCompanion}from './companion.mjs';
import {launchUpdateInstaller}from './update-handoff.mjs';
import {setVoicePreference}from './first-voice.mjs';
import {unpack} from './purify-pack.mjs';
import {stageVoice,voiceStatus} from './voice-install.mjs';
import {startupUpdate,activeHost} from './startup-update.mjs';
import {samplePlugins}from './allocation-report.mjs';
import {usage,memorySnapshot}from './memory.mjs';
import { discoverService } from '../common/service-discovery.mjs';

const NATIVE=globalThis.__ARTOCORD_NATIVE;if(!NATIVE?.channel||!NATIVE?.licenseDirectory)throw Error('Missing native application configuration');
const CHANNEL=channelInfo(NATIVE.channel),COMPANION=channelInfo(CHANNEL.sibling);
const SECURE=proofStorage(safeStorage);
let sharedStore=sharedActivationStore(NATIVE.licenseDirectory),companionUpdates;
const FEED = 'https://raw.githubusercontent.com/Mc5mr/EquicordPrivatee/main/artocord-updates/stable.json';
const STATIC = join(__dirname, 'static');
const uiURL = name => 'artocord://static/' + name + '/index.html';
const TRUST = JSON.parse(readFileSync(join(STATIC, 'trust.json'), 'utf8'));
const STORAGE = join(app.getPath('userData'), 'activation.json');
import {renewalController} from './renewal.mjs';
let client, licenseWindow, updaterWindow, onReady, renewals, started = false;
const verifiedActivationClosures=new WeakSet();
let startupRender;
let activationNotice = '';
let updates,updateTimer,updateStartTimer;let defaultServer='http://127.0.0.1:17860';
const network = (url,options={}) => {const target=new URL(String(url));if(client?.valid()&&client.envelope&&target.origin===defaultServer&&target.pathname.startsWith('/updates/')){const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+Buffer.from(JSON.stringify(client.envelope)).toString('base64url'));options={...options,headers};}if(client?.valid()&&client.envelope&&defaultServer.startsWith('https:')&&target.origin==='https://github.com'&&/^\/Mc5mr\/EquicordPrivate\/releases\/download\/artocord-v\d+\/artocord-(?:Second-)?Setup-\d+\.\d+\.\d+\.exe$/.test(target.pathname)){const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+Buffer.from(JSON.stringify(client.envelope)).toString('base64url'));return net.fetch(defaultServer+'/updates/'+target.pathname.split('/').pop(),{...options,headers});}return net.fetch(url,options);};
function storageRead(){return sharedStore.read();}
function storageWrite(value){sharedStore.write(value);}
function hardwareId() {
    if (process.platform !== 'win32') throw Error('هذا الإصدار مخصص لويندوز.');
    const output = execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const match = output.match(/MachineGuid\s+REG_SZ\s+([a-f0-9-]{32,40})/i);
    if (!match) throw Error('تعذر التحقق من هوية الجهاز.');
    return createHash('sha256').update('artocord-device-v1:' + match[1].toLowerCase()).digest('hex');
}
export const isLicensed = () => !!client?.valid();
function allowedWindow(event, window, name) { return !!window && !window.isDestroyed() && event.sender === window.webContents && event.senderFrame === event.sender.mainFrame && event.senderFrame.url === uiURL(name); }
function ownDiscord(event) {
    if (event.senderFrame !== event.sender.mainFrame || !BrowserWindow.fromWebContents(event.sender)) return false;
    try { return ['https://discord.com'].includes(new URL(event.senderFrame.url).origin); } catch { return false; }
}
function handler(name, guard, fn) { ipcMain.handle('artocord:' + name, (event, ...args) => { if (!guard(event)) throw Error('Access denied'); return fn(...args); }); }
function publishUpdate(update) {
    if(startupRender && update.state==='downloading')startupRender({step:'update',percent:update.progress});
 for (const window of BrowserWindow.getAllWindows()) { if (window === updaterWindow) { window.webContents.send('artocord:update', update); continue; } try { if (['discord.com'].includes(new URL(window.webContents.getURL()).hostname)) window.webContents.send('artocord:update', update); } catch {} } }
let discordUpdate={available:false};
export function hostReady(version){
 if(!/^\d+\.\d+\.\d+$/.test(version)||version===app.getVersion())return;
 discordUpdate={available:true,version};
 publishDiscordUpdate(discordUpdate);
}
function publishDiscordUpdate(state){for(const win of BrowserWindow.getAllWindows()){if(win===updaterWindow){win.webContents.send('artocord:discord-update',state);continue;}try{if(['discord.com'].includes(new URL(win.webContents.getURL()).hostname))win.webContents.send('artocord:discord-update',state);}catch{}}}
async function checkBackgroundUpdates(){if(!isLicensed())return;if(['idle','current','unpublished','error'].includes(updates.snapshot().state))await updates.check();}
function windowOptions(title) { return { title:CHANNEL.name+' · '+title, width: 620, height: 650, minWidth: 480, minHeight: 500, autoHideMenuBar: true, icon: join(STATIC, 'icon.ico'), backgroundColor: '#0d1015', webPreferences: { preload: join(__dirname, 'artocordPreload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } }; }
export function showActivation(message = activationNotice) {
    activationNotice = String(message);
    if (licenseWindow && !licenseWindow.isDestroyed()) { if (!licenseWindow.webContents.isLoading()) licenseWindow.webContents.send('artocord:notice', activationNotice); licenseWindow.show(); licenseWindow.focus(); return; }
    licenseWindow = new BrowserWindow(windowOptions('التفعيل'));
    licenseWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    licenseWindow.webContents.on('will-navigate', event => event.preventDefault());
    licenseWindow.on('closed', () => { licenseWindow = undefined; if(!isLicensed())app.quit(); });
    const currentWindow=licenseWindow;
    currentWindow.loadURL(uiURL('license')).then(() => {if(!currentWindow.isDestroyed())currentWindow.webContents.send('artocord:notice',activationNotice);}).catch(error => {if(currentWindow.isDestroyed()||verifiedActivationClosures.has(currentWindow))return;console.error('artocord startup error:',error.message);app.exit(1);});
}
function lock(reason) {
    globalThis.__KYVE_FLUSH?.();
    renewals?.stop();client?.clear();
    showActivation(/ENOSPC/.test(String(reason))?'مساحة القرص غير كافية. فضّ مساحة على قرص البيانات ثم أعد المحاولة؛ التفعيل المحفوظ لم يُحذف.':reason);
    for (const win of BrowserWindow.getAllWindows()) {
        if (win === licenseWindow || win === updaterWindow) continue;
        if(!win.isDestroyed())win.destroy();
    }
}
async function unlocked() {
    renewals??=renewalController({client,lock});
    renewals.arm();
    if (startupRender) {
        const render=startupRender;
        try {
            if(await startupUpdate({manager:updates,cache:updates.directory,running:()=>activeHost(NATIVE.runtimeRoot),licensed:isLicensed,render}))return;
        } finally {startupRender=undefined;}
    }
    try { await onReady(); }
    catch (error) { lock('تعذر فتح نافذة kyvecord: ' + error.message); throw error; }
    if (licenseWindow && !licenseWindow.isDestroyed()) {verifiedActivationClosures.add(licenseWindow);licenseWindow.close();}
    if(!updateTimer){updateStartTimer=setTimeout(()=>void checkBackgroundUpdates(),45000);updateTimer=setInterval(()=>void checkBackgroundUpdates(),15*60000);updateTimer.unref?.();}
}
export async function startArtocord(options) {
    if (started) return; started = true; onReady = options.onReady; startupRender=options.startupRender;
    const discoveryFile=join(app.getPath('userData'),'service-discovery.json');let cached;try{cached=JSON.parse(readFileSync(discoveryFile,'utf8'));}catch{}
    let bundled;try{bundled=JSON.parse(readFileSync(join(STATIC,'service-discovery.json'),'utf8'));}catch{}
    try{const saved=storageRead();if(saved?.server)defaultServer=serviceOrigin(saved.server);}catch{}
    const discovery=await discoverService({fetch:network,publicKey:TRUST.licensePublicKey,cached,bundled});if(discovery){defaultServer=discovery.origin;mkdirSync(app.getPath('userData'),{recursive:true});try{const value=JSON.stringify(discovery.envelope);if(!existsSync(discoveryFile)||readFileSync(discoveryFile,'utf8')!==value)writeFileSync(discoveryFile,value);}catch(error){console.warn('Service discovery cache:',error.code);}const saved=storageRead();if(saved?.license&&saved.server!==defaultServer)storageWrite({...saved,server:defaultServer});}
    updates = new UpdateManager({
        version: NATIVE.version, channel: CHANNEL.id, publicKey: TRUST.updatePublicKey, feed: discovery?defaultServer+'/updates/'+CHANNEL.id+'.json':FEED.replace('/stable.json','/'+CHANNEL.id+'.json'), allowedOrigins:discovery?[defaultServer]:[],
        directory: join(app.getPath('userData'), 'updates'), fetch: network, notify: publishUpdate,
        launch: async file => {
            const installed=installedCompanion(CHANNEL.id,join(__dirname,'..'),NATIVE.version);if(!installed)throw Error('ما لقينا مشغّل النسخة الحالية. افتحها من اختصار سطح المكتب وأعد المحاولة.');
            await launchUpdateInstaller({file,sha256:updates.manifest.asset.sha256,installationDirectory:join(installed.exe,'..'),directory:join(app.getPath('userData'),'updates'),parentPid:process.pid,helperSource:join(STATIC,'update-helper.exe')});
        }, quit: () => app.quit()
    });

    const store = { read: storageRead, write: storageWrite };
    let error = '';
    try { const initialized=await initializeSharedIdentity({directory:NATIVE.licenseDirectory,secureStorage:SECURE,device:hardwareId(),legacyFile:NATIVE.legacyActivation});sharedStore=initialized.store;const identity=initialized.identity;if(discovery&&storageRead()?.license&&storageRead().server!==defaultServer)storageWrite({...storageRead(),server:defaultServer}); client = new LicenseClient({ identity, storage: store, secureStorage: SECURE, publicKey: TRUST.licensePublicKey, fetch: network }); }
    catch (e) { error = e.message; }
    handler('license-info', e => allowedWindow(e, licenseWindow, 'license'), () => ({ server: defaultServer, error: activationNotice || error, licensed:isLicensed(), savedActivation:!!storageRead()?.license }));
    handler('activate', e => allowedWindow(e, licenseWindow, 'license'), async (url, code) => { if (!client) throw Error(error || 'تعذر فتح هوية الجهاز.'); const result = await client.activate(url, code); await unlocked(); return result; });
    handler('retry-license', e => allowedWindow(e, licenseWindow, 'license'), async () => { if (!client) throw Error(error); await client.refresh(); await unlocked(); });
    handler('open-updater', e => ownDiscord(e) || allowedWindow(e, licenseWindow, 'license'), () => showArtocordUpdater());
    handler('update-state', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), () => updates.snapshot());
    handler('check-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), async () => updates.check());
    handler('download-update', e => ownDiscord(e) || allowedWindow(e, updaterWindow, 'updater'), () => updates.downloadUpdate());
    handler('install-update', e => isLicensed()&&(ownDiscord(e)||allowedWindow(e, updaterWindow, 'updater')), () => updates.install());
    handler('apply-update',e=>isLicensed()&&(ownDiscord(e)||allowedWindow(e,updaterWindow,'updater')),async()=>{if(updates.snapshot().state==='available')await updates.downloadUpdate();if(updates.snapshot().state==='ready')await updates.install();return updates.snapshot();});
    const desktopGuard=e=>isLicensed()&&ownDiscord(e),desktop=()=>{if(!globalThis.__ARTOCORD_DESKTOP)throw Error('Desktop settings are unavailable in this window');return globalThis.__ARTOCORD_DESKTOP;};
    let profileStore;
    const profiles=()=>profileStore??=accountPlugins(NATIVE.profileDirectory);
    ipcMain.on('artocord:plugin-profile',event=>{
        try{event.returnValue=desktopGuard(event)?profiles().snapshot():null;}
        catch{event.returnValue={error:true};}
    });
    installPainter({ipcMain,BrowserWindow,screen,launch:process.platform==="win32"?async(ar)=>{
        const dir=mkdtempSync(join(app.getPath("temp"),"kyve-draw-"));
        const file=join(dir,"kyve-painter.exe");
        const cleanup=()=>{try{rmSync(dir,{recursive:true,force:true,maxRetries:2});}catch{}};
        try{
            writeFileSync(file,readFileSync(join(STATIC,"kyve-painter.exe")),{flag:"wx"});
            const child=spawn(file,[String(process.pid),ar?"ar":"en"],{stdio:"ignore"});
            child.once("exit",cleanup);
            await new Promise((ok,fail)=>{child.once("spawn",ok);child.once("error",fail);});
            return child;
        }catch(err){cleanup();throw err;}
    }:null},desktopGuard);
    handler('cover-stage',desktopGuard,(bytes,target)=>showStage(STATIC,bytes,isLicensed,target));
    handler('profile-save',desktopGuard,(token,plugins)=>profiles().save(token,plugins));
    handler('profile-enabled',desktopGuard,()=>profiles().enabled());
    handler('profile-select',desktopGuard,(id,mode,plugins)=>{
        if(mode==='enable')return profiles().enable(id,plugins);
        if(mode==='disable')return profiles().disable();
        return profiles().switchTo(id);
    });
    // A synchronous boolean is needed before the renderer registers patches.
    // No disk access or network calls on this path.
    ipcMain.on('artocord:native-history',event=>{
        let enabled=true;
        try{if(desktopGuard(event))enabled=desktop().historyMode();}catch{}
        event.returnValue=enabled;
    });
    ipcMain.handle('artocord:sample-plugins',async event=>{
        if(!desktopGuard(event))throw Error('Access denied');
        try{return await samplePlugins(event.sender,()=>JSON.parse(readFileSync(join(__dirname,'plugin-offsets.json'),'utf8')),async()=>{
            const answer=await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender),{type:'question',title:CHANNEL.name,message:'نقيس نشاط البلوقنات لمدة ١٥ ثانية؟',detail:'بنأخذ عيّنة محلية من الذاكرة الجديدة في هالنافذة. ما نرسل بيانات ولا نحفظ محتوى المحادثات. استخدم التطبيق كالمعتاد وارجع هنا للنتيجة.',buttons:['ابدأ القياس','إلغاء'],defaultId:0,cancelId:1});
            return answer.response===0&&desktopGuard(event);
        });}catch(error){console.warn('kyvecord sampling unavailable:',error.name);return {error:true};}
    });
    handler('usage',desktopGuard,()=>usage(()=>app.getAppMetrics()));
    handler('memory',desktopGuard,()=>memorySnapshot(app.getAppMetrics()));
    let inventory;
    handler('voice-inventory',desktopGuard,()=>{
        inventory??=inspectVoiceFiles(NATIVE.runtimeRoot,dirname(process.execPath))
            .finally(()=>{inventory=undefined;});
        return inventory;
    });
    handler('desktop-settings',desktopGuard,()=>desktop().snapshot());handler('set-desktop-settings',desktopGuard,patch=>desktop().update(patch));handler('set-auto-start',desktopGuard,enabled=>desktop().setAutoStart(enabled));handler('restart-desktop',desktopGuard,()=>desktop().restart());handler('open-settings-folder',desktopGuard,()=>desktop().openFolder());
    handler('discord-update-state',e=>ownDiscord(e)||allowedWindow(e,updaterWindow,'updater'),()=>discordUpdate);
    handler('apply-discord-update',e=>(ownDiscord(e)||allowedWindow(e,updaterWindow,'updater'))&&isLicensed(),()=>{if(!discordUpdate.available)return false;globalThis.__ARTOCORD_DESKTOP?.restart();return true;});
    const companionGuard=e=>isLicensed()&&(ownDiscord(e)||allowedWindow(e,updaterWindow,'updater'));
    handler('companion-state',companionGuard,()=>companionState());
    handler('check-companion',companionGuard,async()=>{const manager=await companionManager();await manager.check();return companionState();});
    handler('download-companion',companionGuard,async()=>{const manager=await companionManager();if(manager.snapshot().state!=='available')await manager.check();if(manager.snapshot().state==='available')await manager.downloadUpdate();return companionState();});
    handler('install-companion',companionGuard,async()=>{const manager=await companionManager();await manager.install();if(manager.snapshot().state==='installing')manager.set({state:'current',progress:100});return companionState();});
    handler('open-companion',companionGuard,()=>openCompanion(COMPANION.id));
    handler('native-runtime-root',e=>ownDiscord(e)&&isLicensed(),()=>NATIVE.runtimeRoot);
    const stereo=()=>require(join(__dirname,'..','prod-stereo.cjs')),stereoGuard=e=>ownDiscord(e)&&isLicensed();
    function stereoState(){
        const state=stereo().getState(undefined),own=state.clients.find(c=>c.id==='artocord');
        if(own?.installed){
            const {backup,result}=voiceStatus(NATIVE.runtimeRoot,own.voice);
            own.backup ||= backup;
            if(result){
                state.operation=result;
                if(result.status==='completed'){
                    own.lastPatch=result.action==='patch'?new Date(result.updatedAt).toISOString():'';
                    own.needsPatch=result.action==='patch'&&!own.patched;
                }
            }
        }
        return state;
    }
    handler('stereo-state',stereoGuard,stereoState);
    handler('stereo-browse',stereoGuard,stereoState);
    let choosing=false;
    function offlineAudio(){
        const archive=readFileSync(join(__dirname,'PURIFY.zip'));
        const source=unpack(archive,JSON.parse(readFileSync(join(__dirname,'PURIFY.json'),'utf8')));
        return {archive,source};
    }
    const optionalAudio=async()=>{
        if(choosing)return {success:false,message:'انتظر انتهاء العملية الحالية.'};
        choosing=true;
        try{
            const answer=await dialog.showSaveDialog({title:'حفظ نسخة من PURIFY المدمج',defaultPath:'PURIFY-185.zip',filters:[{name:'ZIP',extensions:['zip']}]});
            if(answer.canceled||!answer.filePath||!isLicensed())return {success:false,message:'أُلغي الحفظ.'};
            writeFileSync(answer.filePath,offlineAudio().archive,{flag:'wx'});
            return {success:true,message:'تم حفظ الحزمة على الجهاز.'};
        }catch{return {success:false,message:'تعذّر الحفظ. اختر اسم ملف جديدًا.'};}
        finally{choosing=false;}
    };
    handler('optional-audio',desktopGuard,optionalAudio);
    handler('stereo-open-hub',stereoGuard,optionalAudio);
    handler('stereo-action',stereoGuard,async(id,action)=>{
        if(id!=='artocord'||choosing||!['patch','revert'].includes(action))return {success:false,message:'العملية غير متاحة.'};
        choosing=true;
        try{
            const own=stereoState().clients.find(c=>c.id==='artocord');
            if(!own?.installed||own.root!==NATIVE.runtimeRoot)return {success:false,message:'افتح رومًا صوتيًا مرة ثم أعد الفحص.'};
            const status=voiceStatus(NATIVE.runtimeRoot,own.voice);
            if(action==='patch'){
                const confirm=await dialog.showMessageBox({type:'question',title:CHANNEL.name,
                    message:'تفعيل PURIFY المدمج لهذه النسخة وإعادة تشغيلها؟',
                    detail:'سيتم استبدال ملفات الصوت بملفات Discord Audio Collective مع الاحتفاظ بنسخة من الأصل. ستنقطع المكالمة الحالية.',
                    buttons:['إلغاء','تفعيل وإعادة تشغيل'],defaultId:0,cancelId:0});
                if(confirm.response!==1||!isLicensed())return {success:false,message:'أُلغي التفعيل.'};
                const current=stereoState().clients.find(c=>c.id==='artocord');
                if(!current?.installed||current.root!==NATIVE.runtimeRoot||current.voice!==own.voice)throw Error('تغيّر مجلد الصوت. أعد الفحص.');
                stageVoice(NATIVE.runtimeRoot,own.voice,status.backup?'refresh':'patch',offlineAudio().source);
                setVoicePreference(NATIVE.profileDirectory,'purify');
                setTimeout(()=>desktop().restart(),350);
                return {success:true,message:'سيتم تطبيق الحزمة عند إعادة التشغيل.'};
            }
            if(!status.backup)return {success:false,message:'لا توجد نسخة احتياطية لهذا الإصدار.'};
            const answer=await dialog.showMessageBox({type:'question',title:CHANNEL.name,
                message:'استعادة ملفات الصوت الأصلية وإعادة تشغيل التطبيق؟ ستنقطع المكالمة الحالية.',
                buttons:['إلغاء','استعادة وإعادة تشغيل'],defaultId:0,cancelId:0});
            if(answer.response!==1||!isLicensed())return {success:false,message:'أُلغيت العملية.'};
            const current=stereoState().clients.find(c=>c.id==='artocord');
            if(!current?.installed||current.root!==NATIVE.runtimeRoot||current.voice!==own.voice)
                throw Error('تغيّر مسار الصوت. أعد المحاولة.');
            stageVoice(NATIVE.runtimeRoot,own.voice,'revert');
            setVoicePreference(NATIVE.profileDirectory,'stock');
            setTimeout(()=>desktop().restart(),350);
            return {success:true,message:'سيُعاد تشغيل التطبيق لاستعادة الصوت.'};
        }catch(error){return {success:false,message:error.message};}
        finally{choosing=false;}
    });
    powerMonitor.on('resume',()=>{void renewals?.refresh();});
    app.on('before-quit', () => { renewals?.stop();clearInterval(updateTimer);clearTimeout(updateStartTimer); });
    if (client && storageRead()?.license) { try { await client.refresh(); await unlocked(); return; } catch (e) { error = e.message; } }
    showActivation(error);
}
export function showArtocordUpdater() {
    if (updaterWindow && !updaterWindow.isDestroyed()) { updaterWindow.show(); updaterWindow.focus(); return; }
    updaterWindow = new BrowserWindow(windowOptions('Updater'));
    updaterWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); updaterWindow.webContents.on('will-navigate', event => event.preventDefault());
    updaterWindow.on('closed', () => { updaterWindow = undefined; }); updaterWindow.loadURL(uiURL('updater')).catch(error => { console.error('artocord updater window error:', error.message); if (updaterWindow && !updaterWindow.isDestroyed()) updaterWindow.destroy(); });
}

function companionState(){
 const installed=installedCompanion(COMPANION.id);
 return {channel:COMPANION.id,name:COMPANION.name,installed:!!installed,installedVersion:installed?.version??'',...(companionUpdates?.snapshot()??{state:'idle',progress:0,latestVersion:'',error:''})};
}
async function companionManager(){
 if(companionUpdates)return companionUpdates;
 const installed=installedCompanion(COMPANION.id);
 companionUpdates=new UpdateManager({version:installed?.version??'0.0.0',channel:COMPANION.id,publicKey:TRUST.updatePublicKey,feed:defaultServer+'/updates/'+COMPANION.id+'.json',directory:join(app.getPath('userData'),'updates',COMPANION.id),fetch:network,
  notify:()=>{const state=companionState();for(const win of BrowserWindow.getAllWindows())if(!win.isDestroyed())win.webContents.send('artocord:companion',state);},
  launch:async file=>{
    if(activeHost(join(NATIVE.runtimeRoot,'..','..',COMPANION.id,'Discord')))throw Error('اقفل النسخة اللي بتحدّثها من جنب الساعة ثم جرّب مرة ثانية.');
    const child=spawn(file,['/S','--force-run'],{stdio:'ignore',windowsHide:true});await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error(code===2?'تعذّر استبدال ملفات النسخة. اقفلها من جنب الساعة وحاول مرة ثانية.':'ما اكتمل التثبيت. رمز الخطأ '+code)));});const installed=installedCompanion(COMPANION.id);if(!installed||installed.version!==companionUpdates.snapshot().latestVersion)throw Error('المثبّت انتهى لكن الإصدار الجديد ما ظهر.');companionUpdates.set({currentVersion:installed.version,error:''});},quit:()=>{}
 });
 return companionUpdates;
}
