/* SPDX-License-Identifier: GPL-3.0-or-later */
// Electron reports KiB. Do not expose paths, pids or page titles to the client.
export function memorySnapshot(processes) {
 const groups=new Map();
 for (const {type,memory} of processes) {
  const name=['Browser','Tab','GPU','Utility'].includes(type)?type:'Other';
  const row=groups.get(name)??{name,count:0,resident:0,privateKiB:0};
  row.count++;
  if(Number.isSafeInteger(memory?.workingSetSize)&&memory.workingSetSize>=0)row.resident+=memory.workingSetSize;
  if(!Number.isSafeInteger(memory?.privateBytes)||memory.privateBytes<0)row.privateKiB=null;
  else if(row.privateKiB!==null)row.privateKiB+=memory.privateBytes;
  groups.set(name,row);
 }
 return [...groups.values()].sort((a,b)=>b.resident-a.resident);
}
