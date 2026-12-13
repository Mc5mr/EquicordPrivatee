/* SPDX-License-Identifier: GPL-3.0-or-later */
/** RFC 7587 stereo preferences. No bitrate, encryption or moderation changes. */
export function stereoSdp(sdp) {
 if(typeof sdp!=="string") return sdp;
 const eol=sdp.includes("\r\n")?"\r\n":"\n";
 const lines=sdp.split(eol); let audio=false, opus=new Set();
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(line.startsWith("m=")){audio=line.startsWith("m=audio ");opus=new Set();}
  if(!audio)continue;
  const codec=line.match(/^a=rtpmap:(\d+) opus\/48000(?:\/2)?$/i);
  if(codec)opus.add(codec[1]);
  const fmt=line.match(/^a=fmtp:(\d+)\s+(.*)$/);
  if(fmt&&opus.has(fmt[1])){
   const params=fmt[2].split(";").map(x=>x.trim()).filter(x=>x&&!/^(?:sprop-)?stereo\s*=/i.test(x));
   lines[i]="a=fmtp:"+fmt[1]+" "+[...params,"stereo=1","sprop-stereo=1"].join(";");
  }
 }
 // An Opus rtpmap without an fmtp line is valid; add preferences in its audio section.
 let end=lines.length;
 for(let i=lines.length-1;i>=0;i--)if(lines[i].startsWith("m=")){
  if(lines[i].startsWith("m=audio ")){
   const section=lines.slice(i,end),ids=section.map(x=>x.match(/^a=rtpmap:(\d+) opus\/48000(?:\/2)?$/i)?.[1]).filter(Boolean);
   for(const id of ids)if(!section.some(x=>x.startsWith("a=fmtp:"+id+" ")))lines.splice(i+1,0,"a=fmtp:"+id+" stereo=1;sprop-stereo=1");
  }end=i;
 }
 return lines.join(eol);
}
export function microphoneConstraints(constraints,raw=false) {
 if(!constraints?.audio)return constraints;
 const audio=typeof constraints.audio==="object"?constraints.audio:{};
 // Screen capture has its own media lifecycle; do not touch its audio.
 if(audio.mandatory?.chromeMediaSource||audio.chromeMediaSource)return constraints;
 return {...constraints,audio:{...audio,channelCount:{ideal:2},...(raw?{echoCancellation:false,noiseSuppression:false,autoGainControl:false}:{})}};
}
export function createStereoEngine(scope,options,changed=()=>{}) {
 let active=true,last={inputChannels:0,outputChannels:0,mode:"waiting",error:""};
 const restores=[],graphs=new Set();
 const status=()=>({...last,activeGraphs:graphs.size});
 const report=data=>{last={...last,...data};changed(status());};
 const patch=(object,key,make)=>{if(typeof object?.[key]!=="function")return;const original=object[key],wrapped=make(original);object[key]=wrapped;restores.push(()=>{if(object[key]===wrapped)object[key]=original;});};
 const isEnabled=()=>active&&!!options().enabled;
 const description=value=>value?.sdp?{type:value.type,sdp:stereoSdp(value.sdp)}:value;
 const rtc=scope.RTCPeerConnection?.prototype;
 for(const method of ["createOffer","createAnswer"])patch(rtc,method,original=>function(...args){
  if(!isEnabled())return original.apply(this,args);
  if(typeof args[0]==="function"){const done=args[0];args[0]=value=>done(description(value));return original.apply(this,args);}
  return original.apply(this,args).then(value=>isEnabled()?description(value):value);
 });
 for(const method of ["setLocalDescription","setRemoteDescription"])patch(rtc,method,original=>function(...args){
  if(isEnabled()&&args[0])args[0]=description(args[0]);return original.apply(this,args);
 });
 function dualMono(stream,track) {
  if(graphs.size>=8)throw Error("Stereo capture limit reached. Reconnect the voice channel.");
  const context=new scope.AudioContext(),source=context.createMediaStreamSource(new scope.MediaStream([track])),destination=context.createMediaStreamDestination();
  destination.channelCount=2;destination.channelCountMode="explicit";source.connect(destination);
  const outputs=new Set();let disposed=false;
  const graph={close:()=>{if(disposed)return;disposed=true;source.disconnect();destination.disconnect();void context.close().catch(()=>{});track.stop();graphs.delete(graph);report({});}};
  const stopped=()=>{for(const output of [...outputs])output.stop();graph.close();};
  track.addEventListener("ended",stopped,{once:true});graphs.add(graph);
  function wrap(output){
   outputs.add(output);const stop=output.stop.bind(output),clone=output.clone.bind(output);
   output.stop=()=>{if(!outputs.delete(output))return;stop();if(!outputs.size){track.removeEventListener("ended",stopped);graph.close();}};
   output.clone=()=>wrap(clone());
   // Keep device selection constraints on the actual input, not the synthetic output.
   output.getConstraints=()=>track.getConstraints();
   output.getCapabilities=()=>({...track.getCapabilities(),channelCount:{min:2,max:2}});
   output.applyConstraints=async value=>{await track.applyConstraints(value);};
   const settings=output.getSettings.bind(output);
   output.getSettings=()=>({...track.getSettings(),...settings(),deviceId:track.getSettings().deviceId,channelCount:2});
   output.enabled=track.enabled;return output;
  }
  const output=wrap(destination.stream.getAudioTracks()[0]);
  void context.resume().catch(error=>report({error:error.message}));
  return new scope.MediaStream([output,...stream.getVideoTracks()]);
 }
 patch(scope.navigator?.mediaDevices,"getUserMedia",original=>async function(constraints){
  if(!isEnabled()||!constraints?.audio)return original.call(this,constraints);
  const settings=options(),adjusted=microphoneConstraints(constraints,settings.raw);
  if(adjusted===constraints)return original.call(this,constraints);
  let stream;
  try{stream=await original.call(this,adjusted);}
  catch(error){
   // Permission and device errors must retain their normal behavior.
   if(error.name!=="OverconstrainedError")throw error;
   stream=await original.call(this,constraints);
  }
  if(!isEnabled())return stream;
  const track=stream.getAudioTracks()[0];if(!track)return stream;
  const channels=track.getSettings().channelCount||0;
  report({inputChannels:channels,outputChannels:channels,mode:channels>=2?"stereo":"mono",error:""});
  if(channels===1&&settings.duplicateMono){
   try {stream=dualMono(stream,track);report({outputChannels:2,mode:"dual-mono"});}
   catch(error){report({error:error.message});}
  }
  return stream;
 });
 return {status,stop(){active=false;for(const restore of restores.reverse())restore();/* Active tracks end with the call, preserving the current voice connection. */}};
}
