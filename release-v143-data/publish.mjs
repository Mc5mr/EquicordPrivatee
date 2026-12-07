import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const repo='Mc5mr/EquicordPrivatee',tag='equicord-v25-143';
const input=resolve('release-v143-data'),output=resolve('release-v143');
const expected=JSON.parse(readFileSync(join(input,'verification.json'),'utf8'));
const manifest=JSON.parse(readFileSync(join(input,'manifest.json'),'utf8'));
const names=['Mc5mr-Equicord-Installer.exe','Mc5mr-Equicord-Installer.exe.sha256','desktop.asar','desktop.sha256'];
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.originalPluginImport.sourceCommit,'433c5d4a88ab69a5912e45d2d58ed4ad498058df');
assert.equal(manifest.originalPluginImport.authorChanges.length,expected.importedPluginCount);
assert.equal(manifest.originalPluginImport.authorChanges.some(entry=>entry.name==='MutualScanner'),false);
assert.equal(manifest.originalPluginImport.authorChanges.some(entry=>entry.name==='OSINTToolkit'),false);
assert.deepEqual(manifest.change.newlyAddedDisabledByDefault,expected.newlyAddedDisabledByDefault);
assert.equal(manifest.originalPluginImport.copiedFolderCount,expected.importedFolderCount);
assert.ok(manifest.originalPluginImport.fileCount>0);
assert.equal(manifest.originalPluginImport.baselinePreservation.unchanged,true);
assert.equal(manifest.originalPluginImport.hostReplacementCount,0);
assert.equal(manifest.originalPluginImport.compatibility.status,'types-passed');
assert.equal(manifest.originalPluginImport.manualImplementationFilesRead,true);
assert.equal(manifest.originalPluginImport.securityRepairCount,expected.securityRepairCount);
assert.equal(manifest.publicationAudit.status,"pattern-scan-passed");
assert.equal(manifest.publicationAudit.credentialPatternFindingCount,0);
assert.equal(manifest.publicationAudit.forbiddenPathCount,0);
assert.equal(manifest.publicationAudit.manualImportedSourceInspection,true);
assert.equal(manifest.publicationAudit.installer.sha256,manifest.assets.find(a=>a.name==="Mc5mr-Equicord-Installer.exe").sha256);
assert.equal(manifest.originalPluginImport.executionOfImportedPlugins,false);
assert.equal(manifest.originalPluginImport.excludedOSINTToolkit,true);
assert.equal(manifest.originalPluginImport.newManualImplementationRead,true);
assert.deepEqual(manifest.change.memoryOptimizerSelected,['RamOptimizer']);
assert.equal(manifest.originalPluginImport.authorChanges.some(entry=>entry.name==='CrashHandlerEnhanced'),false);
assert.equal(manifest.antivirus.sources.engine,'Microsoft Defender Antivirus');
assert.equal(manifest.antivirus.sources.status,'completed-no-detections');
assert.equal(manifest.antivirus.package.status,'completed-no-detections');
for(const scan of [...manifest.antivirus.sources.scans,...manifest.antivirus.package.scans]){assert.equal(scan.completed,true);assert.equal(scan.exitCode,0);}
assert.equal(manifest.antivirus.package.scans.find(scan=>scan.type==='file').sha256,manifest.assets.find(asset=>asset.name==='Mc5mr-Equicord-Installer.exe').sha256);
assert.deepEqual(manifest.change.removedPlugins,['MutualScanner','CrashHandlerEnhanced']);assert.equal(manifest.change.retainedImportedSourceFiles,256);
assert.equal(manifest.tag_name,tag);assert.match(expected.sourceCommit,/^[a-f0-9]{40}$/);
assert.equal(manifest.sourceCommit,expected.sourceCommit);
assert.equal(manifest.baseline.url,'https://github.com/'+repo+'/releases/download/equicord-v25-142/Mc5mr-Equicord-Installer.exe');
assert.equal(manifest.baseline.sha256,'90ba9e8d098019d8605caf326ff926b69c6fa1892ac203c7491505849ed0203c');
assert.equal(manifest.patch.sha256,expected.patchSHA256);assert.equal(manifest.patch.size,expected.patchSize);
assert.deepEqual(manifest.assets,expected.assets);assert.deepEqual(manifest.archive,expected.archive);
assert.deepEqual(manifest.assets.map(a=>a.name).sort(),[...names].sort());
assert.ok(manifest.patch.parts.length>0&&manifest.patch.parts.length<=200);
const patch=Buffer.concat(manifest.patch.parts.map((part,index)=>{
 assert.equal(part.name,'part-'+String(index).padStart(3,'0')+'.txt');assert.equal(basename(part.name),part.name);
 assert.ok(Number.isSafeInteger(part.size)&&part.size>0&&part.size<=180000);assert.match(part.sha256,/^[a-f0-9]{64}$/);
 const bytes=readFileSync(join(input,part.name));assert.equal(bytes.length,part.size);assert.equal(sha256(bytes),part.sha256);return bytes;
}));
assert.equal(patch.length,expected.patchSize);assert.equal(sha256(patch),expected.patchSHA256);
const patchText=patch.toString('ascii');assert.ok(patchText.startsWith('diff --git a/Installer.exe b/Installer.exe\n'));
assert.equal((patchText.match(/^diff --git /gm)??[]).length,1);assert.ok(patchText.includes('\nGIT binary patch\n'));
async function download(url,size,digest){
 const response=await fetch(url,{signal:AbortSignal.timeout(120000)});assert.equal(response.status,200,'Download '+basename(new URL(url).pathname));
 const actual=new URL(response.url);assert.ok(['github.com','release-assets.githubusercontent.com'].includes(actual.hostname));
 assert.ok(response.body);const reader=response.body.getReader(),chunks=[];let length=0;
 for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>size){await reader.cancel();throw Error('Download exceeds expected size');}chunks.push(value);}
 assert.equal(length,size);const bytes=Buffer.concat(chunks);assert.equal(sha256(bytes),digest);return bytes;
}
const baseline=await download(manifest.baseline.url,66958848,manifest.baseline.sha256);
const temporary=mkdtempSync(join(tmpdir(),'mc5mr-release143-'));
const git=(...args)=>execFileSync('git',['-C',temporary,...args],{encoding:'utf8'});
git('init','--quiet');git('config','core.autocrlf','false');
writeFileSync(join(temporary,'Installer.exe'),baseline);writeFileSync(join(temporary,'release.patch'),patch);
git('apply','--binary','--check',join(temporary,'release.patch'));git('apply','--binary',join(temporary,'release.patch'));
const installer=readFileSync(join(temporary,'Installer.exe'));
const installerAsset=manifest.assets.find(a=>a.name==='Mc5mr-Equicord-Installer.exe');
assert.equal(installer.length,installerAsset.size);assert.equal(sha256(installer),installerAsset.sha256);assert.equal(installer.subarray(0,2).toString(),'MZ');
assert.ok(Number.isSafeInteger(manifest.archive.offset)&&manifest.archive.offset>=0);
assert.ok(Number.isSafeInteger(manifest.archive.size)&&manifest.archive.size>0&&manifest.archive.offset+manifest.archive.size<=installer.length);
const archive=installer.subarray(manifest.archive.offset,manifest.archive.offset+manifest.archive.size);
assert.equal(sha256(archive),manifest.archive.sha256);mkdirSync(output,{recursive:true});
writeFileSync(join(output,names[0]),installer);writeFileSync(join(output,names[1]),sha256(installer)+'\n');
writeFileSync(join(output,names[2]),archive);writeFileSync(join(output,names[3]),sha256(archive)+'\n');
for(const asset of manifest.assets){assert.equal(basename(asset.name),asset.name);const bytes=readFileSync(join(output,asset.name));assert.equal(bytes.length,asset.size);assert.equal(sha256(bytes),asset.sha256);}
writeFileSync(join(output,'modern.json'),JSON.stringify({tag_name:tag,draft:false,prerelease:false,assets:manifest.assets},null,2)+'\n');
console.log('PASS Reconstructed installer and client match the tested Windows build',manifest.sourceCommit);
if(process.argv.includes('--verify-only'))process.exit(0);
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const findRelease=()=>{const releases=JSON.parse(gh('api','repos/'+repo+'/releases?per_page=100'));const matches=releases.filter(r=>r.tag_name===tag);assert.ok(matches.length<=1,'Ambiguous release');return matches[0];};
function verifyRelease(release){
 assert.ok(release);assert.equal(release.tag_name,tag);assert.equal(release.prerelease,false);assert.equal(release.assets.length,names.length);
 for(const expectedAsset of manifest.assets){const actualAsset=release.assets.find(a=>a.name===expectedAsset.name);assert.ok(actualAsset);assert.equal(actualAsset.size,expectedAsset.size);assert.equal(actualAsset.digest,'sha256:'+expectedAsset.sha256);}
}
let release=findRelease();
if(!release){
 assert.match(process.env.GITHUB_SHA??'',/^[a-f0-9]{40}$/);
 gh('release','create',tag,...names.map(name=>join(output,name)),'--repo',repo,'--target',process.env.GITHUB_SHA,'--title','Mc5mr Equicord 143','--notes-file',join(input,'notes.md'),'--draft');
 release=findRelease();
}
verifyRelease(release);
if(release.draft){
 assert.equal(release.name,'Mc5mr Equicord 143');assert.match(release.target_commitish,/^[a-f0-9]{40}$/);
 const published=JSON.parse(gh('api','repos/'+repo+'/releases/'+release.id,'--method','PATCH','-F','draft=false','-f','make_latest=true'));
 assert.equal(published.draft,false);assert.equal(published.tag_name,tag);
}
verifyRelease(findRelease());assert.equal(findRelease().draft,false);
for(const asset of manifest.assets)await download('https://github.com/'+repo+'/releases/download/'+tag+'/'+asset.name,asset.size,asset.sha256);
console.log('PASS Published release 143: all four anonymous downloads match the tested Windows build');
