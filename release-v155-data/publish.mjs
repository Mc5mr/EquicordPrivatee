import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const repo='Mc5mr/EquicordPrivatee',tag='equicord-v25-155';
const input=resolve('release-v155-data'),output=resolve('release-v155');
const expected=JSON.parse(readFileSync(join(input,'verification.json'),'utf8'));
const manifest=JSON.parse(readFileSync(join(input,'manifest.json'),'utf8'));
const names=['Mc5mr-Equicord-Installer.exe','Mc5mr-Equicord-Installer.exe.sha256','desktop.asar','desktop.sha256'];
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.importRemoval.status,'complete-import-removal-passed');
assert.equal(manifest.pluginSearchInputFixed,true);
assert.equal(manifest.spatialUIFixed,false);
assert.equal(manifest.nativeSpatialPanning,false);
assert.equal(manifest.automaticLocalBlurRemoved,false);
assert.equal(manifest.echoAttachmentIncluded,false);
assert.equal(manifest.voiceCardsSource.commit,expected.voiceCommit);
assert.equal(manifest.voiceCardsSource.originalExecutableIncluded,false);
assert.equal(manifest.voiceCardsSource.noVoiceEngineChange,true);
assert.equal(manifest.voiceCardsSource.memoryBudgetBytes,16777216);
assert.equal(manifest.voiceCardsDSP.wasmMemoryBytes,16777216);
assert.equal(manifest.voiceCardsDSP.memoryGrowthAllowed,false);
assert.equal(manifest.maximumEchoAmount,100);
assert.equal(manifest.maximumOutputGain,2);
assert.equal(manifest.voiceCardsDSP.maximumOutputGain,2);
assert.equal(manifest.voiceCardsBrowserAudio.maximumOutputGain,2);
assert.equal(manifest.voiceCardsBrowserAudio.allSixCardsVerified,true);
assert.equal(manifest.voiceCardsBrowserAudio.cardResults.length,6);
assert.equal(manifest.voiceCardsSource.virtualMicrophones,true);
assert.equal(manifest.chatControls.status,'passed');
assert.deepEqual(manifest.chatControls.buttons,['FakeDM','SelfDestruct','StreamProof']);
assert.equal(manifest.chatControls.composerPlacement,true);
assert.equal(manifest.chatControls.duplicatePrevention,true);
assert.equal(manifest.afkRecovery.status,'passed');assert.equal(manifest.voiceHub.status,'passed');assert.equal(manifest.voiceHub.noTokenRequired,true);assert.equal(manifest.voiceHubUI.status,'passed');assert.equal(manifest.voiceHubUI.joinPermissionRecheck,true);assert.equal(manifest.voiceHubUI.stopCleanup,true);assert.ok(manifest.importRemoval.protectedNames.includes('Mc5mrVoiceHub'));assert.equal(manifest.afkRecovery.automationPaused,false);assert.equal(manifest.afkRecovery.manualStartOnly,true);assert.equal(manifest.afkRecovery.singleSessionPerAccount,true);assert.equal(manifest.afkRecovery.noInitialAuthRetry,true);assert.equal(manifest.afkRecovery.invalidSessionIsNotInvalidToken,true);assert.equal(manifest.afkRecovery.maxResumeAttempts,2);assert.equal(manifest.streamGuard.status,'passed');assert.equal(manifest.streamGuard.fullConversationBlur,true);assert.ok(manifest.importRemoval.protectedNames.includes('Mc5mrStreamGuard'));
assert.equal(manifest.afkRecovery.gatewayResume,true);
assert.equal(manifest.afkRecovery.nativeVoiceRecovery,true);
assert.equal(manifest.afkRecovery.boundedRetries,true);
assert.equal(manifest.afkRecovery.manualStopCancels,true);
assert.equal(manifest.afkRecovery.rateAndAuthHoldsPreserved,true);
assert.equal(manifest.voiceCardsSource.maximumEchoAmount,100);
assert.equal(manifest.voiceCardsDSP.maximumEchoAmount,100);
assert.deepEqual(manifest.voiceCardsDSP.silverLevels.map(x=>x.amount),[50,100]);
assert.ok(manifest.voiceCardsDSP.silverLevels[1].tailEnergy>manifest.voiceCardsDSP.silverLevels[0].tailEnergy*1.05);
assert.deepEqual(manifest.voiceCardsBrowserAudio.results.map(x=>x.amount),[0,20,50,100]);
assert.ok(manifest.voiceCardsBrowserAudio.results[3].tail>manifest.voiceCardsBrowserAudio.results[2].tail*1.05);
assert.equal(manifest.voiceCardsBrowserAudio.status,'passed');
assert.equal(manifest.voiceCardsUI.status,'passed');
assert.equal(manifest.voiceCardsUI.settingsModal,true);
assert.equal(manifest.voiceCardsUI.headerButton,true);
assert.equal(manifest.voiceCardsUI.strictDiscordFluxContract,true);
assert.equal(manifest.voiceCardsUI.echoLevelEQControls,true);
assert.equal(manifest.voiceCardsUI.subscriptionCleanup,true);
assert.equal(manifest.spatialAudioSilenceFix,false);
assert.equal(manifest.mainStartup.status,'passed');
assert.equal(manifest.mainStartup.reservedNativeCollisionRemoved,true);
assert.ok(manifest.mainStartup.files.find(file=>file.file==='dist/desktop/patcher.js'));
assert.ok(manifest.mainStartup.files.find(file=>file.file==='dist/desktop/preload.js'));
assert.equal(manifest.spatialAudioSource.nativeAudioMode,'native-distance-volume-with-experimental-pan');
assert.equal(manifest.spatialAudioSource.commit,expected.spatialCommit);
assert.equal(manifest.spatialAudioSource.authors[0].name,'Mc5mr');
assert.equal(manifest.spatialAudioSource.authors[0].id,'523157034141745153');
assert.equal(manifest.spatialAudioSource.noVoiceEngineChange,true);
assert.equal(manifest.voiceSignals.status,'passed');assert.equal(manifest.voiceSignals.noListeningClaim,true);assert.equal(manifest.voiceSignals.noHiddenStatusClaim,true);assert.equal(manifest.voiceHubUI.statusSignals,true);assert.equal(manifest.voiceSignals.explicitOfflineOnly,true);assert.equal(manifest.voiceSignals.rawSpeakingEvent,true);assert.equal(manifest.voiceSignals.zeroDurationRegression,true);assert.equal(manifest.voiceHubUI.inPage,true);assert.equal(manifest.voiceHubUI.noHeaderButton,true);assert.equal(manifest.voiceHubUI.fifthItemAfterQuests,true);assert.equal(manifest.spatialAudioRemoved,true);assert.ok(manifest.importRemoval.keepRemoved.includes('SpatialAudio'));assert.equal(manifest.voiceControls.status,'passed');assert.equal(manifest.silver153.status,'passed');assert.equal(manifest.voiceHub.parkedPanelCache,true);assert.equal(manifest.voiceHub.closedIdleNoTimers,true);
assert.equal(manifest.serverVoiceLab.status,'passed');assert.equal(manifest.serverVoiceLab.experimental,true);assert.equal(manifest.serverVoiceLab.ownAccountOnly,true);assert.equal(manifest.serverVoiceLab.permissionChecks,true);assert.equal(manifest.serverVoiceLab.remoteRedStateVerified,false);assert.equal(manifest.serverVoiceLab.remoteAudioVerified,false);assert.equal(manifest.serverVoiceLabUI.twoHeaderButtons,true);assert.equal(manifest.serverVoiceLabUI.redActiveIcons,true);assert.equal(manifest.serverVoiceLabUI.stopUnhooks,true);assert.ok(manifest.importRemoval.protectedNames.includes('Mc5mrServerVoiceLab'));
assert.equal(manifest.voicePerformance.status,'passed');assert.equal(manifest.voicePerformance.memoryBytes,16777216);assert.equal(manifest.voicePerformance.memoryGrowth,false);assert.equal(manifest.voicePerformance.totalDiscordMemoryMeasured,false);assert.equal(manifest.voicePerformance.idleLoudCoreParked,true);assert.equal(manifest.voicePerformance.neutralEqBypass,true);assert.equal(manifest.voiceCache.status,'passed');assert.equal(manifest.voiceCache.emptyChannelIndexRecovery,true);assert.equal(manifest.voiceCache.noPermissionBypass,true);assert.equal(manifest.voiceCache.allRoomScanOnlyOnRequest,true);assert.equal(manifest.voiceHubUI.fullHeightGridPortal,true);assert.equal(manifest.voiceHubUI.resizeVerified,true);assert.equal(manifest.voiceHubUI.emptyChannelIndexRecovery,true);assert.equal(manifest.voiceHubUI.noSpeakingDOMLayoutScans,true);
assert.equal(manifest.voiceHubUI.noServerIdleFrames,true);
assert.equal(manifest.importRemoval.importedPluginsRemaining,0);
assert.deepEqual(manifest.importRemoval.removedNames,expected.removedNames);
assert.deepEqual(manifest.importRemoval.keepRemoved,['MutualScanner','CrashHandlerEnhanced','SpatialAudio']);
assert.deepEqual(manifest.importRemoval.protectedNames,expected.protectedNames);
assert.equal(manifest.importRemoval.removedNames.length,59);
assert.equal(manifest.importRemoval.pluginImplementationsModified,false);
assert.equal(manifest.publicationAudit.status,'pattern-scan-passed');
assert.deepEqual(manifest.publicationAudit.credentialPatternFindings,[]);
assert.deepEqual(manifest.publicationAudit.forbiddenPaths,[]);
assert.equal(manifest.publicationAudit.installer.sha256,manifest.assets.find(a=>a.name==='Mc5mr-Equicord-Installer.exe').sha256);
assert.equal(manifest.antivirus.sources.engine,'Microsoft Defender Antivirus');
assert.equal(manifest.antivirus.sources.status,'completed-no-detections');
assert.equal(manifest.antivirus.package.status,'completed-no-detections');
for(const scan of [...manifest.antivirus.sources.scans,...manifest.antivirus.package.scans]){assert.equal(scan.completed,true);assert.equal(scan.exitCode,0);}
assert.equal(manifest.antivirus.package.scans.find(scan=>scan.type==='file').sha256,manifest.assets.find(a=>a.name==='Mc5mr-Equicord-Installer.exe').sha256);
assert.equal(manifest.tag_name,tag);assert.match(expected.sourceCommit,/^[a-f0-9]{40}$/);
assert.equal(manifest.sourceCommit,expected.sourceCommit);
assert.equal(manifest.baseline.url,'https://github.com/'+repo+'/releases/download/equicord-v25-154/Mc5mr-Equicord-Installer.exe');
assert.equal(manifest.baseline.sha256,'a7cac3c7f45b8e0627cec08b067a4962a4f1fe25068404666e53bf14797ab11c');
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
const baseline=await download(manifest.baseline.url,65415680,manifest.baseline.sha256);
const temporary=mkdtempSync(join(tmpdir(),'mc5mr-release154-'));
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
 gh('release','create',tag,...names.map(name=>join(output,name)),'--repo',repo,'--target',process.env.GITHUB_SHA,'--title','Mc5mr Equicord 155','--notes-file',join(input,'notes.md'),'--draft');
 release=findRelease();
}
verifyRelease(release);
if(release.draft){
 assert.equal(release.name,'Mc5mr Equicord 155');assert.match(release.target_commitish,/^[a-f0-9]{40}$/);
 const published=JSON.parse(gh('api','repos/'+repo+'/releases/'+release.id,'--method','PATCH','-F','draft=false','-f','make_latest=true'));
 assert.equal(published.draft,false);assert.equal(published.tag_name,tag);
}
verifyRelease(findRelease());assert.equal(findRelease().draft,false);
for(const asset of manifest.assets)await download('https://github.com/'+repo+'/releases/download/'+tag+'/'+asset.name,asset.size,asset.sha256);
console.log('PASS Published release 155: all four anonymous downloads match the tested Windows build');




