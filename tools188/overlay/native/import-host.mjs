import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base=path.dirname(fileURLToPath(import.meta.url));
export const hostBridge={name:"kyve-import",setup(build){
 build.onResolve({filter:/^(?:@|react$|events$)/},({path:id,importer})=>{
  const name=id.split('/').pop();
  if(id==='events')return {path:path.join(base,'vendor188/events.js')};
  if(['types','debounce','esharqLateClasses','esharqI18n'].includes(name))return {path:path.join(base,'vendor188',name+'.ts')};
  // Both follow variants target an older client where FollowUser was not a separate live plugin.
  if(id==='@api/Settings'&&/[/\\]Follow(?:Users|-User)[/\\]/.test(importer))id='follow-settings';
  if(id==='@api/PluginManager'&&importer.includes('/Follow-User/'))id='legacy-follow';
  return {path:id,namespace:"kyve-host"};
 });
 build.onLoad({filter:/.*/,namespace:'kyve-host'},({path:id})=>{
  if(id==='follow-settings')return {contents:'module.exports={...e1n.Api.Settings,migratePluginSettings:(key,from)=>from==="FollowUser"?undefined:e1n.Api.Settings.migratePluginSettings(key,from)}'};
  if(id==='legacy-follow')return {contents:'module.exports={...e1n.Plugins,plugins:new Proxy(e1n.Plugins.plugins,{get:(t,k)=>t[k==="Follow Users"?"Follow Users (Follow-User)":k]})}'};
  if(id==='@shared/vencordUserAgent')return {contents:'export const gitHash="kyvecord-188";'};
  if(id==='@components/ErrorBoundary')return {contents:'module.exports=e1n.Components.ErrorBoundary'};
  const source=id==='react'?'e1n.Webpack.Common.React':id==='@webpack'?'e1n.Webpack':id==='@webpack/common'?'e1n.Webpack.Common':id==='@api/index'?'e1n.Api':id.startsWith('@api/')?'e1n.Api.'+id.slice(5):id.startsWith('@components/')?'e1n.Components':id.startsWith('@utils/')?'e1n.Util':null;
  if(!source)throw Error("Missing host "+id);
  return {contents:'module.exports='+source};
 });
 build.onResolve({filter:/\.css(?:\?managed)?$/},a=>({path:path.resolve(a.resolveDir,a.path),namespace:'kyve-style'}));
 build.onLoad({filter:/.*/,namespace:'kyve-style'},a=>{
  const file=a.path.split('?')[0],key='src/userplugins/'+path.relative(path.join(base,'incoming'),file).split(path.sep).join('/');
  const css=fs.readFileSync(file,'utf8');
  return {contents:'const key='+JSON.stringify(key)+';window.VencordStyles.set(key,{name:key,source:'+JSON.stringify(css)+',classNames:{},dom:null});'+(a.path.endsWith('?managed')?'':'e1n.Api.Styles.enableStyle(key);')+'export default key;'};
 });
}};
