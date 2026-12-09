import {createHash} from 'node:crypto';
import {writeFileSync,readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {extractAll} from '/tmp/mc5mr-tools/node_modules/@electron/asar/lib/asar.js';
const r=await fetch('https://github.com/Mc5mr/EquicordPrivatee/releases/download/equicord-v25-155/desktop.asar'); if(!r.ok)throw Error('download '+r.status);
const b=Buffer.from(await r.arrayBuffer());
if(createHash('sha256').update(b).digest('hex')!=='cddda63157b5d97a219a4fad88a97b0cde688bb7d5b8e60292075d6aa332fbab')throw Error('digest');
writeFileSync('/tmp/base.asar',b);extractAll('/tmp/base.asar','/tmp/base');
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(join(dir,x.name)):[join(dir,x.name)]);}
const files=walk('/tmp/base');console.log('FILES',files);
for(const f of files.filter(x=>/renderer.*\.js$|renderer.*\.map$/.test(x))){
 const c=readFileSync(f,'utf8');console.log('FILE',f,c.length);
 if(f.endsWith('.map')){const m=JSON.parse(c);console.log('MAP',m.sources.slice(0,15),m.sources.length,m.sourcesContent?.length);continue;}
 for(const needle of ['var e1n=','function Q4','function qIe','function pIe','Mc5mrVoiceCards:','Mc5mrVoiceHub:','function Jgr','function D(){','var Mh=']){
 const at=c.indexOf(needle);console.log('SNIPPET',needle,at,c.slice(Math.max(0,at-500),at+1200));
 }
 console.log('TAIL',c.slice(-1800));
}
