/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';import assert from 'node:assert/strict';
import {stereoSdp,microphoneConstraints,createStereoEngine}from '../common/stereo.mjs';
test('Stereo changes only audio Opus preferences and is idempotent',()=>{
 const s=['v=0','m=audio 9 UDP/TLS/RTP/SAVPF 111 0','a=fmtp:111 minptime=10;stereo=0;useinbandfec=1','a=rtpmap:111 opus/48000/2','a=rtpmap:0 PCMU/8000','a=fingerprint:sha-256 ABC','m=video 9 UDP/TLS/RTP/SAVPF 111','a=rtpmap:111 VP8/90000','a=fmtp:111 stereo=0;foo=bar',''].join('\r\n');
 const out=stereoSdp(s);assert.match(out,/minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1/);assert.ok(out.endsWith('a=fmtp:111 stereo=0;foo=bar\r\n'));assert.ok(out.includes('a=fingerprint:sha-256 ABC'));assert.equal(stereoSdp(out),out);
 assert.match(stereoSdp('m=audio 9 RTP/AVP 111\na=rtpmap:111 opus/48000/2\n'),/a=fmtp:111 stereo=1;sprop-stereo=1/);
});
test('Microphone preferences preserve device, video, DSP and screen capture choices',()=>{
 const s={audio:{deviceId:{exact:'selected'},noiseSuppression:true},video:{deviceId:'camera'}};
 const out=microphoneConstraints(s);assert.deepEqual(out.audio.deviceId,s.audio.deviceId);assert.equal(out.audio.noiseSuppression,true);assert.deepEqual(out.video,s.video);assert.equal(s.audio.channelCount,undefined);
 assert.equal(microphoneConstraints(s,true).audio.noiseSuppression,false);
 const screen={audio:{mandatory:{chromeMediaSource:'desktop'}}};assert.equal(microphoneConstraints(screen,true),screen);
});
test('Disabled engine and stop preserve original media behavior and other wrappers',async()=>{
 let seen;const gum=async c=>{seen=c;return {getAudioTracks:()=>[]};};const rtc={createOffer:async()=>({type:'offer',sdp:'m=audio 9 RTP/AVP 111\na=rtpmap:111 opus/48000/2\n'})};
 const scope={navigator:{mediaDevices:{getUserMedia:gum}},RTCPeerConnection:{prototype:rtc}};const opts={enabled:false};const engine=createStereoEngine(scope,()=>opts);
 const input={audio:true};await scope.navigator.mediaDevices.getUserMedia(input);assert.equal(seen,input);assert.ok(!(await rtc.createOffer()).sdp.includes('stereo=1'));
 opts.enabled=true;await scope.navigator.mediaDevices.getUserMedia(input);assert.deepEqual(seen.audio.channelCount,{ideal:2});assert.match((await rtc.createOffer()).sdp,/stereo=1/);
 const later=async()=>{};rtc.createOffer=later;engine.stop();assert.equal(scope.navigator.mediaDevices.getUserMedia,gum);assert.equal(rtc.createOffer,later);
});
