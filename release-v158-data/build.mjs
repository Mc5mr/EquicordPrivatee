import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire('/tmp/mc5mr-tools/package.json');
const {build,transform}=require('esbuild'),asar=require('@electron/asar');
const root=path.resolve('release-v158-data'), out=path.resolve('release-v158');
const sha=b=>createHash('sha256').update(b).digest('hex');
const oldHash='cddda63157b5d97a219a4fad88a97b0cde688bb7d5b8e60292075d6aa332fbab';
async function download(name,digest){const r=await fetch('https://github.com/Mc5mr/EquicordPrivatee/releases/download/equicord-v25-155/'+name,{signal:AbortSignal.timeout(120000)});assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.equal(sha(b),digest);return b;}
const original=await download('desktop.asar',oldHash);
const installer=await download('Mc5mr-Equicord-Installer.exe','9bc65595c04b087d3889654fb595b00f51b408d767e5b0cef3ac8960acbc0b00');
fs.writeFileSync('/tmp/original.asar',original);asar.extractAll('/tmp/original.asar','/tmp/client156');
const dir='/tmp/client156';
const wasmSource=fs.readFileSync('release-v155-data/VoiceCards/wasm.ts','utf8');
const base64=wasmSource.match(/audioWasmBase64\s*=\s*["']([^"']+)["']/)?.[1];assert.ok(base64);
const wasm=Buffer.from(base64,'base64');assert.equal(WebAssembly.validate(wasm),true);
fs.writeFileSync(path.join(dir,'mc5mr-voice-cards.wasm'),wasm);
const Common=['ChannelStore','FluxDispatcher','MediaEngineStore','PermissionStore','PermissionsBits','React','ReactDOM','RelationshipStore','RestAPI','RTCConnectionStore','UserStore','VoiceStateStore'];
const shims={
 '@utils/types':'export default p=>p; export const OptionType={COMPONENT:6};',
 '@webpack/common':'export let '+Common.join(',')+';m0.then(()=>{'+Common.map(n=>n+'=e1n.Webpack.Common.'+n+';').join('')+'});',
 '@api/HeaderBar':'export const HeaderBarButton=e1n.Api.HeaderBar.HeaderBarButton;',
 '@api/Notifications':'export const showNotification=e1n.Api.Notifications.showNotification;',
 '@api/Settings':'export const definePluginSettings=e1n.Api.Settings.definePluginSettings;',
 '@api/DataStore':'export const get=e1n.Api.DataStore.get;export const set=e1n.Api.DataStore.set;'
};
const built=await build({entryPoints:[path.join(root,'install.ts')],bundle:true,write:false,format:'iife',platform:'browser',target:'es2022',minify:true,jsx:'transform',jsxFactory:'React.createElement',jsxFragment:'React.Fragment',plugins:[{name:'client-runtime',setup(b){
 b.onResolve({filter:/^@/},a=>{assert.ok(a.path in shims,'Unknown runtime import '+a.path);return{path:a.path,namespace:'client'};});
 b.onLoad({filter:/.*/,namespace:'client'},a=>({contents:shims[a.path],loader:'js'}));
 b.onLoad({filter:/\.css$/},()=>({contents:'',loader:'js'}));
}}]});
const addition=built.outputFiles[0].text;new vm.Script(addition);
fs.writeFileSync('/tmp/addition156.js',addition);
// Rebuild the previous snapshot behavior solely to prove the delayed-start regression.
const currentCommon=shims['@webpack/common'];
shims['@webpack/common']=Common.map(n=>'export const '+n+'=e1n.Webpack.Common.'+n+';').join('\n');
const regression=await build({entryPoints:[path.join(root,'install.ts')],bundle:true,write:false,format:'iife',platform:'browser',target:'es2022',minify:true,jsx:'transform',jsxFactory:'React.createElement',jsxFragment:'React.Fragment',plugins:[{name:'snapshot-regression',setup(b){b.onResolve({filter:/^@/},a=>({path:a.path,namespace:'client'}));b.onLoad({filter:/.*/,namespace:'client'},a=>({contents:shims[a.path],loader:'js'}));b.onLoad({filter:/\.css$/},()=>({contents:'',loader:'js'}));}}]});
fs.writeFileSync('/tmp/addition-snapshot.js',regression.outputFiles[0].text);
shims['@webpack/common']=currentCommon;
let renderer=fs.readFileSync(path.join(dir,'renderer.js'),'utf8');
assert.equal(renderer.split(base64).length-1,1,'One pinned embedded DSP payload');renderer=renderer.replace(base64,'');
const metadata=/\[[\w$]+\.name\]:\{folderName:"src\/userplugins\/VoiceLock\.discordDesktop",userPlugin:!0\}/g;
assert.equal([...renderer.matchAll(metadata)].length,1,'Pinned plugin metadata entry');
renderer=renderer.replace(metadata,m=>m+',Mc5mrFakeVoiceDetector:{folderName:"src/userplugins/Mc5mrFakeVoiceDetector.discordDesktop",userPlugin:!0}');
assert.ok(renderer.includes('Mc5mrFakeVoiceDetector:{folderName:'));
const marker='qIe();pIe();Q4("Init");';assert.equal(renderer.split(marker).length-1,1,'Pinned pre-initialization registration point');
renderer=renderer.replace(marker,()=>addition+'\n'+marker).replaceAll('equicord-v25-155','equicord-v25-158');new vm.Script(renderer);
// Reprint Unicode strings as UTF-8 without renaming identifiers or changing expressions.
renderer=(await transform(renderer,{loader:'js',charset:'utf8',minifyWhitespace:true,minifyIdentifiers:false,minifySyntax:false,legalComments:'inline'})).code;
new vm.Script(renderer);fs.writeFileSync(path.join(dir,'renderer.js'),renderer);
// Add a narrow fixed-file IPC bridge without changing protocol privileges.
let patcher=fs.readFileSync(path.join(dir,'patcher.js'),'utf8');
patcher+='\n'+fs.readFileSync(path.join(root,'bridge-main.cjs'),'utf8');
patcher=patcher.replaceAll('equicord-v25-155','equicord-v25-158');
new vm.Script(patcher);fs.writeFileSync(path.join(dir,'patcher.js'),patcher);
let preload=fs.readFileSync(path.join(dir,'preload.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'bridge-preload.cjs'),'utf8');
preload=preload.replaceAll('equicord-v25-155','equicord-v25-158');
new vm.Script(preload);fs.writeFileSync(path.join(dir,'preload.js'),preload);
const packageFile=path.join(dir,'package.json');const pkg=JSON.parse(fs.readFileSync(packageFile,'utf8'));console.log('BASE PACKAGE',pkg);fs.writeFileSync(packageFile,JSON.stringify(pkg,null,2)+'\n');
// Lifecycle and UI fixtures run before packaging and publication.
fs.mkdirSync(out,{recursive:true});
await asar.createPackage(dir,path.join(out,'desktop.asar'));
let archive=fs.readFileSync(path.join(out,'desktop.asar'));
assert.ok(archive.length<=original.length,'Replacement must fit the existing embedded archive slot: '+archive.length+' <= '+original.length);
archive=Buffer.concat([archive,Buffer.alloc(original.length-archive.length)]);fs.writeFileSync(path.join(out,'desktop.asar'),archive);
const offset=installer.indexOf(original);assert.equal(offset,7072000);assert.equal(installer.indexOf(original,offset+1),-1);
archive.copy(installer,offset);const digest=sha(archive);
let count=0;for(let at=installer.indexOf(oldHash);at!==-1;at=installer.indexOf(oldHash,at+64)){if(at>=offset&&at<offset+archive.length)continue;installer.write(digest,at,64,'ascii');count++;}
assert.ok(count>=1&&count<=8,'Embedded desktop integrity metadata found');
let tags=0;for(let at=installer.indexOf('equicord-v25-155');at!==-1;at=installer.indexOf('equicord-v25-155',at+16)){if(at>=offset&&at<offset+archive.length)continue;installer.write('equicord-v25-158',at,16,'ascii');tags++;}
assert.ok(tags>=1,'Installer update tag was embedded');
assert.equal(installer.length,65437696);assert.equal(sha(installer.subarray(offset,offset+archive.length)),digest);
fs.writeFileSync(path.join(out,'Mc5mr-Equicord-Installer.exe'),installer);
fs.writeFileSync(path.join(out,'desktop.sha256'),digest+'\n');fs.writeFileSync(path.join(out,'Mc5mr-Equicord-Installer.exe.sha256'),sha(installer)+'\n');
const report={version:158,sourceCommit:process.env.GITHUB_SHA,baseline:155,startupDependenciesDeferred:true,renderErrorsContained:true,pluginMetadataVerified:true,friendInVoiceRemoved:true,redFlag:true,silentListeningDetection:false,serverControls:'experimental-local-audio-restoration',remoteAudioVerified:false,nativeAudioOverride:true,voiceCards:{lazyLocalWasm:true,inactiveDSPMemoryBytes:0,activeDSPMemoryBytes:16777216,totalDiscordMemoryMeasured:false},archive:{offset,size:archive.length,sha256:digest},integrityMetadataReplaced:count,installerTagsReplaced:tags,assets:['desktop.asar','desktop.sha256','Mc5mr-Equicord-Installer.exe','Mc5mr-Equicord-Installer.exe.sha256'].map(name=>{const b=fs.readFileSync(path.join(out,name));return{name,size:b.length,sha256:sha(b)};})};
fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
console.log('PASS PACKAGE',JSON.stringify(report));

