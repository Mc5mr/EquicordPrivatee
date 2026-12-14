/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';
const forbidden=/token|password|secret|api.?key|webhook|authorization|cookie|session/i;
function clean(value,depth=0){if(depth>15)return undefined;if(Array.isArray(value))return value.slice(0,1000).map(v=>clean(v,depth+1));if(value&&typeof value==='object'){const output=Object.create(null);for(const[k,v]of Object.entries(value))if(!['__proto__','prototype','constructor'].includes(k)&&!forbidden.test(k))output[k]=clean(v,depth+1);return output;}return typeof value==='string'?value.slice(0,100000):value;}
function regular(file,limit=2*1024*1024){try{const s=fs.lstatSync(file);return s.isFile()&&!s.isSymbolicLink()&&s.size<=limit;}catch{return false;}}
export function restoreNativeSettings({appData,target,channel,pluginNames}){
 const file=path.join(target,'settings/settings.json');if(fs.existsSync(file))return {skipped:true};
 const candidates=channel==='second'?['artocord-desktop','Equicord','artocord','Vencord','Equibop','Vesktop']:['Equicord','artocord','Vencord','Equibop','Vesktop'];
 const source=candidates.map(name=>({name,directory:path.join(appData,name),file:path.join(appData,name,'settings/settings.json')})).find(value=>regular(value.file));
 if(!source)return {skipped:true};
 const raw=JSON.parse(fs.readFileSync(source.file,'utf8'));if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid original settings');const value=clean(raw);value.plugins=Object.create(null);
 for(const[name,settings]of Object.entries(raw.plugins??{}))if(!['__proto__','prototype','constructor'].includes(name)&&!/^Mc5mrVoiceCards$|^VoiceCards$/i.test(name)&&settings&&typeof settings==='object'&&!Array.isArray(settings))value.plugins[name]=clean(settings);
 if(value.plugins.ProdHallowStereo)value.plugins.ProdHallowStereo.clientId='artocord';
 value.autoUpdate=false;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value,null,2),{flag:'wx',mode:0o600});
 const nativeSource=path.join(source.directory,'settings/native-settings.json'),nativeTarget=path.join(target,'settings/native-settings.json');if(regular(nativeSource)&&!fs.existsSync(nativeTarget))try{fs.writeFileSync(nativeTarget,JSON.stringify(clean(JSON.parse(fs.readFileSync(nativeSource,'utf8')))),{flag:'wx',mode:0o600});}catch{}
 const quick=path.join(source.directory,'settings/quickCss.css'),dest=path.join(target,'settings/quickCss.css');if(regular(quick,1024*1024)&&!fs.existsSync(dest))fs.copyFileSync(quick,dest,fs.constants.COPYFILE_EXCL);
 let bytes=0;const themes=path.join(source.directory,'themes');try{if(!fs.lstatSync(themes).isSymbolicLink())for(const name of fs.readdirSync(themes).filter(n=>n.endsWith('.css')).slice(0,50)){const from=path.join(themes,name);if(!regular(from,1024*1024))continue;bytes+=fs.statSync(from).size;if(bytes>10*1024*1024)break;const to=path.join(target,'themes',name);fs.mkdirSync(path.dirname(to),{recursive:true});if(!fs.existsSync(to))fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);}}catch{}
 const report={version:162,source:source.name,plugins:Object.keys(value.plugins).length};fs.writeFileSync(path.join(target,'native-settings-restored.json'),JSON.stringify(report));return report;
}
