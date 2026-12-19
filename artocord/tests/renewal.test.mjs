/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import {renewalController} from '../native/renewal.mjs';
function fixture(){
 const timers=new Set(),locks=[];
 let now=0;
 const client={monotonic:()=>now,deadline:90000,valid(){return now<this.deadline;}};
 const manager=renewalController({client,lock:e=>locks.push(e),set:(run,delay)=>{const id={run,delay};timers.add(id);return id;},clear:id=>timers.delete(id)});
 manager.arm();
 return {client,manager,locks,timers,tick:n=>{now=n;}};
}
test('resume coalesces with renewal and retries a temporary outage without granting extra time',async()=>{
 const {client,manager,locks,timers}=fixture();
 let count=0,fail;
 client.refresh=()=>new Promise((_,reject)=>{count++;fail=reject;});
 const one=manager.refresh(),two=manager.refresh();
 assert.equal(count,1);assert.equal(one,two);
 fail(Object.assign(Error('busy'),{transient:true}));await one;
 assert.deepEqual(locks,[]);assert.equal(client.deadline,90000);
 const retry=[...timers].find(t=>t.delay===5000);assert.ok(retry);
 client.refresh=async()=>{count++;client.deadline=180000;};
 await retry.run();assert.equal(count,2);assert.equal(timers.size,2);
 manager.stop();assert.equal(timers.size,0);
});
test('a hard denial or elapsed deadline locks once even if a response arrives late',async()=>{
 const {manager,client,locks,timers,tick}=fixture();
 client.refresh=async()=>{throw Error('denied');};
 await manager.refresh();assert.deepEqual(locks,['denied']);assert.equal(timers.size,0);
 manager.arm();let finish;
 client.refresh=()=>new Promise(r=>finish=r);
 const check=manager.refresh();tick(91000);[...timers][0].run();finish();await check;
 assert.equal(timers.size,0);assert.equal(locks.length,2);
});
