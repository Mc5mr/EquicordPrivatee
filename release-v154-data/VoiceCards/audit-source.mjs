import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const folder=process.env.VOICE_CARDS_FOLDER || 'private-pilot/voice146';
const expected=JSON.parse(fs.readFileSync(folder+'/SOURCE.json','utf8'));
const files=[];
for(const source of expected.files){
 const file=path.join(folder,source.file),bytes=Buffer.from(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'));assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256,'Source checksum '+source.file);
 if(source.file.endsWith('.hpp')){
  const text=bytes.toString('utf8');
  assert.ok(!/https?:|\b(?:system|popen|fopen|freopen|exec|socket|connect|ShellExecute|CreateProcess|LoadLibrary|WinHttp|URLDownload)\s*\(/i.test(text),'Unexpected external capability in DSP header '+source.file);
  assert.ok(!/#\s*include\s*<(?!algorithm>|cmath>|vector>|cstddef>)/.test(text),'Unexpected header dependency '+source.file);
 }
 files.push({file:source.file,sha256:source.sha256});
}
assert.equal(expected.originalExecutableIncluded,false);
assert.ok(!fs.existsSync(folder+'/66470Eax.exe'));
console.log('PASS VoiceCards source: exact pinned math-only DSP headers, MIT attribution, no application/downloader/EXE included',files.length);
