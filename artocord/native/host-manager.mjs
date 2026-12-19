/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from './runtime-fs.mjs';import path from 'node:path';import {createHash,randomUUID}from 'node:crypto';
import {embeddedSetupZip,zipEntries,extractZipPrefix}from './installer-archive.mjs';import {channelInfo}from './channels.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function childOf(root,target){const value=path.resolve(target),base=path.resolve(root);if(!value.startsWith(base+path.sep))throw Error('Invalid runtime path');return value;}
export function findHost(root,channel){
 const config=channelInfo(channel);let preferred,folders=[];try{folders=fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^(?:app|bootstrap)-\d+\.\d+\.\d+$/.test(e.name)).map(e=>e.name);}catch{}
 try{const file=path.join(root,'artocord-managed-host.json');if(fs.lstatSync(file).isFile()&&fs.statSync(file).size<2000){const saved=JSON.parse(fs.readFileSync(file,'utf8'));if(saved.channel===channel&&typeof saved.directory==='string'&&!path.isAbsolute(saved.directory)&&!saved.directory.split(/[\\/]/).includes('..')&&/^app-\d+\.\d+\.\d+$/.test(path.basename(saved.directory)))preferred=saved.directory;}}catch{}
 folders.sort((a,b)=>{a=path.basename(a);b=path.basename(b);if(a.startsWith('app-')!==b.startsWith('app-'))return a.startsWith('app-')?-1:1;const left=a.slice(a.indexOf('-')+1).split('.').map(Number),right=b.slice(b.indexOf('-')+1).split('.').map(Number);for(let i=0;i<3;i++)if(left[i]!==right[i])return right[i]-left[i];return 0;});
 if(preferred)folders.unshift(preferred);
 for(const name of folders){const directory=childOf(root,path.join(root,name)),exe=path.join(directory,config.discordExecutable),resource=path.join(directory,'resources'),base=path.basename(name);if(fs.existsSync(exe)&&(fs.existsSync(path.join(resource,'app.asar'))||fs.existsSync(path.join(resource,'_app.asar'))))return {directory,exe,resource,version:base.slice(base.indexOf('-')+1)};}
 return undefined;
}
export async function installHost({root,channel,pin,fetch=globalThis.fetch,progress=()=>{}}){
 const existing=findHost(root,channel);if(existing)return existing;
 const config=channelInfo(channel),url=new URL(pin.url);if(url.protocol!=='https:'||url.hostname!==config.hostChannel+'.dl2.discordapp.net'||!url.pathname.includes('/'+pin.version+'/'))throw Error('Invalid official runtime pin');
 fs.mkdirSync(root,{recursive:true});const stage=childOf(root,path.join(root,'.setup-'+randomUUID())),version=childOf(root,path.join(root,'app-'+pin.version));fs.mkdirSync(stage,{recursive:true});
 try{
  progress({step:'download',percent:0});const response=await fetch(pin.url,{redirect:'error',signal:AbortSignal.timeout(240000)});if(!response.ok||!response.body)throw Error('تعذر تحميل محرك Discord الرسمي.');
  const setup=Buffer.allocUnsafe(pin.size),hash=createHash('sha256');let length=0;for await(const part of response.body){const chunk=Buffer.from(part);length+=chunk.length;if(length>pin.size)throw Error('Official runtime exceeded its pinned size');hash.update(chunk);chunk.copy(setup,length-chunk.length);progress({step:'download',percent:Math.round(length/pin.size*100)});}
  if(length!==pin.size||hash.digest('hex')!==pin.sha256)throw Error('Official runtime hash mismatch');progress({step:'extract',percent:100});
  const outer=zipEntries(embeddedSetupZip(setup),{maxBytes:300*1024*1024,maxEntries:20}),packageEntry=outer.find(e=>e.name===config.discordFolder+'-'+pin.version+'-full.nupkg'),updater=outer.find(e=>e.name==='Update.exe'),releases=outer.find(e=>e.name==='RELEASES');
  if(!packageEntry||!updater||!releases)throw Error('Official runtime payload is incomplete');
  const nupkg=packageEntry.read(),app=path.join(stage,'app');extractZipPrefix(nupkg,app,'lib/net45/');
  const exe=path.join(app,config.discordExecutable);if(!fs.existsSync(exe)||!fs.existsSync(path.join(app,'resources/app.asar')))throw Error('Official desktop files were not found');
  const packages=childOf(root,path.join(root,'packages'));fs.mkdirSync(packages,{recursive:true});fs.writeFileSync(path.join(packages,packageEntry.name),nupkg);fs.writeFileSync(path.join(packages,'RELEASES'),releases.read());fs.writeFileSync(path.join(root,'Update.exe'),updater.read());
  fs.renameSync(app,version);fs.writeFileSync(path.join(root,'artocord-runtime.json'),JSON.stringify({channel,hostVersion:pin.version,setupSha256:pin.sha256}));progress({step:'ready',percent:100});
  const result=findHost(root,channel);if(!result)throw Error('Official runtime installation did not complete');return result;
 }finally{if(fs.existsSync(stage))fs.rmSync(childOf(root,stage),{recursive:true,force:true});}
}
export function injectHost({root,host,coreArchive}){
 childOf(root,host.directory);const original=path.join(host.resource,'app.asar'),saved=path.join(host.resource,'_app.asar'),folder=path.join(host.resource,'app');
 if(!fs.existsSync(saved)){if(!fs.existsSync(original))throw Error('Original native app archive is missing');fs.renameSync(original,saved);}
 else if(fs.existsSync(original)){const backup=saved+'.previous-'+Date.now();fs.renameSync(saved,backup);try{fs.renameSync(original,saved);}catch(error){fs.renameSync(backup,saved);throw error;}}
 fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'package.json'),JSON.stringify({name:'artocord-native-entry',main:'index.js'}));
 const patcher=path.join(path.resolve(coreArchive),'patcher.js');fs.writeFileSync(path.join(folder,'index.js'),'// artocord native entry\nrequire('+JSON.stringify(patcher)+');\n');
 return host.exe;
}
export function hostLaunchArguments(root,channel){try{const file=path.join(root,'artocord-host-ready.json');if(fs.statSync(file).size<2000&&JSON.parse(fs.readFileSync(file,'utf8')).channel===channel)return [];}catch{}return ['--squirrel-firstrun'];}
// The vendor first-run switch is positional. Pin the profile in the early
// bootstrap, never add a Chromium path option before the Squirrel argument.
export function desktopLaunchArguments(root,channel,minimized=false,profile){
 const argv=hostLaunchArguments(root,channel);
 if(minimized)argv.push('--start-minimized');
 // Pass the same managed profile from process start, before Electron creates
 // its browser stores. The first-run Squirrel flag must remain first.
 if(profile!==undefined){
  if(!path.isAbsolute(profile)||path.basename(profile)!==channelInfo(channel).profile)throw Error('Wrong profile slot');
  argv.push('--user-data-dir='+profile);
 }
 return argv;
}

// A native rollback can occur on the splash screen before Discord's desktop
// core loads. Cover both upgrade and rollback in this managed channel only.
export function rememberRunningHost(root,channel,exe){
 const file=path.join(root,'artocord-managed-host.json'),name=path.basename(path.dirname(exe));
 if(!/^app-\d+\.\d+\.\d+$/.test(name)||path.resolve(exe)!==path.join(path.resolve(root),name,channelInfo(channel).discordExecutable))return;
 const data=JSON.stringify({channel,directory:name,version:name.slice(4)});
 if(fs.existsSync(file)&&fs.lstatSync(file).isFile()&&fs.statSync(file).size<512&&fs.readFileSync(file,'utf8')===data)return;
 const tmp=file+'.'+randomUUID();
 try{fs.writeFileSync(tmp,data,{flag:'wx'});fs.renameSync(tmp,file);}finally{try{fs.unlinkSync(tmp);}catch{}}
}
export function keepManagedLaunchers(root,channel,coreArchive){
 const info=channelInfo(channel),kept=[];
 for(const entry of fs.readdirSync(root,{withFileTypes:true})){
  if(!entry.isDirectory()||!/^app-\d+\.\d+\.\d+$/.test(entry.name))continue;
  const directory=path.join(root,entry.name),resource=path.join(directory,'resources'),exe=path.join(directory,info.discordExecutable);
  try{
   if(!fs.lstatSync(exe).isFile()||!fs.lstatSync(resource).isDirectory())continue;
   if(!['app.asar','_app.asar'].some(n=>fs.existsSync(path.join(resource,n))&&fs.lstatSync(path.join(resource,n)).isFile()))continue;
   const dir=path.join(resource,'app');
   if(fs.existsSync(dir)&&!fs.lstatSync(dir).isDirectory())continue;
   if(['package.json','index.js'].some(n=>fs.existsSync(path.join(dir,n))&&!fs.lstatSync(path.join(dir,n)).isFile()))continue;
   injectHost({root,host:{directory,resource,exe},coreArchive});kept.push(entry.name);
  }catch(e){if(e.code!=='ENOENT')console.error('kyvecord host handoff',entry.name,e.code);}
 }
 return kept;
}
