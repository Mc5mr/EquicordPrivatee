/* SPDX-License-Identifier: GPL-3.0-or-later */
// Attribute a sample once, to the innermost registered frame in this renderer.
// Skip Discord, extensions, unknown modules and ambiguous attribution.
export function summarizeAllocations(head,metadata) {
 const entries=metadata.ranges,total=new Map();
 const owner=frame=>{
  if(!frame||!/(^|\/)kyvecord-plugins\.js$/.test(frame.url))return;
  const {lineNumber:line,columnNumber:column}=frame;
  if(!Number.isInteger(column)||column<0||!Number.isInteger(line)||line<0||line>=metadata.lines.length)return;
  const pos=metadata.lines[line]+column;
  let lo=0,hi=entries.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(entries[mid][0]<=pos)lo=mid+1;else hi=mid;}
  const row=entries[lo-1];
  if(row&&pos<row[1])return row[2];
 };
 let all=0,assigned=0;
 const work=[[head,undefined]];
 while(work.length){
  const [node,parent]=work.pop();
  const name=owner(node.callFrame)??parent,bytes=node.selfSize;
  if(Number.isSafeInteger(bytes)&&bytes>0){
   all+=bytes;
   if(name){total.set(name,(total.get(name)??0)+bytes);assigned+=bytes;}
  }
  for(const child of node.children??[])work.push([child,name]);
 }
 const plugins=Array.from(total,([name,bytes])=>({name,bytes})).sort((a,b)=>b.bytes-a.bytes).slice(0,6);
 return {plugins,assigned,all};
}
let running=false,last=0;
export async function samplePlugins(contents,getMap,confirm) {
 if(running||Date.now()-last<15000)throw Error('انتظر شوي قبل ما تبدأ قياس جديد.');
 const debug=contents.debugger;
 if(debug.isAttached()||contents.isDevToolsOpened())throw Error('اقفل أدوات المطوّر وجرّب من جديد.');
 let attached=false,interrupted=false;
 const onDetach=()=>{interrupted=true;};
 running=true;
 try{
  if(!await confirm())return null;
  if(contents.isDestroyed()||new URL(contents.getURL()).origin!=='https://discord.com'||debug.isAttached())throw Error('تغيّرت النافذة.');
  last=Date.now();
  debug.attach('1.3');attached=true;
  debug.on('detach',onDetach);
  await debug.sendCommand('HeapProfiler.startSampling',{samplingInterval:16384});
  await new Promise(resolve=>setTimeout(resolve,15000));
  if(interrupted||contents.isDestroyed())throw Error('انقطع القياس.');
  const {profile}=await debug.sendCommand('HeapProfiler.stopSampling');
  return summarizeAllocations(profile.head,getMap());
 }finally{
  running=false;
  if(attached&&!contents.isDestroyed()){
   debug.off('detach',onDetach);
   if(!interrupted&&debug.isAttached())debug.detach();
  }
 }
}
