/* SPDX-License-Identifier: GPL-3.0-or-later */
// Map only known plugin definitions (or the single-module factory owning
// one definition) to offsets in the exact JS V8 sees. Do this at build time.
import {SourceMap} from "node:module";
export function rendererMap({ts,program,source,rendered,namedObject,plugins,marker,addon,addonMap}) {
 const names=new Set(plugins.map(item=>item.name)),ranges=[],factories=new Map();
 const insertion=source.indexOf(marker),shift=rendered.length-source.length;
 function visit(node){
  const id=namedObject(node);
  if(names.has(id)){
   const start=node.getStart(program),end=node.end;
   const row={start,end,id};
   if(end<=insertion||start>insertion){
    ranges.push(row);
    for(let p=node.parent;p;p=p.parent)if(ts.isArrowFunction(p)||ts.isFunctionExpression(p)){
     if(p.end-p.getStart(program)<200000&&p.parent&&ts.isCallExpression(p.parent)){
      const list=factories.get(p)??[];list.push(row);factories.set(p,list);break;
     }
    }
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(program);
 for(const [p,items]of factories){
  if(items.length!==1)continue;
  const start=p.getStart(program),end=p.end;
  if(start<=insertion&&end>insertion)continue;
  if(!ranges.some(r=>r!==items[0]&&r.start<end&&r.end>start))Object.assign(items[0],{start,end});
 }
 const lines=[0];
 for(let i=0;i<rendered.length;i++)if(rendered[i]==='\n'||rendered[i]==='\u2028'||rendered[i]==='\u2029'||(rendered[i]==='\r'&&rendered[i+1]!=='\n'))lines.push(i+1);
 const mapped=ranges.map(({start,end,id})=>{const d=start>insertion?shift:0;return [start+d,end+d,id];});
 const mapping=new SourceMap(addonMap);
 let base=insertion,prior;
 for(const [line,text] of addon.split('\n').entries()){
  for(let column=0;column<text.length;column+=12){
   const item=mapping.findEntry(line,column);
   const name=item?.originalSource?.includes('voice-hub/')?'FriendsInVoice':item?.originalSource?.endsWith('/renderer-addon.tsx')?'Mc5mrUpdates':undefined;
   if(!name){prior=undefined;continue;}
   const pos=base+column,end=base+Math.min(column+12,text.length);
   if(prior&&prior[2]===name&&prior[1]===pos)prior[1]=end;
   else{prior=[pos,end,name];mapped.push(prior);}
  }
  base+=text.length+1;
 }
 mapped.sort((a,b)=>a[0]-b[0]);
 return {lines,ranges:mapped};
}
