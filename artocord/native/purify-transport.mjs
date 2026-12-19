/* SPDX-License-Identifier: GPL-3.0-or-later */
import {createHash} from 'node:crypto';
import original from './purify.json' with {type:'json'};

// The exact PURIFY input and the generated JS are pinned separately. No native
// code, transport authentication, mute state, PTT or VAD threshold is edited.
const before=original.find(f=>f.name==='index.js');
const sha=b=>createHash('sha256').update(b).digest('hex');
const after={name:'index.js',size:68690,sha256:'02298e7533dd684ab1c43e0988b0ed1950140937cf92d609c7d0b3367de976f6'};
export const rawFiles=original.map(f=>f===before?after:f);
function once(source,from,to){
    const split=source.split(from);
    if(split.length!==2)throw Error('إصدار ملف الصوت ما يطابق kyvecord.');
    return split.join(to);
}

// This runs at the last JS boundary, after plug-ins and encoder presets. Only
// change capture options on an ordinary mic. Never add capture settings to a
// video-only delta. Keep the native shape (boolean or object) of AGC settings.
const policy=`
function kyveCaptureOptions(input) {
  if (!input || typeof input !== 'object' || input.streamUserId || input.isStream ||
      (input.context && input.context !== 'default')) return input;
  const out = {...input};
  const flags = ['echoCancellation','builtInEchoCancellation','echoCancellationPreEcho',
    'noiseSuppression','noiseCancellation','noiseCancellationDuringProcessing',
    'noiseCancellationAfterProcessing','autoGainControl','highpassFilter',
    'experimentalNoiseCancellation','experimentalEchoCancellation','suppressKeyboardNoise'];
  let capture = false;
  for (const k of flags) {
    if (typeof input[k] === 'boolean') { out[k] = false; capture = true; }
  }
  for (const k of ['automaticGainControl', 'automaticGainControlConfig']) {
    const cfg = input[k];
    if (typeof cfg === 'boolean') { out[k] = false; capture = true; }
    else if (cfg && typeof cfg === 'object' && !Array.isArray(cfg)) {
      const clean = {...cfg};
      for (const f of ['enabled','enableAnalog','enableDigital','useAGC2']) {
        if (typeof cfg[f] === 'boolean') clean[f] = false;
      }
      out[k] = clean;
      capture = true;
    }
  }
  if (typeof input.bypassSystemProcessing === 'boolean') out.bypassSystemProcessing = true;
  if (capture || input.audioEncoder) {
    out.echoCancellation = out.noiseSuppression = out.noiseCancellation = false;
    out.noiseCancellationDuringProcessing = out.noiseCancellationAfterProcessing = false;
    if (!Object.hasOwn(input,'automaticGainControl')) out.automaticGainControl = false;
  }
  if (input.audioEncoder && input.audioEncoder.params) {
    const params = {...input.audioEncoder.params, noLaceEnabled:false,
      noiseSuppression:false, echoCancellation:false, autoGainControl:false,
      highpassFilter:false, experimentalNoiseCancellation:false, audioProcessing:false};
    out.audioEncoder = {...input.audioEncoder,params};
  }
  return out;
}
`.replace(/\r\n/g,'\n');

export function renderRawIndex(bytes){
    if(bytes.length!==before.size||sha(bytes)!==before.sha256)throw Error('بصمة ملف الصوت غير مطابقة.');
    let s=bytes.toString('utf8').replace(/\r\n/g,'\n');
    s=once(s,'function bindConnectionInstance(instance) {',policy+'\nfunction bindConnectionInstance(instance, kyveMic = false) {');
    s=once(s,'  return instance.setTransportOptions(options);','  return instance.setTransportOptions(kyveMic ? kyveCaptureOptions(options) : options);');
    s=once(s,'  return bindConnectionInstance(instance);',
        "  const mic = !connectionOptions?.streamUserId && !connectionOptions?.isStream && (!connectionOptions?.context || connectionOptions.context === 'default');\n  return bindConnectionInstance(instance, mic);");
    s=once(s,'VoiceEngine.createOwnStreamConnectionWithOptions = VoiceEngine.createVoiceConnectionWithOptions;',
        'VoiceEngine.createOwnStreamConnectionWithOptions = function (userId, options, cb) {\n  return bindConnectionInstance(new VoiceEngine.VoiceConnection(userId, options, cb));\n};');
    return Buffer.from(s);
}

export function rawSource(read){
    return (name,size)=>name==='index.js'?renderRawIndex(read(name,before.size)):read(name,size);
}
