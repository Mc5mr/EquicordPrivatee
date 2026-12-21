/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import {createHash}from 'node:crypto';import {createRequire}from 'node:module';
const require=createRequire(path.resolve('native-tools/package.json')),asar=require('@electron/asar'),esbuild=require('esbuild'),ts=require('typescript');
const home=path.resolve('artocord'),out=path.resolve('native-build');fs.mkdirSync(out,{recursive:true});
const pins=JSON.parse(fs.readFileSync(path.join(home,'native/runtime-pins.json'),'utf8')),original=path.join(out,'original158.asar'),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
if(!fs.existsSync(original)){const r=await fetch(pins.nativeCore.url,{signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('Original 158 download failed');fs.writeFileSync(original,Buffer.from(await r.arrayBuffer()));}
if(hash(fs.readFileSync(original))!==pins.nativeCore.sha256)throw Error('Original 158 archive hash mismatch');
import {pack} from "./purify-pack.mjs";
const base=path.join(out,'original-core');asar.extractAll(original,base);
const audioBundle=pack(base);
import {fixRenderer} from "./equicord-compat.mjs";
import {isRetiredPlugin} from './retired-plugins.mjs';
import {limitObserverWork} from "./observer-work.mjs";
function removeLegacyCount(text){
 const from=text.indexOf('if(e.userId==="523157034141745153"){let s=Object.values(yt)');
 const to=text.indexOf('let r=hu.getDonorBadges',from);
 if(from<0||to<from||!text.slice(from,to).includes("mc5mr_plugin_count"))throw Error("Unexpected legacy badge");
 let out=text.slice(0,from)+text.slice(to);
 const change=(a,b)=>{if(out.split(a).length!==2)throw Error('Unexpected UI marker '+a);out=out.replace(a,b);};
 change('jxr=[E.Mc5mr]','jxr=[E.Mc5mr,{name:"6mr_.",id:335996659546980352n}]');
 change('"نسخة Mc5mr"','"KyveCord"');
 change('label:"vint store"','label:"kyve store"');
 return out.replaceAll('vc-vint-menu-group','vc-kyve-menu-group').replace(/(\.vc-kyve-menu-group[^{}]+\{)[^}]+\}/,'$1font-size:12px!important;font-weight:400!important;color:var(--text-muted)!important;opacity:.76;}');
}
const originalRenderer=removeLegacyCount(limitObserverWork(fixRenderer(fs.readFileSync(path.join(base,'renderer.js'),'utf8')))),originalPatcher=fs.readFileSync(path.join(base,'patcher.js'),'utf8'),originalPreload=fs.readFileSync(path.join(base,'preload.js'),'utf8');
for(const source of [originalRenderer,originalPatcher,originalPreload])if(source.includes('BEGIN PRIVATE KEY'))throw Error('Unexpected private key in legacy client');
const program=ts.createSourceFile('renderer.js',originalRenderer,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),names=new Map();
function walk(node,fn){fn(node);ts.forEachChild(node,child=>walk(child,fn));}
const patcherAst=ts.createSourceFile('patcher.js',originalPatcher,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),profileAssignments=[];
walk(patcherAst,node=>{if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&node.left.getText(patcherAst).replace(/\s/g,'')==='process.env.DATA_DIR')profileAssignments.push([node.right.getStart(patcherAst),node.right.end]);});
if(!profileAssignments.length)throw Error('Original native data-directory binding was not found');
let gatedPatcher=originalPatcher;for(const[start,end]of profileAssignments.sort((a,b)=>b[0]-a[0]))gatedPatcher=gatedPatcher.slice(0,start)+'globalThis.__ARTOCORD_NATIVE.profileDirectory'+gatedPatcher.slice(end);
console.log('ARTOCORD_NATIVE_PROFILE_BINDINGS',profileAssignments.length);
function namedObject(node){if(!ts.isObjectLiteralExpression(node))return;const props=new Map(node.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.getText(program).replace(/^["']|["']$/g,''),p.initializer]));if(!props.has('description')||!props.has('name')||!ts.isStringLiteralLike(props.get('name')))return;return props.get('name').text;}
walk(program,node=>{if(!ts.isVariableDeclaration(node)||!ts.isIdentifier(node.name)||!node.initializer)return;let found;walk(node.initializer,child=>{found??=namedObject(child);});if(found)names.set(node.name.text,found);});
walk(program,node=>{if(!ts.isBinaryExpression(node)||node.operatorToken.kind!==ts.SyntaxKind.EqualsToken||!ts.isIdentifier(node.left))return;let found;walk(node.right,child=>{found??=namedObject(child);});if(found)names.set(node.left.text,found);});
const catalog=[],unresolved=[];
walk(program,node=>{
 if(!ts.isObjectLiteralExpression(node))return;
 for(const prop of node.properties){if(!ts.isPropertyAssignment(prop)||!ts.isObjectLiteralExpression(prop.initializer))continue;
  const fields=new Map(prop.initializer.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.getText(program).replace(/^["']|["']$/g,''),p.initializer]));
  const folder=fields.get('folderName'),user=fields.get('userPlugin');if(!folder||!ts.isStringLiteralLike(folder))continue;
  let name;if(ts.isComputedPropertyName(prop.name)&&ts.isPropertyAccessExpression(prop.name.expression)){name=names.get(prop.name.expression.expression.getText(program));if(!name)unresolved.push(prop.name.getText(program));}else name=prop.name.getText(program).replace(/^["']|["']$/g,'');
  if(name&&!isRetiredPlugin(name))catalog.push({name,folder:folder.text,userPlugin:!!user&&['!0','true'].includes(user.getText(program))});
 }
});

const actual=[...new Map(catalog.map(value=>[value.name,value])).values()];if(actual.length<300){console.log('NATIVE_METADATA_DIAGNOSTIC',JSON.stringify({names:names.size,actual:actual.length,unresolved:unresolved.slice(0,10),examples:[...originalRenderer.matchAll(/.{0,80}folderName.{0,180}/g)].slice(0,4).map(v=>v[0])}));throw Error('Original plugin metadata could not be enumerated');}
fs.writeFileSync(path.join(out,'plugin-catalog.json'),JSON.stringify({baseVersion:158,version:pins.version,plugins:actual,total:actual.length,userPlugins:actual.filter(p=>p.userPlugin).length,unresolvedMetadata:unresolved},null,2));
import {hostBridge} from './import-host.mjs';
for(const [rel,digest] of Object.entries(JSON.parse(fs.readFileSync(path.join(home,'native/checksums.json'))))){
 if(hash(fs.readFileSync(path.join(home,'native/incoming',rel)))!==digest)throw Error('Source changed: '+rel);
}
const addition=await esbuild.build({jsxFactory:'__kyveH',jsxFragment:'__kyveFragment',entryPoints:[path.join(home,'native/renderer-addon.tsx')],bundle:true,write:false,outfile:'kyve-addon.js',sourcemap:'external',plugins:[hostBridge,{name:'css-separate',setup(build){build.onLoad({filter:/style\.css$/},()=>({contents:'',loader:'js'}));}}],format:'iife',platform:'browser',target:'es2022',minify:true,legalComments:'inline'});
const marker='qIe();pIe();Q4("Init");';if(originalRenderer.split(marker).length!==2)throw Error('158 initialization marker changed');
import {rendererMap} from './renderer-map.mjs';
const addon='(()=>{const __kyveH=(...a)=>e1n.Webpack.Common.React.createElement(...a),__kyveFragment=Symbol.for("react.fragment");'+addition.outputFiles.find(o=>o.path.endsWith('.js')).text+'})();';
const addonMap=JSON.parse(addition.outputFiles.find(o=>o.path.endsWith('.js.map')).text);
const renderer=originalRenderer.replace(marker,()=>addon+'\n'+marker);new vm.Script(renderer);
const offsets=rendererMap({ts,program,source:originalRenderer,rendered:renderer,namedObject,plugins:actual,marker,addon,addonMap});
console.log('KYVECORD_SAMPLING_RANGES',offsets.ranges.length);
for(const channel of ['stable','second']){
 const core=path.join(out,channel,'core');fs.mkdirSync(path.dirname(core),{recursive:true});fs.rmSync(core,{recursive:true,force:true});fs.cpSync(base,core,{recursive:true});
 // Strip the legacy bundled voice installer and embedded user preferences.
 for(const relative of ['tools/ProdHallowStereo','settings/settings.json','settings/native-settings.json'])
  fs.rmSync(path.join(core,relative),{recursive:true,force:true});
 fs.rmSync(path.join(core,'mc5mr-voice-cards.wasm'),{force:true});const voiceCards=path.join(core,'third-party/VoiceCards');if(fs.existsSync(voiceCards))fs.rmSync(voiceCards,{recursive:true,force:true});
 fs.writeFileSync(path.join(core,'renderer.js'),renderer+'\n//# sourceURL=kyvecord-plugins.js\n');fs.appendFileSync(path.join(core,'renderer.css'),'\n'+fs.readFileSync(path.join(home,'native/renderer.css'),'utf8'));
 const bridge=fs.readFileSync(path.join(home,'native/renderer-bridge.cjs'),'utf8');const preload='"use strict";\n'+bridge+'\n'+originalPreload+'\n__acBridge.exposeInMainWorld=__acExpose;\n';new vm.Script(preload);fs.writeFileSync(path.join(core,'preload.js'),preload);
 const owned=path.join(core,'artocord');fs.mkdirSync(owned,{recursive:true});fs.cpSync(path.join(home,'assets'),path.join(owned,'static'),{recursive:true});fs.copyFileSync(path.join(home,'native/preload.cjs'),path.join(owned,'artocordPreload.js'));
 fs.writeFileSync(path.join(owned,'PURIFY.zip'),audioBundle.archive);
 fs.writeFileSync(path.join(owned,'PURIFY.json'),JSON.stringify(audioBundle.meta));
 const ico=fs.readFileSync(path.join(home,'native/icons',channel+'.ico'));
 const png=ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14));
 if(png.readUInt32BE(0)!==0x89504e47||png.readUInt32BE(16)!==256)throw Error('Invalid channel icon');
 fs.writeFileSync(path.join(owned,'static','icon.ico'),ico);
 fs.writeFileSync(path.join(owned,'static','icon.png'),png);
 for(const brand of ['stable','second']){
  const icon=fs.readFileSync(path.join(home,'native/icons',brand+'.ico'));
  fs.writeFileSync(path.join(owned,'static',brand+'.png'),icon.subarray(icon.readUInt32LE(18),icon.readUInt32LE(18)+icon.readUInt32LE(14)));
 }
 fs.writeFileSync(path.join(owned,'plugin-offsets.json'),JSON.stringify(offsets));
 fs.writeFileSync(path.join(owned,'plugins.json'),JSON.stringify(actual.map(p=>p.name)));fs.writeFileSync(path.join(owned,'channel.json'),JSON.stringify({channel,version:pins.version}));
 
 for(const [source,file]of [['bootstrap.mjs','bootstrap.cjs'],['runtime.mjs','runtime.cjs']])await esbuild.build({entryPoints:[path.join(home,'native',source)],outfile:path.join(owned,file),bundle:true,platform:'node',format:'cjs',target:'node22',external:['electron','electron/renderer'],legalComments:'inline'});
 await esbuild.build({entryPoints:[path.join(home,'native/legacy/prod-stereo.native.ts')],outfile:path.join(core,'prod-stereo.cjs'),bundle:true,platform:'node',format:'cjs',target:'node22',external:['electron'],legalComments:'inline',plugins:[{name:'native-profile-settings',setup(build){build.onResolve({filter:/^@main\/utils\/constants$/},()=>({path:'profile',namespace:'artocord-profile'}));build.onLoad({filter:/.*/,namespace:'artocord-profile'},()=>({contents:'export const DATA_DIR=globalThis.__ARTOCORD_NATIVE.profileDirectory;',loader:'js'}));}}]});
 const wrapper='"use strict";\nrequire("./artocord/bootstrap.cjs").startNative({coreDirectory:__dirname,...require("./artocord/channel.json"),startOriginal:()=>{\n'+gatedPatcher+'\n}});\n';new vm.Script(wrapper);fs.writeFileSync(path.join(core,'patcher.js'),wrapper);
 const target=path.join(out,channel,'desktop.asar');await asar.createPackage(core,target);
 fs.writeFileSync(path.join(out,channel,'native-core-verification.json'),JSON.stringify({channel,version:pins.version,baseVersion:158,baseSha256:pins.nativeCore.sha256,sha256:hash(fs.readFileSync(target)),voiceCardRegistered:false,voiceCardWasmIncluded:false,enumeratedMetadata:actual.length,enumeratedUserMetadata:actual.filter(p=>p.userPlugin).length},null,2));
 console.log('ARTOCORD_NATIVE_CORE_PREPARED',channel,actual.length,actual.filter(p=>p.userPlugin).length,hash(fs.readFileSync(target)));
}
