/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from './runtime-fs.mjs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {zipEntries} from './installer-archive.mjs';
// Pinned official Windows hosts. See verify-runtime-cache.mjs.
const trusted={
  "1.0.9273": {
    "exe": "1b25f2fd635a6225b54af55b1702f6c30fca12528b1565fde897c3b69760ccf3",
    "pkg": "b30b138ffcff43ed3d43e59933652d7ecf73ad42a855c5e4ab6d1ad87c66f176",
    "files": {
      "snapshot_blob.bin": "134f91fd85a172a9e95a91f2cebc76a3a5352e2fc890da283bcc5dbc41647231",
      "v8_context_snapshot.bin": "209f155f4c36548923e6bb12be7aa8434fe7ab66ca2fe6d640bc2b54d79cce4a"
    }
  },
  "1.0.9274": {
    "exe": "b8898c405050172729c18eb018594a9776e315fb2f829959cc407248f5c8c15d",
    "pkg": "0d378433bfa358fb2f9cfd349df29625ef96bdcc600e8abb220659223d354d98",
    "files": {
      "snapshot_blob.bin": "134f91fd85a172a9e95a91f2cebc76a3a5352e2fc890da283bcc5dbc41647231",
      "v8_context_snapshot.bin": "209f155f4c36548923e6bb12be7aa8434fe7ab66ca2fe6d640bc2b54d79cce4a"
    }
  },
  "1.0.9275": {
    "exe": "5b050701fefa4671331762540dbe76536a6e7c0505f7dac6c780934429cf2813",
    "pkg": "4b4dfbcb0c4ef0849a7956032deccfbd77becfebdbecd729cf1b9716c67c0ffe",
    "files": {
      "snapshot_blob.bin": "085532fdd91f9b60505033a08511453eeb1a317ee62b26da958a667111970671",
      "v8_context_snapshot.bin": "64372aaad5d34a7c4d83b4773b84e800370a97c05c904753e9415269a443e74e"
    }
  }
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=(file,max)=>{
    const s=fs.lstatSync(file);
    if(!s.isFile()||s.size>max)throw Error('Invalid engine file');
    return fs.readFileSync(file);
};
export function repairBootFiles(root,host,pins=trusted) {
    const pin=pins[host.version];
    if(!pin||host.directory!==path.join(root,'app-'+host.version))return [];
    const needs=Object.entries(pin.files).filter(([key,expected])=>{
        const file=path.join(host.directory,key);
        return !fs.existsSync(file)||hash(read(file,64*1024*1024))!==expected;
    });
    if(!needs.length)return [];
    if(!fs.lstatSync(host.directory).isDirectory()||hash(read(path.join(host.directory,'Discord.exe'),350*1024*1024))!==pin.exe)
        throw Error('ملفات بدء التشغيل تختلف وما قدرنا نتأكد من إصدار المحرك. ما غيّرناها.');
    const file=path.join(root,'packages','Discord-'+host.version+'-full.nupkg');
    if(!fs.existsSync(file))throw Error('ملف تشغيل المحرك ناقص وما لقينا نسخة الإصلاح المحلية.');
    const bytes=read(file,280*1024*1024);
    if(hash(bytes)!==pin.pkg)throw Error('نسخة إصلاح المحرك غير مطابقة. ملفات حسابك محفوظة.');
    const entries=zipEntries(bytes),plan=needs.map(([key,digest])=>{
        const data=entries.find(x=>x.name==='lib/net45/'+key)?.read();
        if(!data||hash(data)!==digest)throw Error('Engine startup file mismatch');
        return {key,data};
    });
    for(const {key,data}of plan){
        const dst=path.join(host.directory,key),tmp=dst+'.'+randomUUID();
        try{
            fs.writeFileSync(tmp,data,{flag:'wx'});
            if(fs.existsSync(dst))fs.copyFileSync(dst,tmp+'.bak',fs.constants.COPYFILE_EXCL);
            fs.renameSync(tmp,dst);
        }finally{try{fs.unlinkSync(tmp);}catch{}}
    }
    return plan.map(i=>i.key);
}
