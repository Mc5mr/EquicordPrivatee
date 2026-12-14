/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';
import {audioPreferences,screenPreferences,createMediaPreferences}from '../common/media-preferences.mjs';
const flush=()=>new Promise(r=>setTimeout(r,0));
test('microphone preferences preserve device and camera constraints and leave screen audio untouched',()=>{
 const input={audio:{deviceId:{exact:'chosen'},echoCancellation:true},video:{deviceId:'camera'}},result=audioPreferences(input,{channelsEnabled:true,channels:2,rateEnabled:true,rate:48000});
 assert.deepEqual(result.audio.deviceId,input.audio.deviceId);assert.equal(result.video,input.video);assert.equal(result.audio.echoCancellation,true);assert.equal(result.audio.sampleRate.ideal,48000);assert.equal(result.audio.channelCount.ideal,2);
 const screen={audio:{mandatory:{chromeMediaSource:'desktop'}}};assert.equal(audioPreferences(screen,{channelsEnabled:true,channels:2}),screen);assert.equal(audioPreferences(input,{}),input);
});
test('screen preferences preserve capture source and apply bounded ideal constraints',()=>{
 const input={audio:true,video:{mandatory:{chromeMediaSource:'desktop',chromeMediaSourceId:'chosen-window'}}},p={resolutionEnabled:true,width:1920,height:1080,framerateEnabled:true,framerate:60};
 const legacy=screenPreferences(input,p,true);assert.equal(legacy.video.mandatory.chromeMediaSourceId,'chosen-window');assert.equal(legacy.video.mandatory.maxWidth,1920);assert.equal(legacy.video.mandatory.maxFrameRate,60);assert.equal(legacy.audio,true);
 const modern=screenPreferences({video:true,audio:true},p);assert.deepEqual(modern.video.frameRate,{ideal:60,max:60});assert.equal(modern.video.width.exact,undefined);
});
test('real API lifecycle applies only owned microphone/share tracks, clones and reversible sender caps',async()=>{
 class Track extends EventTarget{constructor(kind='audio'){super();this.kind=kind;this.readyState='live';}clone(){return new Track(this.kind);}getConstraints(){return {deviceId:{exact:'chosen'}};}applyConstraints(v){this.constraints=v;return Promise.resolve();}}
 class Sender{constructor(track){this.track=track;this.params={encodings:[{maxBitrate:64000}],transactionId:'same'};}getParameters(){return structuredClone(this.params);}setParameters(p){assert.equal(p.transactionId,'same');this.params=p;return Promise.resolve();}replaceTrack(t){this.track=t;return Promise.resolve();}}
 class PC extends EventTarget{constructor(){super();this.senders=[];}getSenders(){return this.senders;}addTrack(track){const sender=new Sender(track);this.senders.push(sender);return sender;}createOffer(){return Promise.resolve({type:'offer',sdp:'m=audio 9 RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 useinbandfec=1\r\n'});}setLocalDescription(v){this.local=v;return Promise.resolve();}}
 const input=new Track(),camera=new Track('video'),display=new Track('video');let failPermission=false;
 const scope={RTCPeerConnection:PC,RTCRtpSender:Sender,navigator:{mediaDevices:{getUserMedia:async c=>{if(failPermission)throw Object.assign(Error('blocked'),{name:'NotAllowedError'});scope.capture=c;return {getTracks:()=>[input,camera]};},getDisplayMedia:async c=>{scope.display=c;return {getTracks:()=>[display]};}}}};
 const original=scope.navigator.mediaDevices.getUserMedia;
 let mic={channelsEnabled:true,channels:2,voiceBitrateEnabled:true,voiceBitrate:160};
 const runtime=createMediaPreferences(scope,{microphone:()=>mic,screenshare:()=>({resolutionEnabled:true,width:1920,height:1080,videoBitrateEnabled:true,videoBitrate:5000})});
 await scope.navigator.mediaDevices.getUserMedia({audio:{deviceId:'chosen'},video:true});const pc=new PC(),audio=pc.addTrack(input.clone()),webcam=pc.addTrack(camera);
 await flush();assert.equal(audio.params.encodings[0].maxBitrate,160000);assert.equal(webcam.params.encodings[0].maxBitrate,64000);
 const offer=await pc.createOffer();assert.match(offer.sdp,/stereo=1/);await pc.setLocalDescription(offer);
 await scope.navigator.mediaDevices.getDisplayMedia({video:true,audio:true});const share=pc.addTrack(display);await flush();assert.equal(share.params.encodings[0].maxBitrate,5000000);assert.equal(scope.display.video.width.ideal,1920);
 mic={voiceBitrateEnabled:false};runtime.reapply();await flush();assert.equal(audio.params.encodings[0].maxBitrate,64000);assert.deepEqual(input.constraints,{deviceId:'chosen'});assert.equal(input.constraints.channelCount,undefined);
 failPermission=true;await assert.rejects(()=>scope.navigator.mediaDevices.getUserMedia({audio:true}),{name:'NotAllowedError'});
 runtime.stop();await flush();assert.equal(scope.navigator.mediaDevices.getUserMedia,original);assert.equal(share.params.encodings[0].maxBitrate,64000);assert.equal(input.readyState,'live');
});
