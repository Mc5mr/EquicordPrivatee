/* SPDX-License-Identifier: GPL-3.0-or-later */
const {app,BrowserWindow}=require("electron");const fs=require("node:fs");const path=require("node:path");
app.commandLine.appendSwitch("use-fake-device-for-media-stream");app.commandLine.appendSwitch("use-fake-ui-for-media-stream");app.commandLine.appendSwitch("mute-audio");app.commandLine.appendSwitch("autoplay-policy","no-user-gesture-required");app.commandLine.appendSwitch("disable-gpu");app.whenReady().then(async()=>{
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
  const analysis=new AudioContext({sampleRate:48000,sinkId:{type:"none"}});await analysis.resume();
  const incomingNode=analysis.createMediaStreamSource(incoming),split=analysis.createChannelSplitter(2),a=analysis.createAnalyser(),b=analysis.createAnalyser(),silent=analysis.createGain();
  a.fftSize=b.fftSize=4096;silent.gain.value=0;incomingNode.connect(split);split.connect(a,0);split.connect(b,1);a.connect(silent);b.connect(silent);silent.connect(analysis.destination);
  const measure=()=>{const binsA=new Float32Array(a.frequencyBinCount),binsB=new Float32Array(b.frequencyBinCount);a.getFloatFrequencyData(binsA);b.getFloatFrequencyData(binsB);const near=(bins,hz)=>{const i=Math.round(hz*4096/analysis.sampleRate);return Math.max(...bins.slice(i-1,i+2));};return{left440:near(binsA,440),left880:near(binsA,880),right440:near(binsB,440),right880:near(binsB,880)};};
  let levels;try{await wait(()=>{levels=measure();return levels.left440>levels.left880+15&&levels.right880>levels.right440+15;});}catch(error){const probe=new Float32Array(sourceProbe.fftSize);sourceProbe.getFloatTimeDomainData(probe);const outbound=[...await sender.getStats()].map(x=>x[1]).filter(x=>["outbound-rtp","media-source"].includes(x.type));throw Error(error.message+" "+JSON.stringify({sourcePeak:Math.max(...probe),outbound,levels,inputTime:input.currentTime,analysisTime:analysis.currentTime,inputState:input.state,analysisState:analysis.state,settings:stream.getAudioTracks()[0].getSettings(),offer:sender.localDescription.sdp.split(String.fromCharCode(13,10)).filter(x=>x.startsWith("a=fmtp:")),answer:receiver.localDescription.sdp.split(String.fromCharCode(13,10)).filter(x=>x.startsWith("a=fmtp:"))}));}
  sender.close();receiver.close();stream.getTracks().forEach(t=>t.stop());left.stop();right.stop();await input.close();await analysis.close();
  const monoContext=new AudioContext({sinkId:{type:"none"}}),monoSource=monoContext.createMediaStreamDestination();monoSource.channelCount=1;
  const osc=monoContext.createOscillator();osc.connect(monoSource);osc.start();await monoContext.resume();fixture=monoSource.stream;
  const mono=await devices.getUserMedia({audio:true});check(engine.status().mode==="dual-mono","One-channel input must be labeled duplicated mono");
  check(mono.getAudioTracks()[0].getSettings().channelCount===2,"Duplicated mono must have two output channels");
  const cloned=mono.getAudioTracks()[0].clone();mono.getTracks().forEach(t=>t.stop());check(engine.status().activeGraphs===1,"Cloned output must retain its source");
  cloned.stop();check(engine.status().activeGraphs===0,"Stopping the last clone must release its audio graph");osc.stop();await monoContext.close();
  engine.stop();check(devices.getUserMedia===gum,"Engine must restore capture function on stop");
  return {status:"passed",leftHz:440,rightHz:880,minimumSeparationDb:15,levels,monoDuplication:"passed",cloneCleanup:"passed"};
 })+")()");
 fs.writeFileSync(path.join(process.env.ARTOCORD_STEREO_OUT,"stereo-smoke.json"),JSON.stringify(result,null,2));console.log("ARTOCORD_STEREO_WEBRTC_PASSED",JSON.stringify(result));win.destroy();app.exit(0);
}).catch(error=>{console.error(error.stack);app.exit(1);});
setTimeout(()=>{console.error("Stereo browser test exceeded 60 seconds");app.exit(1);},60000).unref();
