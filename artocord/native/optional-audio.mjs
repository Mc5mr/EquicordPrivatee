/* SPDX-License-Identifier: GPL-3.0-or-later */
import {openEnvelope,APP_ID,sha256} from '../common/protocol.mjs';
import {open,unlink} from 'node:fs/promises';
const maxSize=64*1024*1024;

async function bounded(response,limit,exact=false) {
    if(!response.ok || !response.body || Number(response.headers.get('content-length'))>limit)
        throw Error('Audio download unavailable');
    // Avoid retaining all chunks alongside a second full archive during concatenation.
    const data=Buffer.alloc(limit);
    let n=0;
    for await(const chunk of response.body){
        if(chunk.length>limit-n)throw Error('Unexpected audio download size');
        data.set(chunk,n);
        n+=chunk.length;
    }
    if(exact && n!==limit)throw Error('Incomplete audio download');
    return data.subarray(0,n);
}

// Only a user-initiated download. Never unpack or run an external package.
// The manifest and asset are fixed to the signed service's origin.
export async function downloadOptionalAudio({origin,version,publicKey,fetch,choose}){
    if(!origin)return 'unavailable';
    const base=new URL(origin);
    if(base.protocol!=='https:'||base.origin!==origin)throw Error('Unexpected service');
    const request=(name,timeout)=>fetch(origin+'/updates/'+name,{
        redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(timeout)
    });
    const metadata=await request('purify.json',12000);
    if([404,410,204].includes(metadata.status))return 'unavailable';
    const info=openEnvelope(JSON.parse((await bounded(metadata,65536)).toString('utf8')),publicKey);
    if(info?.app!==APP_ID||info.v!==1||info.kind!=='optional-audio'||info.product!=='PURIFY'||
        info.clientVersion!==version||!Number.isSafeInteger(info.size)||info.size<4||info.size>maxSize||
        !/^[a-f0-9]{64}$/.test(info.sha256)||!Number.isSafeInteger(info.expiresAt)||info.expiresAt<=Date.now())
        throw Error('Invalid audio metadata');
    const name='PURIFY-'+version+'.zip';
    const file=await choose(name,info.size);
    if(!file)return 'cancelled';
    if(!file.toLowerCase().endsWith('.zip'))throw Error('ZIP required');
    const data=await bounded(await request(name,90000),info.size,true);
    if(info.expiresAt<=Date.now()||sha256(data)!==info.sha256||data.readUInt32LE(0)!==0x04034b50)
        throw Error('Invalid audio download');
    const fd=await open(file,'wx',0o600);
    try{try{await fd.writeFile(data);await fd.sync();}finally{await fd.close();}}
    catch(error){await unlink(file).catch(()=>{});throw error;}
    return 'saved';
}
