/* SPDX-License-Identifier: GPL-3.0-or-later */
// No deployment permissions in public CI. Only the maintainer can recover
// the review files. No feed signing keys or license credentials on the runner.
import {createCipheriv,createHash,publicEncrypt,randomBytes} from 'node:crypto';
import fs from 'node:fs';
const recipient="-----BEGIN PUBLIC KEY-----\nMIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA2jwZ8re/DDPyANZ+11gp\nV9jkCViUdJ3ZgeEpkJsVhAY1BqQUETBbixX/cubi1lukbXTgl3aLZ3K6cfshKPnx\n+IBei8T3UqeeQ1dN+oFy3ZcQMV4qFXJw0aFG67qzPZmoYxERijb7+r0WpvQkfzqx\nMLNZBdVN7LJaTKciK4WblrH4/dRYD8CLfjtaj+y2wtjHiUyEa0rOYLb2yVYzcmVK\nS5YL3d9KdaGPgXXAXoFtkk76mK6hMgPF4YwvA7xGrupKBeBwiU5oeBU7eSLLv4sa\nbrgHptXdElRuQ8cgAzF5deNtDIHJNVKp72LfAVzd5hGEoMpdSzV2YqkWY/O7cOvY\n5pVVV2qJSOjdEz7OQWGAz7/44TOs6J9zYqb3NL0Kd1niw4XOpSRNeDuvoYnxZNT8\neetbbdBDbmXowZIoPzAbi9NWEuaYXeCjWNsYTygwU7D6EW+RP4Hp/iFv8sO4Xe/H\nxNTaAymjVZH4hGr/VcV3wYN9hFIzl91tXtbjiDhnZlN5AgMBAAE=\n-----END PUBLIC KEY-----\n";
const key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
const header=publicEncrypt({key:recipient,oaepHash:'sha256'},key);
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
const bytes=Buffer.concat(parts),unit=40*1024*1024;
if(bytes.length>18*unit)throw Error('Unexpected delivery size');
for(let i=0;i*unit<bytes.length;i++)fs.writeFileSync('delivery/chunk-'+i+'.bin',bytes.subarray(i*unit,(i+1)*unit));
