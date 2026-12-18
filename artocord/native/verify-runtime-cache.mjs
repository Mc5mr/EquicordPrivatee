/* SPDX-License-Identifier: GPL-3.0-or-later */
import {embeddedSetupZip,zipEntries} from './installer-archive.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const hash=data=>createHash('sha256').update(data).digest('hex');
const pins={'1.0.9275':'03e2179416784ed9b181bec6dbc15ef8e451f2dfa69b2c81ebbb97dae7b892de','1.0.9273':'c3cc0f95105efd8698425d7d92ced95d7ae0a1d9a55ce443d36fb9d776e1afe0','1.0.9274':'8cd197b8fdc0620dbf7aa15484bdd68f63536bce7ce6e290e301742de47bcb1e'};
const records=[];
for (const [version,expected] of Object.entries(pins)){
 const download=await fetch('https://stable.dl2.discordapp.net/distro/app/stable/win/x64/'+version+'/DiscordSetup.exe',{redirect:'error',signal:AbortSignal.timeout(120000)});
 assert.equal(download.status,200);
 const data=Buffer.from(await download.arrayBuffer());assert.equal(hash(data),expected);
 const file='Discord-'+version+'-full.nupkg';
 const pkg=zipEntries(embeddedSetupZip(data),{maxBytes:300*1024*1024,maxEntries:20}).find(x=>x.name===file).read();
 const root='lib/net45/', entries=zipEntries(pkg,{maxBytes:1300*1024*1024,maxEntries:50000});
 const hashes={};
 for(const entry of entries)if(/^lib\/net45\/(Discord\.exe|[a-z_0-9]*snapshot[a-z_]*\.bin|icudtl.dat|ffmpeg.dll|chrome_[12]00_percent.pak)$/i.test(entry.name))hashes[entry.name.slice(root.length)]=hash(entry.read());
 const record={version,file,packageHash:hash(pkg),hashes};
 console.log('PIN',JSON.stringify(record));
 assert.ok(hashes['Discord.exe'] && hashes['snapshot_blob.bin']);
 records.push(record);
 fs.writeFileSync(file,pkg);
}
fs.writeFileSync('pins.json',JSON.stringify(records));
