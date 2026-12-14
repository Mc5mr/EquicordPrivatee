/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import {createHash}from 'node:crypto';import {createRequire}from 'node:module';
const require=createRequire(path.resolve('native-tools/package.json')),asar=require('@electron/asar'),esbuild=require('esbuild'),ts=require('typescript');
const home=path.resolve('artocord'),out=path.resolve('native-build');fs.mkdirSync(out,{recursive:true});
const pins=JSON.parse(fs.readFileSync(path.join(home,'native/runtime-pins.json'),'utf8')),original=path.join(out,'original158.asar'),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
if(!fs.existsSync(original)){const r=await fetch(pins.nativeCore.url,{signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('Original 158 download failed');fs.writeFileSync(original,Buffer.from(await r.arrayBuffer()));}
if(hash(fs.readFileSync(original))!==pins.nativeCore.sha256)throw Error('Original 158 archive hash mismatch');
const base=path.join(out,'original-core');asar.extractAll(original,base);
const originalRenderer=fs.readFileSync(path.join(base,'renderer.js'),'utf8'),originalPatcher=fs.readFileSync(path.join(base,'patcher.js'),'utf8'),originalPreload=fs.readFileSync(path.join(base,'preload.js'),'utf8');
for(const source of [originalRenderer,originalPatcher,originalPreload])if(source.includes('BEGIN PRIVATE KEY'))throw Error('Unexpected private key in legacy client');
const program=ts.createSourceFile('renderer.js',originalRenderer,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),names=new Map();
function walk(node,fn){fn(node);ts.forEachChild(node,child=>walk(child,fn));}
const patcherAst=ts.createSourceFile('patcher.js',originalPatcher,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),schemeCalls=[],legacySchemes=[];
function literal(node){if(ts.isStringLiteralLike(node))return node.text;if(ts.isNumericLiteral(node))return Number(node.text);if(node.kind===ts.SyntaxKind.TrueKeyword)return true;if(node.kind===ts.SyntaxKind.FalseKeyword)return false;if(ts.isPrefixUnaryExpression(node)&&node.operator===ts.SyntaxKind.ExclamationToken)return !literal(node.operand);if(ts.isArrayLiteralExpression(node))return node.elements.map(literal);if(ts.isObjectLiteralExpression(node))return Object.fromEntries(node.properties.map(p=>{if(!ts.isPropertyAssignment(p))throw Error('Unexpected scheme configuration');return [p.name.getText(patcherAst).replace(/^["']|["']$/g,''),literal(p.initializer)];}));throw Error('Nonliteral legacy scheme registration: '+node.getText(patcherAst).slice(0,200));}
walk(patcherAst,node=>{if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='registerSchemesAsPrivileged'){const schemes=literal(node.arguments[0]);if(!Array.isArray(schemes))throw Error('Invalid native schemes');legacySchemes.push(...schemes);schemeCalls.push([node.getStart(patcherAst),node.end]);}});
let gatedPatcher=originalPatcher;for(const[start,end]of schemeCalls.sort((a,b)=>b[0]-a[0]))gatedPatcher=gatedPatcher.slice(0,start)+'void 0'+gatedPatcher.slice(end);
console.log('ARTOCORD_NATIVE_SCHEMES',JSON.stringify(legacySchemes));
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
  if(name&&!/^(Mc5mrVoiceCards|VoiceCards)$/.test(name))catalog.push({name,folder:folder.text,userPlugin:!!user&&['!0','true'].includes(user.getText(program))});
 }
});
const actual=[...new Map(catalog.map(value=>[value.name,value])).values()];if(actual.length<300){console.log('NATIVE_METADATA_DIAGNOSTIC',JSON.stringify({names:names.size,actual:actual.length,unresolved:unresolved.slice(0,10),examples:[...originalRenderer.matchAll(/.{0,80}folderName.{0,180}/g)].slice(0,4).map(v=>v[0])}));throw Error('Original plugin metadata could not be enumerated');}
fs.writeFileSync(path.join(out,'plugin-catalog.json'),JSON.stringify({baseVersion:158,version:pins.version,plugins:actual,total:actual.length,userPlugins:actual.filter(p=>p.userPlugin).length,unresolvedMetadata:unresolved},null,2));
const addition=await esbuild.build({entryPoints:[path.join(home,'native/renderer-addon.tsx')],bundle:true,write:false,format:'iife',platform:'browser',target:'es2022',minify:true,legalComments:'inline'});
const marker='qIe();pIe();Q4("Init");';if(originalRenderer.split(marker).length!==2)throw Error('158 initialization marker changed');
const renderer=originalRenderer.replace(marker,()=>addition.outputFiles[0].text+'\n'+marker);new vm.Script(renderer);
for(const channel of ['stable','second']){
 const core=path.join(out,channel,'core');fs.mkdirSync(path.dirname(core),{recursive:true});fs.cpSync(base,core,{recursive:true});
 fs.rmSync(path.join(core,'mc5mr-voice-cards.wasm'),{force:true});const voiceCards=path.join(core,'third-party/VoiceCards');if(fs.existsSync(voiceCards))fs.rmSync(voiceCards,{recursive:true,force:true});
 fs.writeFileSync(path.join(core,'renderer.js'),renderer);fs.appendFileSync(path.join(core,'renderer.css'),'\n'+fs.readFileSync(path.join(home,'native/renderer.css'),'utf8'));
 const bridge=fs.readFileSync(path.join(home,'native/renderer-bridge.cjs'),'utf8');const preload='"use strict";\n'+bridge+'\n'+originalPreload+'\n__acBridge.exposeInMainWorld=__acExpose;\n';new vm.Script(preload);fs.writeFileSync(path.join(core,'preload.js'),preload);
 const owned=path.join(core,'artocord');fs.mkdirSync(owned,{recursive:true});fs.cpSync(path.join(home,'assets'),path.join(owned,'static'),{recursive:true});fs.copyFileSync(path.join(home,'native/preload.cjs'),path.join(owned,'artocordPreload.js'));
 fs.writeFileSync(path.join(owned,'plugins.json'),JSON.stringify(actual.map(p=>p.name)));fs.writeFileSync(path.join(owned,'channel.json'),JSON.stringify({channel,version:pins.version}));
 fs.writeFileSync(path.join(owned,'native-schemes.json'),JSON.stringify(legacySchemes));
 for(const [source,file]of [['bootstrap.mjs','bootstrap.cjs'],['runtime.mjs','runtime.cjs']])await esbuild.build({entryPoints:[path.join(home,'native',source)],outfile:path.join(owned,file),bundle:true,platform:'node',format:'cjs',target:'node22',external:['electron','electron/renderer'],legalComments:'inline'});
 const wrapper='"use strict";\nrequire("./artocord/bootstrap.cjs").startNative({coreDirectory:__dirname,...require("./artocord/channel.json"),startOriginal:()=>{\n'+originalPatcher+'\n}});\n';new vm.Script(wrapper);fs.writeFileSync(path.join(core,'patcher.js'),wrapper);
 const target=path.join(out,channel,'desktop.asar');await asar.createPackage(core,target);
 fs.writeFileSync(path.join(out,channel,'native-core-verification.json'),JSON.stringify({channel,version:pins.version,baseVersion:158,baseSha256:pins.nativeCore.sha256,sha256:hash(fs.readFileSync(target)),voiceCardRegistered:false,voiceCardWasmIncluded:false,originalPlugins:actual.length,originalUserPlugins:actual.filter(p=>p.userPlugin).length},null,2));
 console.log('ARTOCORD_NATIVE_CORE_PREPARED',channel,actual.length,actual.filter(p=>p.userPlugin).length,hash(fs.readFileSync(target)));
}
