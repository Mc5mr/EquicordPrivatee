/* SPDX-License-Identifier: GPL-3.0-or-later */
import assert from 'node:assert/strict';
import vm from 'node:vm';

// Run only the verified JS connection adapter. No DLLs, files, credentials,
// Discord connection or microphone access are needed by this fixture.
export function testTransport(source) {
    const start=source.indexOf('function kyveCaptureOptions(');
    const end=source.indexOf('function bindSpeedTestConnectionInstance(');
    assert.ok(start>=0&&end>start);
    const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
    const test=`
    const isElectronRenderer=false;
    class Connection {setTransportOptions(opts){return opts;}}
    const VoiceEngine={VoiceConnection:Connection,VoiceReplayConnection:Connection};
    ${source.slice(start,end)}
    const input=()=>({noiseSuppression:true,echoCancellation:true,builtInEchoCancellation:true,
        noiseCancellation:true,noiseCancellationAfterProcessing:true,noiseCancellationDuringProcessing:true,
        automaticGainControl:true,automaticGainControlConfig:{enabled:true,enableAnalog:true,
        enableDigital:true,useAGC2:true,other:43},bypassSystemProcessing:false,
        inputMode:'PUSH_TO_TALK',inputModeOptions:{threshold:-30},ducking:4,selfMute:true,selfDeaf:true});
    const voice=VoiceEngine.createVoiceConnectionWithOptions('me',{context:'default'});
    const first=voice.setTransportOptions(input());
    const refresh=voice.setTransportOptions({noiseCancellationDuringProcessing:true});
    const encoder=voice.setTransportOptions({audioEncoder:{params:{}}});
    const screen=VoiceEngine.createOwnStreamConnectionWithOptions('me',{}).setTransportOptions(input());
    const replay=VoiceEngine.createReplayConnection(1,null,{}).setTransportOptions(input());
    const stream=VoiceEngine.createVoiceConnectionWithOptions('me',{context:'stream'}).setTransportOptions(input());
    const video=voice.setTransportOptions({videoCodec:'h264'});
    JSON.stringify({first,refresh,screen,replay,stream,video,stereo:encoder.audioEncoder.params.stereo,
        noLace:encoder.audioEncoder.params.noLaceEnabled});`;
    const {first,refresh,screen,replay,stream,video,stereo,noLace}=JSON.parse(vm.runInContext(test,context,{timeout:2500}));
    for(const flag of ['echoCancellation','noiseSuppression','builtInEchoCancellation','noiseCancellation',
        'noiseCancellationDuringProcessing','noiseCancellationAfterProcessing','automaticGainControl'])assert.equal(first[flag],false,flag);
    assert.deepEqual(first.automaticGainControlConfig,{enabled:false,enableAnalog:false,enableDigital:false,useAGC2:false,other:43});
    assert.equal(first.bypassSystemProcessing,true);
    assert.equal(first.inputMode,'PUSH_TO_TALK');assert.equal(first.inputModeOptions.threshold,-30);
    assert.ok(first.selfMute&&first.selfDeaf);assert.equal(first.ducking,4);
    assert.equal(refresh.noiseCancellationDuringProcessing,false);
    assert.equal(stereo,1);assert.equal(noLace,false);
    for(const other of [screen,replay,stream])assert.ok(other.noiseSuppression&&other.echoCancellation&&other.automaticGainControl);
    assert.ok(!Object.hasOwn(video,'noiseSuppression'));
}
