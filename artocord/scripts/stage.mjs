/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import { fileURLToPath } from 'node:url';
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),repo=path.resolve(home,'..'),core=path.resolve(process.argv[2]),desktop=path.resolve(process.argv[3]);
const pins=JSON.parse(fs.readFileSync(path.join(home,'upstreams.json'),'utf8'));
const read=file=>fs.readFileSync(file,'utf8');const write=(file,text)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);};
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.cpSync(from,to,{recursive:true});};
const patch=(file,from,to)=>{const value=read(file);if(!value.includes(from))throw Error('Upstream hook changed: '+file+' '+from.slice(0,80));write(file,value.replace(from,to));};
const report={version:pins.version,preserved:[],excluded:[],notes:[],sources:pins};
const excluded=new Map([
 ['Mc5mrUpdates','Replaced by signed whole-application updates; the legacy ASAR updater cannot update artocord.'],
 ['StereoInstaller','Patches the proprietary Discord desktop installation; incompatible with the standalone WebRTC engine.'],
 ['ProdHallowStereo','Requires proprietary discord_voice native modules not supplied by this standalone client.'],
 ['StereoMic','Requires Discord desktop native voice patching; excluded from this standalone build.']
]);
if(process.env.ARTOCORD_PREPARED_CORE){const additions=path.join(repo,'src/userplugins');for(const folder of fs.readdirSync(additions,{withFileTypes:true})){if(folder.isDirectory()&&!fs.existsSync(path.join(core,'src/userplugins',folder.name)))copy(path.join(additions,folder.name),path.join(core,'src/userplugins',folder.name));}}
const user=process.env.ARTOCORD_PREPARED_CORE?path.join(core,'src/userplugins'):path.join(repo,'src/userplugins'),folders=fs.readdirSync(user,{withFileTypes:true}).filter(n=>n.isDirectory()).map(n=>n.name);
const sourceName=name=>name.replace(/\.discordDesktop$/,'.desktop');
const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(directory,entry.name)):[path.join(directory,entry.name)]);
for(const folder of folders){if(/voice.?cards|silver|spatial.?audio/i.test(folder))excluded.set(folder.replace(/\.[^.]+$/,''),'Removed at the owner’s request.');}
for(const folder of folders){const name=folder.split('.')[0];if(excluded.has(name)){report.excluded.push({folder,reason:excluded.get(name)});continue;}if(path.resolve(user)!==path.join(core,'src/userplugins'))copy(path.join(user,folder),path.join(core,'src/userplugins',sourceName(folder)));else if(sourceName(folder)!==folder)fs.renameSync(path.join(user,folder),path.join(user,sourceName(folder)));report.preserved.push({folder:sourceName(folder),name});}
for(const file of walk(process.env.ARTOCORD_PREPARED_CORE?path.join(core,'src'):path.join(core,'src/userplugins'))){if(/\.(ts|tsx|js|mjs|css)$/.test(file)){let text=read(file).replaceAll('.discordDesktop','.desktop');
 if(/Fake(Mute|Deaf|Camera)|UserAreaTweaks/.test(file)){text=text.replaceAll('فيك ميوت ودفن','ميوت ودفن').replaceAll('فيك ميوت','ميوت').replaceAll('فيك دفن','دفن').replaceAll('فيك كاميرا','كاميرا').replace('Advertise a self voice state without changing local media. Server moderation still applies.','Control your local media state while respecting server moderation.').replace(/stop\(\)\s*\{\s*setMode\("(?:mute|deaf|both|camera)", false\);?\s*\}/g,'stop() {}').replace('يغير حالة حسابك الذاتية المعلنة فقط؛ لا يتجاوز ميوت أو دفن السيرفر، ولا يغير المايك أو الاستماع الحقيقي. الحالات تُمسح عند فصل الصوت أو تسجيل الخروج.','يتحكم في المايك والاستماع والكاميرا محليًا، ويحترم ميوت ودفن المشرفين.');}
 write(file,text);
}}
for(const [name] of excluded){const folder=folders.find(f=>f.split('.')[0]===name);if(folder){const target=path.join(core,'src/userplugins',sourceName(folder));if(fs.existsSync(target))fs.rmSync(target,{recursive:true});const old=path.join(core,'src/userplugins',folder);if(old!==target&&fs.existsSync(old))fs.rmSync(old,{recursive:true});}}
// Excluded native features stay in the repository. Safe dependent UI can reference a disabled plugin declaration.
for(const [name,reason]of excluded){const folder=folders.find(f=>f.split('.')[0]===name);if(!folder)continue;write(path.join(core,'src/userplugins',sourceName(folder),'index.tsx'),`import definePlugin from "@utils/types";export default definePlugin({name:${JSON.stringify(name)},description:${JSON.stringify(reason)},authors:[{name:"Mc5mr",id:523157034141745153n}],enabledByDefault:false,start(){throw Error(${JSON.stringify(reason)});}});\n`);}
for(const folder of fs.readdirSync(path.join(home,'plugins'))){copy(path.join(home,'plugins',folder),path.join(core,'src/userplugins',sourceName(folder)));}

copy(path.join(home,'common/stereo.mjs'),path.join(core,'src/userplugins/StereoInstaller.desktop/engine.mjs'));copy(path.join(home,'common/stereo.d.mts'),path.join(core,'src/userplugins/StereoInstaller.desktop/engine.d.mts'));
// Keep one registered implementation for each identity while retaining legacy helper modules on disk.
const consolidation=[
 ['plugins/betterNotes','userplugins/betterNotes'],
 ['userplugins/betterPollDetails','equicordplugins/betterPollDetails'],
 ['userplugins/duplicateCategory','equicordplugins/duplicateCategory'],
 ['esharqplugins/doubleEmoji','userplugins/DoubleEmoji'],
 ['userplugins/SavedTexts','userplugins/SavedTexts.desktop']
].filter(([old,preferred])=>fs.existsSync(path.join(core,'src',old))&&fs.existsSync(path.join(core,'src',preferred)));
const hiddenLegacy=['Mc5mrUpdates.desktop','ProdHallowStereo.desktop','StereoMic.desktop'].map(name=>'userplugins/'+name).filter(folder=>fs.existsSync(path.join(core,'src',folder)));
const hiddenFolders=[...consolidation.map(([old])=>old),...hiddenLegacy];
const registryBuild=path.join(core,'scripts/build/common.mjs');
patch(registryBuild,'const fileName = file.name;','const fileName = file.name; if('+JSON.stringify(hiddenFolders)+'.includes(dir+"/"+fileName))continue;');
report.consolidated=consolidation.map(([folder,replacement])=>({folder,replacement,settings:'Same plugin identity; existing preferences are retained.'}));
report.notes.push('Native-only legacy stereo/updater entries are replaced by Stereo Installer and the signed artocord updater. Legacy helper modules stay available to imports.');

// Bridge the retired positional toast API used by existing plugins to the current object API.
write(path.join(core,'src/utils/artocordToasts.ts'),`/* SPDX-License-Identifier: GPL-3.0-or-later */
import { showToast as currentToast } from "@webpack/common";
type LegacyToast={id?:string;text?:string;message?:string;variant?:string;type?:string;duration?:number;position?:string;options?:{position?:string;duration?:number;};};
export function showToast(text:string|LegacyToast,type?:string,position?:string|{position?:string;duration?:number;}){
 const opts=typeof position==="object"?position:{position};
 const data=typeof text==="string"?{text,variant:type,...opts}:{...text,...text.options,text:text.text??text.message??"",variant:text.variant??text.type};
 currentToast({...data,variant:data.variant==="success"?"success":data.variant==="critical"?"critical":"default",position:data.position==="top"?"top":"bottom"});
}
export const Toasts={Type:{MESSAGE:"default",SUCCESS:"success",FAILURE:"critical",WARNING:"critical",INFO:"default"} as const,Position:{TOP:"top",BOTTOM:"bottom"} as const,genId:()=>crypto.randomUUID(),show:(value:LegacyToast)=>showToast(value)};
`);
for(const file of walk(path.join(core,'src/userplugins'))){if(!/\.tsx?$/.test(file))continue;let value=read(file),legacy=false;
value=value.replace(/import\s*\{([^}]+)\}\s*from\s*["']@webpack\/common["'];/g,(full,group)=>{const names=group.split(',').map(x=>x.trim());if(!names.includes('Toasts'))return full;legacy=true;const keep=names.filter(x=>x!=='Toasts'&&x!=='showToast');return keep.length?'import { '+keep.join(', ')+' } from "@webpack/common";':'';});
if(legacy)value+='\nimport {showToast,Toasts} from "@utils/artocordToasts";\n';
if(file.endsWith(path.join('MessageTimestamps.desktop','index.tsx')))value=value.replace('Devs.fagner','{name:"fagner",id:0n}');
if(file.endsWith(path.join('SilentMessageCore.desktop','index.ts')))value=value.replace('Constants.Endpoints.MESSAGE(message.channel_id, replacementId)','Constants.Endpoints.MESSAGE(message.channel_id, response.body.id)');
write(file,value);}
// Restore the 158 microphone/screenshare panels with browser media adapters.
copy(path.join(home,'core-overrides'),path.join(core,'src'));
for(const name of ['media-preferences.mjs','media-preferences.d.mts','stereo.mjs'])copy(path.join(home,'common',name),path.join(core,'src/utils/artocordMedia',name));
const dock=path.join(core,'src/userplugins/UserAreaTweaks.desktop/index.tsx');
if(fs.existsSync(dock)){let value=read(dock).replace('dependencies: ["FakeVoiceCore"]','dependencies: ["FakeVoiceCore", "BetterMicrophone", "BetterScreenshare"]');write(dock,value);}
report.notes.push('Restored both original 158 microphone/screenshare dock buttons and profile panels. Browser adapters preserve capture devices, constrain outgoing media and avoid native voice modules.');
const constants=path.join(core,'src/utils/constants.ts');if(!/\bMc5mr\s*:/.test(read(constants)))patch(constants,'export const Devs = /* #__PURE__*/ Object.freeze({','export const Devs = /* #__PURE__*/ Object.freeze({\n    Mc5mr: { name: "Mc5mr", id: 523157034141745153n },');
const compatibleNames=[];
for(const root of ['plugins','equicordplugins','esharqplugins','userplugins']){const directory=path.join(core,'src',root);if(!fs.existsSync(directory))continue;for(const file of walk(directory)){if(!/index\.tsx?$/.test(file))continue;const value=read(file),start=value.indexOf('definePlugin({');if(start<0)continue;const name=value.slice(start).match(/\bname:\s*["']([^"']+)["']/)?.[1];if(name&&!excluded.has(name))compatibleNames.push(name);}}
write(path.join(desktop,'static/artocord/compatible-plugins.json'),JSON.stringify([...new Set(compatibleNames)]));
write(path.join(desktop,'src/renderer/components/artocordUpdaterStyles.ts'),'export default '+JSON.stringify(read(path.join(home,'assets/updater/style.css')))+';\n');
const app=JSON.parse(read(path.join(desktop,'package.json')));app.name='artocord';app.desktopName='artocord';app.version=pins.version;app.description='artocord desktop client';app.homepage='https://github.com/Mc5mr/EquicordPrivatee';app.repository={type:'git',url:'https://github.com/Mc5mr/EquicordPrivatee'};
app.build.appId='com.mc5mr.artocord';app.build.productName='artocord';app.build.executableName='artocord';app.build.win={icon:'build/icon.ico',target:[{target:'nsis',arch:['x64']}]};app.build.nsis={oneClick:false,perMachine:false,allowToChangeInstallationDirectory:true,createDesktopShortcut:'always',createStartMenuShortcut:true,shortcutName:'artocord',deleteAppDataOnUninstall:false,runAfterFinish:true,artifactName:'artocord-Setup-${version}.${ext}'};
app.build.extraResources=[{from:'../client/dist',to:'.',filter:['equibop.asar']}];app.build.publish=null;app.build.electronFuses.enableCookieEncryption=true;app.build.electronFuses.enableEmbeddedAsarIntegrityValidation=true;
write(path.join(desktop,'package.json'),JSON.stringify(app,null,2)+'\n');
copy(path.join(home,'assets/icon.ico'),path.join(desktop,'build/icon.ico'));copy(path.join(home,'assets/icon.png'),path.join(desktop,'static/icon.png'));copy(path.join(home,'assets/icon.ico'),path.join(desktop,'static/icon.ico'));
for(const name of ['license','updater','app.css','trust.json','icon.png','icon.ico'])copy(path.join(home,'assets',name),path.join(desktop,'static/artocord',name));
for(const name of ['runtime.mjs','runtime.d.mts'])copy(path.join(home,'app-overlay',name),path.join(desktop,'src/main/artocord',name));copy(path.join(home,'common'),path.join(desktop,'src/main/artocord/common'));
copy(path.join(home,'app-overlay/preload.ts'),path.join(desktop,'src/preload/artocord.ts'));copy(path.join(home,'app-overlay/updater.ts'),path.join(desktop,'src/main/updater.ts'));copy(path.join(home,'app-overlay/Updater.tsx'),path.join(desktop,'src/renderer/components/ArtocordUpdater.tsx'));
write(path.join(desktop,'src/main/index.ts'),`/* SPDX-License-Identifier: GPL-3.0-or-later */\nimport {app} from "electron";import {join} from "node:path";app.setName("artocord");app.setPath("userData",join(app.getPath("appData"),"artocord"));import {migrateLegacySettings} from "./artocord/common/migration.mjs";import {readFileSync} from "node:fs";try {migrateLegacySettings({appData:app.getPath("appData"),target:app.getPath("userData"),pluginNames:JSON.parse(readFileSync(join(__dirname,"../../static/artocord/compatible-plugins.json"),"utf8"))});}catch(error){console.error("artocord settings import failed:",error instanceof Error?error.message:String(error));}const {isQueryInstance}=require("./cli");if(!isQueryInstance)require("./startup");\n`);
write(path.join(desktop,'src/main/vencordDir.ts'),`/* SPDX-License-Identifier: GPL-3.0-or-later */\nimport {join} from "node:path";export const VENCORD_DIR=join(process.resourcesPath,"equibop.asar");\n`);
const loader=path.join(desktop,'src/main/utils/vencordLoader.ts');let text=read(loader);const begin=text.indexOf('export async function downloadVencordAsar()'),end=text.indexOf('\nexport function isValidVencordInstall',begin);if(begin<0||end<0)throw Error('Core-loader hook changed');text=text.slice(0,begin)+`export async function downloadVencordAsar() { if(!existsSync(VENCORD_DIR))throw Error("Bundled artocord core missing; reinstall the application."); }\n`+text.slice(end);write(loader,text);
const startup=path.join(desktop,'src/main/startup.ts');patch(startup,'import "./updater";','import "./updater";\nimport {startArtocord,isLicensed,showActivation} from "./artocord/runtime.mjs";');patch(startup,'app.setAppUserModelId("org.equicord.equibop")','app.setAppUserModelId("com.mc5mr.artocord")');patch(startup,'        bootstrap();','        await startArtocord({onReady:bootstrap});');patch(startup,'if (BrowserWindow.getAllWindows().length === 0) createWindows();','if (!isLicensed()) showActivation(); else if (BrowserWindow.getAllWindows().length === 0) void createWindows();');
text=read(startup);const bs=text.indexOf('async function bootstrap() {'),be=text.indexOf('\nexport let darwinURL',bs);if(bs<0||be<0)throw Error('Bootstrap hook changed');text=text.slice(0,bs)+`async function bootstrap() {if(!isLicensed()){showActivation();return;}State.store.firstLaunch??=false;await createWindows();if(!mainWin||mainWin.isDestroyed())throw Error("تعذر فتح نافذة artocord الرئيسية.");}\n`+text.slice(be);write(startup,text);
patch(startup,'app.on("open-url", (_, url) => {','app.on("open-url", (_, url) => {\n    if(!isLicensed()){showActivation();return;}');
const mainWindow=path.join(desktop,'src/main/mainWindow.ts');patch(mainWindow,'export async function createWindows() {','export async function createWindows() {\n    const {isLicensed,showActivation}=await import("./artocord/runtime.mjs");if(!isLicensed()){showActivation();return;}');
text=read(mainWindow).replaceAll('About Equibop','About artocord').replaceAll('Reset Equibop','Reset artocord').replaceAll('Force Update Equicord','artocord Updater');text=text.replace('await downloadVencordAsar();','const {showArtocordUpdater}=await import("./artocord/runtime.mjs");showArtocordUpdater();return;');write(mainWindow,text);
const preload=path.join(desktop,'src/preload/index.ts');patch(preload,'contextBridge.exposeInMainWorld("VesktopNative", VesktopNative);','contextBridge.exposeInMainWorld("VesktopNative", VesktopNative);\n    contextBridge.exposeInMainWorld("ArtocordNative",{openUpdater:()=>ipcRenderer.invoke("artocord:open-updater"),updateState:()=>ipcRenderer.invoke("artocord:update-state"),discordUpdateState:()=>ipcRenderer.invoke("artocord:discord-update-state"),applyDiscordUpdate:()=>ipcRenderer.invoke("artocord:apply-discord-update"),onDiscordUpdate:(fn:(value:any)=>void)=>{const listener=(_event:any,value:any)=>fn(value);ipcRenderer.on("artocord:discord-update",listener);return()=>ipcRenderer.removeListener("artocord:discord-update",listener);},checkUpdate:()=>ipcRenderer.invoke("artocord:check-update"),downloadUpdate:()=>ipcRenderer.invoke("artocord:download-update"),onUpdate:(fn:(value:any)=>void)=>{const listener=(_event:any,value:any)=>fn(value);ipcRenderer.on("artocord:update",listener);return()=>ipcRenderer.removeListener("artocord:update",listener);}});');
const renderer=path.join(desktop,'src/renderer/index.ts');patch(renderer,'import SettingsUi from "./components/settings/Settings";','import SettingsUi from "./components/settings/Settings";\nimport ArtocordUpdater from "./components/ArtocordUpdater";');patch(renderer,'customEntries.push({','customEntries.push({key:"artocord_updater",title:"Updater",Component:ArtocordUpdater,Icon:VesktopSettingsIcon});\ncustomSections.push(()=>({section:"ArtocordUpdater",label:"Updater",element:ArtocordUpdater}));\ncustomEntries.push({');
const build=path.join(desktop,'scripts/build/build.mts');patch(build,'const watch = process.argv.includes("--watch");','await createContext({...NodeCommonOpts,entryPoints:["src/preload/artocord.ts"],outfile:"dist/js/artocordPreload.js"});\nconst watch = process.argv.includes("--watch");');
report.notes.push('StereoInstaller is replaced with a browser audio implementation inside artocord; no proprietary Discord installation is patched.');
report.notes.push('No Voice Cards, silver DSP, SpatialAudio or unverified d.zip binaries are copied into this application.','Core and desktop versions are independently pinned to upstream source commits.','The legacy settings/profile is not deleted. artocord stores its activation and settings under its own persistent profile.');
write(path.join(repo,'artocord/COMPATIBILITY.json'),JSON.stringify(report,null,2)+'\n');console.log('Prepared artocord desktop and pinned Equicord core',report.preserved.length,'legacy plugins retained;',report.excluded.length,'native-only features quarantined.');

const desktopConstants=path.join(desktop,'src/main/constants.ts');write(desktopConstants,read(desktopConstants).replaceAll('equibop-','artocord-').replaceAll('equibop.sock','artocord.sock'));

copy(path.join(home,"third_party/venmic/module.d.ts"),path.join(desktop,"src/venmic-types.d.ts"));

const rendererBrand=path.join(desktop,"src/renderer/index.ts");write(rendererBrand,read(rendererBrand).replaceAll('"Equibop Settings"','"artocord Settings"'));

// The installer build keeps all profiles in Roaming/artocord; native portable auto-detection relies on the original product uninstaller name.
write(path.join(desktop,"src/main/portable.ts"),"/* Copyright (c) 2026 Vendicated, Vesktop and artocord contributors. SPDX-License-Identifier: GPL-3.0-or-later */\nexport const PORTABLE=false;\n");
