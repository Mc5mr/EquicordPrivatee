/* SPDX-License-Identifier: GPL-3.0-or-later */
import path from 'node:path';import {execFileSync}from 'node:child_process';
const marker=Buffer.from('ACDPAPI1:');
export function proofStorage(legacy,{platform=process.platform,execute=execFileSync,windows=process.env.WINDIR??'C:\\Windows'}={}){
 function crypt(input,protect){
  const method=protect?'Protect':'Unprotect';
  const script="Add-Type -AssemblyName System.Security; $data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $entropy=[Text.Encoding]::UTF8.GetBytes('artocord-proof-v1'); $result=[Security.Cryptography.ProtectedData]::"+method+"($data,$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($result))";
  const output=execute(path.join(windows,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{input:Buffer.from(input).toString('base64'),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:100000}).trim();
  if(!output||!/^[A-Za-z0-9+/]+={0,2}$/.test(output))throw Error('تعذر فتح تخزين التفعيل الآمن.');
  return Buffer.from(output,'base64');
 }
 return {
  isEncryptionAvailable:()=>platform==='win32',
  encryptString(value){if(platform!=='win32')throw Error('هذا المثبت مخصص لويندوز.');return Buffer.concat([marker,crypt(Buffer.from(value,'utf8'),true)]);},
  decryptString(value){const input=Buffer.from(value);if(input.subarray(0,marker.length).equals(marker))return crypt(input.subarray(marker.length),false).toString('utf8');if(legacy?.isEncryptionAvailable?.())return legacy.decryptString(input);throw Error('التفعيل المحفوظ غير قابل للفتح على هذا الجهاز.');}
 };
}
