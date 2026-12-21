import fs from 'node:fs';
import {publicEncrypt,randomBytes,createCipheriv,createHash} from 'node:crypto';
fs.mkdirSync("delivery");
for(const name of fs.readdirSync("native-release")){
 if(!/^artocord-[\w.-]+\.(exe|json|zip)$/.test(name))continue;
 const data=fs.readFileSync("native-release/"+name);
 const key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 const wrapped=publicEncrypt({key:fs.readFileSync('tools184/transport.pub'),oaepHash:'sha256'},key);
 const bytes=Buffer.concat([wrapped,iv,cipher.update(data),cipher.final(),cipher.getAuthTag()]);
 fs.writeFileSync("delivery/"+name+".sealed",bytes);
 console.log(name,createHash("sha256").update(data).digest("hex"));
}
