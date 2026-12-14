/* SPDX-License-Identifier: GPL-3.0-or-later */
import {stereoSdp}from './stereo.mjs';
const integer=(value,min,max)=>Number.isFinite(value)?Math.min(max,Math.max(min,Math.round(value))):undefined;
export function audioPreferences(constraints,profile={}){
 if(!constraints?.audio)return constraints;
 const audio=typeof constraints.audio==='object'?constraints.audio:{};
 if(audio.mandatory?.chromeMediaSource||audio.chromeMediaSource)return constraints;
 const next={...audio};let changed=false;
 if(profile.channelsEnabled){const n=integer(profile.channels,1,2);if(n){next.channelCount={ideal:n};changed=true;}}
 if(profile.rateEnabled){const n=integer(profile.rate,8000,192000);if(n){next.sampleRate={ideal:n};changed=true;}}
 return changed?{...constraints,audio:next}:constraints;
}
export function screenPreferences(constraints,profile={},legacy=false){
 if(!constraints?.video)return constraints;
 const video=typeof constraints.video==='object'?constraints.video:{},next={...video};
 const target=legacy?{...(video.mandatory??{})}:next;let changed=false;
 for(const [enabled,key,value,min,max]of [
  [profile.resolutionEnabled,'width',profile.width,320,7680],
  [profile.resolutionEnabled,'height',profile.height,180,4320],
  [profile.framerateEnabled,'frameRate',profile.framerate,1,240]
 ]){
  const n=integer(value,min,max);if(!enabled||!n)continue;
  if(legacy){const oldKey={width:'maxWidth',height:'maxHeight',frameRate:'maxFrameRate'}[key];target[oldKey]=n;}
  else next[key]={ideal:n,max:n};
  changed=true;
 }
 if(legacy)next.mandatory=target;
 return changed?{...constraints,video:next}:constraints;
}
export function createMediaPreferences(scope,options){
 let active=true;const restores=new Set(),peers=new Set(),tracks=new Set(),baselines=new WeakMap(),kinds=new WeakMap(),senderPeers=new WeakMap(),owned=new Map();
 const profile=kind=>kind==='microphone'?options.microphone?.()??{}:kind==='screen-audio'?options.screenAudio?.()??{}:options.screenshare?.()??{};
 const patch=(obj,key,make)=>{if(typeof obj?.[key]!=='function')return;const original=obj[key],wrapped=make(original);obj[key]=wrapped;restores.add(()=>{if(obj[key]===wrapped)obj[key]=original;});};
 function remember(track,kind,baseline){
  if(!track||kinds.has(track))return;for(const value of tracks)if(value.readyState==='ended')tracks.delete(value);tracks.add(track);kinds.set(track,kind);baselines.set(track,baseline??track.getConstraints?.()??{});
  const original=track.clone;
  if(typeof original==='function'){const clone=function(){const result=original.call(this);remember(result,kind,baselines.get(track));return result;};track.clone=clone;track.addEventListener?.('ended',()=>{tracks.delete(track);if(track.clone===clone)track.clone=original;},{once:true});}
 }
 function rememberStream(stream,screen,constraints){
  for(const track of stream.getTracks()){if(track.kind==='video'&&!screen)continue;remember(track,track.kind==='video'?'screen':screen?'screen-audio':'microphone',typeof (track.kind==='video'?constraints?.video:constraints?.audio)==='object'?(track.kind==='video'?constraints.video:constraints.audio):{});}
  return stream;
 }
 function forget(sender,record){
  if(!sender?.getParameters||!sender?.setParameters)return;
  try{const p=sender.getParameters();let changed=false;
   p.encodings?.forEach((encoding,i)=>{if(encoding.maxBitrate===record.written){const old=record.original[i];if(old===undefined)delete encoding.maxBitrate;else encoding.maxBitrate=old;changed=true;}});
   if(changed)void sender.setParameters(p).catch(()=>{});
  }catch{}
 }
 async function applySender(sender){
  const track=sender?.track,kind=track&&kinds.get(track);
  if(!kind||!sender.getParameters||!sender.setParameters)return;
  const p=profile(kind),value=kind==='screen'?(p.videoBitrateEnabled?integer(p.videoBitrate,100,10000):undefined):(p.voiceBitrateEnabled?integer(p.voiceBitrate,8,512):undefined);
  const before=owned.get(sender);
  if(!value){if(before){forget(sender,before);owned.delete(sender);}return;}
  try{const params=sender.getParameters();if(!params.encodings?.length)return;
   if(before?.busy)return;
   const record=before??{original:params.encodings.map(e=>e.maxBitrate),written:value*1000,busy:false};
   if(params.encodings.every(e=>e.maxBitrate===value*1000))return;
   record.written=value*1000;record.busy=true;owned.set(sender,record);
   for(const encoding of params.encodings)encoding.maxBitrate=record.written;
   try{await sender.setParameters(params);}finally{record.busy=false;}
   if(!active){forget(sender,record);owned.delete(sender);}
  }catch{}
 }
 function applyPeer(pc){if(!active)return;for(const sender of pc.getSenders?.()??[]){senderPeers.set(sender,pc);void applySender(sender);}}
 function watch(pc){
  if(peers.has(pc))return;peers.add(pc);
  const cleanup=()=>{pc.removeEventListener?.('connectionstatechange',update);pc.removeEventListener?.('signalingstatechange',close);restores.delete(cleanup);};
  const update=()=>applyPeer(pc),close=()=>{if(pc.connectionState==='closed'||pc.signalingState==='closed'){cleanup();peers.delete(pc);for(const [sender]of owned)if(senderPeers.get(sender)===pc)owned.delete(sender);}};
  pc.addEventListener?.('connectionstatechange',update);pc.addEventListener?.('signalingstatechange',close);
  restores.add(cleanup);
 }
 function preferCodec(pc){
  const name=profile('screen').videoCodec;
  if(!profile('screen').videoCodecEnabled||typeof name!=='string')return;
  const codecs=scope.RTCRtpSender?.getCapabilities?.('video')?.codecs??[];
  const wanted=codecs.filter(c=>c.mimeType.toLowerCase()==='video/'+name.toLowerCase());
  if(!wanted.length)return;
  for(const tx of pc.getTransceivers?.()??[])if(kinds.get(tx.sender?.track)==='screen'&&tx.setCodecPreferences)try{tx.setCodecPreferences([...wanted,...codecs.filter(c=>!wanted.includes(c))]);}catch{}
 }
 function description(pc,value){
  if(!active||!value?.sdp)return value;
  const audio=(pc.getSenders?.()??[]).map(s=>s.track&&kinds.get(s.track)).find(k=>k==='microphone'||k==='screen-audio'),p=audio&&profile(audio);
  return p?.channelsEnabled&&p.channels===2?{type:value.type,sdp:stereoSdp(value.sdp)}:value;
 }
 const rtc=scope.RTCPeerConnection?.prototype;
 for(const method of ['createOffer','createAnswer'])patch(rtc,method,original=>function(...args){if(!active)return original.apply(this,args);watch(this);preferCodec(this);if(typeof args[0]==='function'){const callback=args[0];args[0]=v=>callback(description(this,v));return original.apply(this,args);}const result=original.apply(this,args);return result?.then?result.then(v=>description(this,v)):result;});
 patch(rtc,'setLocalDescription',original=>function(...args){if(!active)return original.apply(this,args);watch(this);if(args[0])args[0]=description(this,args[0]);const result=original.apply(this,args);if(result?.then)return result.then(v=>{applyPeer(this);return v;});return result;});
 for(const method of ['addTrack','addTransceiver'])patch(rtc,method,original=>function(...args){const result=original.apply(this,args);if(active){watch(this);applyPeer(this);}return result;});
 patch(scope.RTCRtpSender?.prototype,'replaceTrack',original=>function(...args){const result=original.apply(this,args);if(result?.then)return result.then(value=>{if(active)void applySender(this);return value;});return result;});
 const devices=scope.navigator?.mediaDevices;
 for(const method of ['getUserMedia','getDisplayMedia'])patch(devices,method,original=>async function(constraints){
  if(!active)return original.call(this,constraints);
  const source=constraints?.video?.mandatory?.chromeMediaSource??constraints?.video?.chromeMediaSource??constraints?.audio?.mandatory?.chromeMediaSource;
  const screen=method==='getDisplayMedia'||!!source;
  const adjusted=screen?screenPreferences(constraints,profile('screen'),!!source):audioPreferences(constraints,profile('microphone'));
  let stream;
  try{stream=await original.call(this,adjusted);}catch(error){if(adjusted===constraints||error.name!=='OverconstrainedError')throw error;stream=await original.call(this,constraints);}
  if(active)rememberStream(stream,screen,constraints);return stream;
 });
 return {reapply(){
  if(!active)return;
  for(const track of tracks){if(track.readyState==='ended'){tracks.delete(track);continue;}const kind=kinds.get(track);let value;
   if(kind==='microphone')value=audioPreferences({audio:baselines.get(track)??{}},profile(kind)).audio;
   if(kind==='screen')value=screenPreferences({video:baselines.get(track)??{}},profile(kind)).video;
   if(value&&track.applyConstraints)void track.applyConstraints(value).catch(()=>{});
  }
  for(const pc of peers)applyPeer(pc);
 },stop(){active=false;for(const restore of [...restores].reverse())restore();for(const [sender,value]of owned)forget(sender,value);owned.clear();peers.clear();tracks.clear();}};
}
