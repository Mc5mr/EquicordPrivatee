/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {rawFiles,rawSource} from './purify-transport.mjs';
import manifest from './purify.json' with {type:'json'};
const {join,dirname,basename}=path;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const regular=file=>fs.lstatSync(file).isFile();
function directory(folder) {
 if(!fs.lstatSync(folder).isDirectory())throw Error('مجلد غير صالح أو رابط غير مسموح.');
 return folder;
}
function load(file) {
 if(!fs.existsSync(file))return;
 if(!regular(file)||fs.statSync(file).size>16384)throw Error('Invalid voice record');
 return JSON.parse(fs.readFileSync(file,'utf8'));
}
function save(file,data) {
 const tmp=file+'.'+randomUUID()+'.tmp';
 try{fs.writeFileSync(tmp,JSON.stringify(data),{flag:'wx'});fs.renameSync(tmp,file);}
 finally{fs.rmSync(tmp,{force:true});}
}
export function verifyPurify(source,copyTo,files=manifest) {
 const embedded=typeof source==='function';
 if(!embedded)directory(source);
 if(copyTo)fs.mkdirSync(copyTo);
 for(const {name,size,sha256} of files){
  let bytes;
  if(embedded)bytes=source(name,size);
  else{
   const file=join(source,name);
   if(!fs.existsSync(file)||!regular(file)||fs.statSync(file).size!==size)throw Error('ملف PURIFY مفقود أو حجمه مختلف · '+name);
   bytes=fs.readFileSync(file);
  }
  if(!Buffer.isBuffer(bytes)||bytes.length!==size||digest(bytes)!==sha256)throw Error('بصمة PURIFY غير مطابقة · '+name);
  if(copyTo)fs.writeFileSync(join(copyTo,name),bytes,{flag:'wx'});
 }
}
function location(root,version,module) {
 if(!/^app-\d+\.\d+\.\d+$/.test(version)||!/^discord_voice(?:-\d+)?$/.test(module))throw Error('Invalid voice module');
 let base=directory(root);
 for(const part of [version,'modules',module])base=directory(join(base,part));
 return {voice:join(base,'discord_voice'),backup:join(base,'.artocord-original'),stage:join(base,'.artocord-purify'),record:join(base,'.artocord-backup.json')};
}
function fingerprint(folder){
 directory(folder);
 const names=fs.readdirSync(folder).sort();
 if(!names.includes('discord_voice.node')||!names.includes('index.js')||names.length>140)throw Error('مجلد الصوت الأصلي ناقص. استعد نسخة الصوت الأصلية أولًا.');
 let size=0;
 const rows=[];
 function visit(dir,depth){
  if(depth>24)throw Error('Voice folder too deep');
  for(const name of fs.readdirSync(dir).sort()){
   const f=join(dir,name),st=fs.lstatSync(f),relative=path.relative(folder,f);
   if(st.isSymbolicLink()||rows.length>=12000)throw Error('Unsupported voice backup');
   if(st.isDirectory()){rows.push([relative,null]);visit(f,depth+1);continue;}
   if(!st.isFile()||(size+=st.size)>256*1024*1024)throw Error('Unsupported voice backup');
   rows.push([relative,digest(fs.readFileSync(f))]);
  }
 }
 visit(folder,0);
 return digest(JSON.stringify(rows));
}
const ticket=root=>join(root,'artocord-voice-pending.json');
const notice=root=>join(root,'artocord-voice-result.json');
export function voiceStatus(root,voice) {
 const {backup,record}=location(root,basename(dirname(dirname(dirname(voice)))),basename(dirname(voice)));
 const result=load(notice(root));
 return {backup:fs.existsSync(backup)&&fs.existsSync(record),result:result?.voice===voice?result:null};
}
export function voiceMatches(folder,files=rawFiles) {
 try{
  directory(folder);
  verifyPurify(folder,null,files);
  return true;
 }catch{return false;}
}
export function stageVoice(root,voice,action,source,files=manifest) {
 if(!['patch','refresh','revert'].includes(action))throw Error('Invalid action');
 const module=basename(dirname(voice)),version=basename(dirname(dirname(dirname(voice))));
 const p=location(root,version,module);
 if(p.voice!==voice||fs.existsSync(ticket(root)))throw Error('أعد فتح التطبيق لإتمام العملية السابقة.');
 const before=fingerprint(voice);
 const raw=action!=='revert' && files===manifest && typeof source==='function';
 if(raw){source=rawSource(source);files=rawFiles;}
 if(action!=='revert'){
  if(action==='refresh'){
   if(load(p.record)?.hash!==fingerprint(p.backup))throw Error('ملفات النسخة الاحتياطية تغيّرت.');
   if(fs.existsSync(p.stage+'-previous'))throw Error('فيه نسخة سابقة تحتاج مراجعة قبل التحديث.');
  }else if(fs.existsSync(p.backup))throw Error('استعد نسخة الصوت الأصلية قبل إعادة التثبيت.');
  if(fs.existsSync(p.stage)){
   const staged=directory(p.stage);
   for(const name of fs.readdirSync(staged))if(!files.some(f=>f.name===name)||!regular(join(staged,name)))throw Error('تحقق من مجلد التجهيز السابق أولًا.');
   fs.rmSync(staged,{recursive:true});
  }
  try{verifyPurify(source,p.stage,files);verifyPurify(p.stage,null,files);}
  catch(error){if(fs.existsSync(p.stage))fs.rmSync(directory(p.stage),{recursive:true});throw error;}
 }else if(load(p.record)?.hash!==fingerprint(p.backup))throw Error('ملفات النسخة الاحتياطية تغيّرت.');
 save(ticket(root),{version,module,action,before,raw,offlineEdition:raw?185:undefined});
}
async function move(from,to){
 for(let i=0;;i++){
  try{return fs.renameSync(from,to);}catch(e){if(i>=24||!['EBUSY','EACCES','EPERM'].includes(e.code))throw e;await wait(250);}
 }
}
// Runs in the licensed launcher, before the host loads discord_voice.node.
// A crash between renames leaves a recoverable directory and the ticket.
export async function applyVoice(root,host,files=manifest,rename=move,{restoreOnly=false,offlineOnly=false}={}) {
 const job=load(ticket(root));if(!job)return;
 const {version,module,action,before}=job;
 if((restoreOnly&&action!=='revert')||(offlineOnly&&(action==='revert'||!job.raw||job.offlineEdition!==185))){
  // Archive an unfinished legacy request, never install it silently.
  fs.renameSync(ticket(root),ticket(root)+'.cancelled-'+randomUUID());
  return;
 }
 if(!['patch','refresh','revert'].includes(action)||host!==join(root,version)){
  fs.unlinkSync(ticket(root));throw Error('تغيّر إصدار التطبيق. لم تُستبدل ملفات الصوت.');
 }
 const p=location(root,version,module),patch=action!=='revert',refresh=action==='refresh';
 if(job.raw===true)files=rawFiles;
 const previous=refresh?p.stage+'-previous':patch?p.backup:p.stage,next=patch?p.stage:p.backup;
 let success=false;
 try{
  if(!fs.existsSync(p.voice)&&fs.existsSync(previous)&&fingerprint(previous)===before)await rename(previous,p.voice);
  if(fs.existsSync(previous)||before!==fingerprint(p.voice))throw Error('تغيّرت ملفات الصوت. أعد التحقق.');
  if(patch){
   verifyPurify(next,null,files);
   if(fs.readdirSync(next).length!==files.length)throw Error('Unexpected file in PURIFY');
   if(refresh){
    if(load(p.record)?.hash!==fingerprint(p.backup))throw Error('ملفات النسخة الاحتياطية تغيّرت.');
   }else save(p.record,{hash:before});
  }else if(load(p.record)?.hash!==fingerprint(next))throw Error('تعذّر التحقق من النسخة الاحتياطية.');
  await rename(p.voice,previous);
  try{await rename(next,p.voice);}catch(e){await rename(previous,p.voice);throw e;}
  success=true;
  if(refresh){
   // Never overwrite the first rollback copy, or discard a new vendor build.
   const known = (voiceMatches(previous,manifest)||voiceMatches(previous,rawFiles)||voiceMatches(previous,files))
     &&fs.readdirSync(previous).length===files.length;
   if(known || before===load(p.record)?.hash) fs.rmSync(previous,{recursive:true,force:true});
   else await rename(previous,p.stage+'-saved-'+randomUUID());
  }
  if(!patch){fs.rmSync(p.record,{force:true});fs.rmSync(previous,{recursive:true,force:true});}
 }finally{
  if(fs.existsSync(p.voice))fs.rmSync(ticket(root),{force:true});
  if(!success&&patch&&fs.existsSync(p.voice)&&!fs.existsSync(p.backup)&&fs.existsSync(p.stage)&&fs.lstatSync(p.stage).isDirectory()){
   for(const {name}of files)if(fs.existsSync(join(p.stage,name))&&regular(join(p.stage,name)))fs.unlinkSync(join(p.stage,name));
   try{fs.rmdirSync(p.stage);}catch{}
  }
  save(notice(root),{voice:p.voice,root,action:refresh?'patch':action,status:success?'completed':'failed',updatedAt:Date.now(),message:success?(patch?'تم تركيب ملفات PURIFY الثمانية.':'تمت استعادة ملفات الصوت الأصلية.'):'تعذّر تبديل ملفات الصوت. أغلق التطبيق بالكامل ثم حاول مجددًا.'});
 }
}

// Recovery can run before loading a voice module that failed on this machine.
export function requestRecovery(root,host) {
 const modules=directory(join(host,'modules'));
 const name=fs.readdirSync(modules).filter(n=>/^discord_voice(?:-\d+)?$/.test(n)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0];
 if(!name)throw Error('لم يُعثر على وحدة الصوت.');
 const {voice}=location(root,basename(host),name);
 stageVoice(root,voice,'revert');
}
