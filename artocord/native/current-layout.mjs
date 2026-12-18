import {embeddedSetupZip,zipEntries} from './installer-archive.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
const hash=data=>createHash('sha256').update(data).digest('hex');
const bytes=fs.readFileSync('official-setup.exe');
const item=zipEntries(embeddedSetupZip(bytes),{maxBytes:300*1024*1024,maxEntries:20}).find(x=>x.name.endsWith('-full.nupkg'));
const pkg=item.read(),entries=zipEntries(pkg),hashes={};
for(const entry of entries)if(/^lib\/net45\/(Discord\.exe|[a-z0-9_]*snapshot[a-z_]*\.bin)$/i.test(entry.name))hashes[entry.name.slice(10)]=hash(entry.read());
console.log('LAYOUT '+JSON.stringify({file:item.name,packageHash:hash(pkg),hashes}));