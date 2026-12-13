/* SPDX-License-Identifier: GPL-3.0-or-later */
const {app,BrowserWindow}=require("electron");const fs=require("node:fs");const path=require("node:path");
app.commandLine.appendSwitch("use-fake-device-for-media-stream");app.commandLine.appendSwitch("use-fake-ui-for-media-stream");app.commandLine.appendSwitch("autoplay-policy","no-user-gesture-required");app.commandLine.appendSwitch("disable-gpu");app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 const html=path.join(process.env.ARTOCORD_STEREO_TMP,"fixture.html");fs.writeFileSync(html,"<!doctype html><title>Isolated stereo test</title>");await win.loadFile(html);
 await win.webContents.executeJavaScript(fs.readFileSync(process.env.ARTOCORD_STEREO_BUNDLE,"utf8"));
 const result=await win.webContents.executeJavaScript("("+String(async function(){
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const wait=async fn=>{const end=Date.now()+12000;while(!fn()){if(Date.now()>end)throw Error("WebRTC test timeout");await new Promise(r=>setTimeout(r,30));}};
  const input=new AudioContext({sampleRate:48000,sinkId:{type:"none"}});await input.resume();
  const left=input.createOscillator(),right=input.createOscillator();left.frequency.value=440;right.frequency.value=880;
  const merge=input.createChannelMerger(2),gainLeft=input.createGain(),gainRight=input.createGain();gainLeft.gain.value=.08;gainRight.gain.value=.08;
  left.connect(gainLeft).connect(merge,0,0);right.connect(gainRight).connect(merge,0,1);left.start();right.start();
  const source=input.createMediaStreamDestination();merge.connect(source);
  const sourceProbe=input.createAnalyser(),drive=input.createGain();drive.gain.value=0;merge.connect(sourceProbe).connect(drive).connect(input.destination);
  let fixture=source.stream;
  const gum=async()=>fixture;const devices={getUserMedia:gum};
  class SilentContext extends AudioContext{constructor(options={}){super({...options,sinkId:{type:"none"}});}}
  const scope={navigator:{mediaDevices:devices},RTCPeerConnection,AudioContext:SilentContext,MediaStream};
  const engine=Stereo.createStereoEngine(scope,()=>({enabled:true,raw:false,duplicateMono:true}));
  const stream=await devices.getUserMedia({audio:{deviceId:{exact:"fixture-device"}}});
  check(engine.status().inputChannels===2,"Synthetic stereo source must retain two channels");
  const sender=new RTCPeerConnection({iceServers:[]}),receiver=new RTCPeerConnection({iceServers:[]});
  let incoming;receiver.ontrack=e=>{incoming=e.streams[0]||new MediaStream([e.track]);};
  sender.addTrack(stream.getAudioTracks()[0],stream);
  await sender.setLocalDescription(await sender.createOffer());await wait(()=>sender.iceGatheringState==="complete");
  check(sender.localDescription.sdp.includes("stereo=1"),"Offer must negotiate Opus stereo");
  await receiver.setRemoteDescription(sender.localDescription);await receiver.setLocalDescription(await receiver.createAnswer());await wait(()=>receiver.iceGatheringState==="complete");
  await sender.setRemoteDescription(receiver.localDescription);await wait(()=>incoming&&receiver.connectionState==="connected");
  // Record the received PCM through the browser media pipeline. The CI machine has no physical output device.
  const playback=new Audio();playback.srcObject=incoming;playback.volume=0;document.body.appendChild(playback);await playback.play().catch(()=>{});
  const recorder=new MediaRecorder(incoming,{mimeType:"audio/webm;codecs=opus",audioBitsPerSecond:128000}),chunks=[];
  recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
  const recorded=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=reject;});
  recorder.start();await new Promise(resolve=>setTimeout(resolve,2200));recorder.stop();await recorded;
  const decoder=new OfflineAudioContext(2,1,48000),pcm=await decoder.decodeAudioData(await new Blob(chunks).arrayBuffer());
  check(pcm.numberOfChannels===2,"Remote audio must decode into two channels, got "+pcm.numberOfChannels);
  const amplitude=(channel,hz)=>{const samples=pcm.getChannelData(channel),count=Math.min(samples.length,48000),offset=samples.length-count;let re=0,im=0;for(let n=0;n<count;n++){const phase=2*Math.PI*hz*n/pcm.sampleRate;re+=samples[offset+n]*Math.cos(phase);im+=samples[offset+n]*Math.sin(phase);}return 20*Math.log10(Math.max(1e-12,Math.hypot(re,im)/count));};
  const levels={left440:amplitude(0,440),left880:amplitude(0,880),right440:amplitude(1,440),right880:amplitude(1,880)};
  check(levels.left440>levels.left880+15&&levels.right880>levels.right440+15,"Received stereo separation failed: "+JSON.stringify(levels));
  recorder.stream.getTracks().forEach(track=>track.stop());playback.pause();playback.srcObject=null;playback.remove();
  sender.close();receiver.close();stream.getTracks().forEach(t=>t.stop());left.stop();right.stop();await input.close();
  fixture=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{exact:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  // Chromium fake devices report stereo even for an exact mono request. Shim only this fixture metadata to exercise mono conversion and real graph cleanup.
  const monoInput=fixture.getAudioTracks()[0],monoSettings=monoInput.getSettings.bind(monoInput);monoInput.getSettings=()=>({...monoSettings(),channelCount:1});
  const mono=await devices.getUserMedia({audio:true});check(engine.status().mode==="dual-mono","One-channel input must be labeled duplicated mono: "+JSON.stringify({input:fixture.getAudioTracks()[0].getSettings(),status:engine.status(),stereoLevels:levels}));
  check(mono.getAudioTracks()[0].getSettings().channelCount===2,"Duplicated mono must have two output channels");
  const cloned=mono.getAudioTracks()[0].clone();mono.getTracks().forEach(t=>t.stop());check(engine.status().activeGraphs===1,"Cloned output must retain its source");
  cloned.stop();check(engine.status().activeGraphs===0,"Stopping the last clone must release its audio graph");fixture.getTracks().forEach(track=>track.stop());
  engine.stop();check(devices.getUserMedia===gum,"Engine must restore capture function on stop");
  return {status:"passed",leftHz:440,rightHz:880,minimumSeparationDb:15,levels,monoDuplication:"passed",cloneCleanup:"passed"};
 })+")()");
 fs.writeFileSync(path.join(process.env.ARTOCORD_STEREO_OUT,"stereo-smoke.json"),JSON.stringify(result,null,2));console.log("ARTOCORD_STEREO_WEBRTC_PASSED",JSON.stringify(result));win.destroy();app.exit(0);
}).catch(error=>{console.error(error.stack);app.exit(1);});
setTimeout(()=>{console.error("Stereo browser test exceeded 60 seconds");app.exit(1);},60000).unref();
