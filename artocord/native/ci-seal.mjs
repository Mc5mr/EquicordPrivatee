/* SPDX-License-Identifier: GPL-3.0-or-later */
// No deployment permissions in public CI. Only the maintainer can recover
// the review files. No feed signing keys or license credentials on the runner.
import {createCipheriv,createHash,publicEncrypt,randomBytes} from 'node:crypto';
import fs from 'node:fs';
const recipient="-----BEGIN PUBLIC KEY-----\nMIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAwNzOlQknNE6NFSC2RFCE\n99ubF20is6cAYJ14ZDbYVwwODSyXh+Hy0iB5LTGqgPHTTym0ZhGkcvWZgs1SZ5eJ\nAdqS5K+gLwggsKKKreyOjUta7J0uTFIj5jDBRq7LFguRnfYHWWWVNCIV3m9AjWCD\nu/gMe31ychd6bPok3VDS23eHnv5TA218b8OuZsleDPO51gTFWLWkSM5/Vu5jRakG\njDCA0hyZbkI2JwHV2DOai4vrpyjBMpUBm8HBPO5yqNZu4z63CYi2/taGt37O3JYV\nnNLSMpa5EbUPJ6QnXXChfSze6xuNR4jID0Yq7CBhbY9KP65k+THQ0kUONa181D3A\n/yUsprAQtaljFJcZnoXSWugBsJECXPMaygwzt6LFeS1pucpWy8K+itTkUtwF4oG6\nQn0ovKwRXJdm6fr0oe2cbusZIWG0S7mODS/GyVVOyfov/1gnd/s7yYkEiNAjVt1r\nUelVh9d5py7eV5nRUDoIVc75J9bIgEDNIGD9YjsqjpPpAgMBAAE=\n-----END PUBLIC KEY-----\n";
const key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
const header=publicEncrypt({key:process.env.KYVE_DELIVERY_PUBLIC || recipient,oaepHash:'sha256'},key);
cipher.setAAD(Buffer.from(process.env.GITHUB_SHA));
const parts=[header,iv];
for(const name of fs.readdirSync('native-release').sort()){
 if(!/^artocord-[a-zA-Z0-9.-]+\.(?:exe|zip|json)$/.test(name))throw Error('Unexpected release file');
 const data=fs.readFileSync('native-release/'+name);
 const line=JSON.stringify({name,size:data.length,digest:createHash('sha256').update(data).digest('hex')});
 console.log('REVIEW',line);
 parts.push(cipher.update(Buffer.from(line+'\n')),cipher.update(data));
}
parts.push(cipher.final(),cipher.getAuthTag());
fs.mkdirSync('delivery',{recursive:true});
const bytes=Buffer.concat(parts),unit=28*1024*1024;
if(bytes.length>18*unit)throw Error('Unexpected delivery size');
for(let i=0;i*unit<bytes.length;i++)fs.writeFileSync('delivery/chunk-'+i+'.bin',bytes.subarray(i*unit,(i+1)*unit));
