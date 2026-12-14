/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire}from 'node:module';
const core=path.resolve(process.argv[2]??'client'),out=path.resolve(process.argv[3]??'artocord/plugin-catalog.json');
const ts=createRequire(path.join(core,'package.json'))('typescript');
function pluginIdentity(source,file){const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);let name;function visit(node){if(ts.isExportAssignment(node)&&ts.isCallExpression(node.expression)&&node.expression.arguments[0]&&ts.isStringLiteralLike(node.expression.arguments[0]))name=node.expression.arguments[0].text;if(ts.isCallExpression(node)&&node.expression.getText(ast)==='definePlugin'&&node.arguments[0]&&ts.isObjectLiteralExpression(node.arguments[0])){const prop=node.arguments[0].properties.find(p=>p.name?.text==='name');if(prop&&ts.isPropertyAssignment(prop)&&ts.isStringLiteralLike(prop.initializer))name=prop.initializer.text;}if(!name)ts.forEachChild(node,visit);}visit(ast);return name;}
const candidates=['equibop','vesktop','desktop'].map(dir=>path.join(core,'dist',dir,'renderer.js.map'));
const map=JSON.parse(fs.readFileSync(candidates.find(file=>fs.existsSync(file)),'utf8'));
const i=map.sources.findIndex(source=>source.includes('import-plugins:~plugins'));assert.ok(i>=0,'Bundled plugin registry source missing');
const registry=map.sourcesContent[i],plugins=[];
for(const match of registry.matchAll(/\[(\w+)\.name\]\s*:\s*(\{[^\n]*?\})\s*,/g)){
 let meta;try{meta=JSON.parse(match[2]);}catch{continue;}if(!meta.folderName)continue;
 const folder=path.join(core,meta.folderName),file=[folder,folder+'.ts',folder+'.tsx',path.join(folder,'index.ts'),path.join(folder,'index.tsx')].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
 assert.ok(file,'Plugin source missing: '+meta.folderName);
 const source=fs.readFileSync(file,'utf8'),name=pluginIdentity(source,file);
 assert.ok(name,'Plugin identity missing: '+meta.folderName);plugins.push({name,folder:meta.folderName,userPlugin:!!meta.userPlugin});
}
assert.ok(plugins.length>600,'Restored plugin registry unexpectedly incomplete');
const seen=new Set(),duplicates=[];for(const plugin of plugins){if(seen.has(plugin.name))duplicates.push(plugin.name);seen.add(plugin.name);}
const report={version:'161.0.0',total:plugins.length,userPlugins:plugins.filter(x=>x.userPlugin).length,stockPlugins:plugins.filter(x=>!x.userPlugin).length,duplicates:[...new Set(duplicates)],plugins:plugins.sort((a,b)=>a.name.localeCompare(b.name))};
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2));
const compatible=path.join(core,'../desktop/static/artocord/compatible-plugins.json');fs.writeFileSync(compatible,JSON.stringify([...new Set(plugins.map(x=>x.name))]));
console.log('ARTOCORD_PLUGIN_CATALOG',JSON.stringify({total:report.total,userPlugins:report.userPlugins,stockPlugins:report.stockPlugins,duplicates:report.duplicates}));
assert.equal(duplicates.length,0,'Duplicate plugin identities would silently overwrite another plugin');
