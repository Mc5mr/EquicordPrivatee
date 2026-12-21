// SPDX-License-Identifier: GPL-3.0-or-later
export function registerImports(sources:readonly (readonly [string,()=>any])[],__acPlugins:any,ei:any,__registered188:string[]){
for(const [key,load] of sources){
 try{
  const upstream=load();
  if(!upstream||!(upstream.name===key||(key==='Follow Users (Follow-User)'&&upstream.name==='Follow Users')))throw Error('Invalid source name');
  const team=[{name:'Mc5mr',id:523157034141745153n},{name:'6mr_.',id:335996659546980352n}];
  const authors=[...team,...(upstream.authors||[]).filter((a:any)=>a&&!team.some(t=>String(t.id)===String(a.id)))];
  const plugin={...upstream,name:key,authors,enabledByDefault:false};
  __acPlugins[key]=plugin;
  ei[key]={folderName:'src/userplugins/'+key,userPlugin:true};
  __registered188.push(key);
 }catch(error){console.error('KyveCord import',key,error);}
}
}
