/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from 'node:url';import {createHash}from 'node:crypto';import {spawn}from 'node:child_process';
import {startLocalAdmin,loadOwnerConfig}from './launcher.mjs';import {createShareGateway}from './share-gateway.mjs';
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),directory=path.join(home,'private'),trust=path.join(home,'assets/trust.json');
const binary={version:'2026.12.0',url:'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe',size:55584112,sha256:'d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba'};
async function verifiedBinary(){
 const target=path.join(home,'runtime/cloudflared.exe');fs.mkdirSync(path.dirname(target),{recursive:true});
 const valid=()=>{try{const data=fs.readFileSync(target);return data.length===binary.size&&createHash('sha256').update(data).digest('hex')===binary.sha256;}catch{return false;}};
 if(valid())return target;
 console.log('تنزيل موصل المشاركة من Cloudflare والتحقق من بصمته. قد يأخذ دقيقة...');
 const response=await fetch(binary.url,{signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error('تعذر تنزيل موصل المشاركة: '+response.status);
 const chunks=[];let length=0;
 for await(const chunk of response.body){length+=chunk.length;if(length>binary.size)throw Error('حجم موصل المشاركة غير مطابق');chunks.push(Buffer.from(chunk));}
 const data=Buffer.concat(chunks);
 if(data.length!==binary.size||createHash('sha256').update(data).digest('hex')!==binary.sha256)throw Error('بصمة موصل المشاركة غير مطابقة. لم يتم تشغيل الملف.');
 const temporary=target+'.download-'+process.pid;fs.writeFileSync(temporary,data,{flag:'wx'});fs.renameSync(temporary,target);
 return target;
}
let ownService,gateway,child,closing=false;let address='';
async function close(){
 if(closing)return;closing=true;
 child?.kill();
 try{fs.unlinkSync(path.join(home,'share-address.txt'));}catch{}
 try{await gateway?.close();}catch{}
 try{await ownService?.close();}catch{}
}
try{
 if(process.platform!=='win32')throw Error('Start-Share مخصص لويندوز.');
 const config=loadOwnerConfig(directory,trust);
 const connector=await verifiedBinary();
 ownService=await startLocalAdmin({directory,trustFile:trust});
 gateway=createShareGateway(config.publicUrl);
 await new Promise((resolve,reject)=>{gateway.server.once('error',reject);gateway.server.listen(17861,'127.0.0.1',resolve);});
 const emptyConfig=path.join(home,'runtime/share-tunnel.yml');fs.writeFileSync(emptyConfig,'no-autoupdate: true\n');
 console.log('بدء رابط تفعيل مؤقت لصديقك. لوحة الإدارة تظل على جهازك.');
 child=spawn(connector,['tunnel','--no-autoupdate','--config',emptyConfig,'--url','http://127.0.0.1:17861','--protocol','http2','--metrics','127.0.0.1:0'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 let tail='';const output=chunk=>{
  tail=(tail+chunk.toString()).slice(-12000);
  const match=tail.match(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com/);
  if(match&&!address){
   address=match[0];fs.writeFileSync(path.join(home,'share-address.txt'),address+'\r\n');
   console.log('\nرابط خادم التفعيل لصديقك:\n'+address+'\n');
   console.log('أرسل له المثبّت، ورمزًا جديدًا خاصًا فيه، والرابط أعلاه.');
   console.log('خل هذه النافذة وجهازك متصلين بالإنترنت أثناء استخدامه للتطبيق.');
   console.log('الرابط مؤقت ويتغير عند إعادة تشغيل المشاركة. محفوظ أيضًا في share-address.txt.');
   console.log('لا ترسل مجلد private أو ملف server.json لأي أحد.');
  }
 };
 child.stdout.on('data',output);child.stderr.on('data',output);
 child.once('error',async error=>{console.error(error.message);await close();process.exitCode=1;});
 child.once('exit',async code=>{if(!closing)console.log(address?'انتهت جلسة المشاركة.':'تعذر بدء المشاركة؛ تأكد من الاتصال بالإنترنت. رمز الخروج: '+code);await close();});
 const timeout=setTimeout(()=>{if(!address){console.error('لم يظهر رابط المشاركة خلال دقيقة. جرّب تشغيل Start-Share مرة ثانية.');void close();}},60000);timeout.unref();
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void close();});
}catch(error){console.error(error.message);await close();process.exitCode=1;}
