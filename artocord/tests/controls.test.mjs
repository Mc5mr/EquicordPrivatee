import test from "node:test";
import assert from "node:assert/strict";
import {matchInput,selectInput} from "../native/suite/mic.mjs";
import {dmControls} from "../native/suite/dm.mjs";
test("mic uses Discord IDs and checks the selected device",async()=>{
    let id="default";
    const mic={id:"native",name:"USB Mic"};
    const store={getInputDeviceId:()=>id,getInputDevices:()=>[mic]};
    const device=matchInput(store,"web","USB Mic (1234:abcd)");
    assert.equal(device,mic);
    await selectInput({Webpack:{Common:{FluxDispatcher:{dispatch:event=>{id=event.id}}}}},store,device);
    assert.equal(id,"native");
    store.getInputDevices=()=>[mic,{...mic,id:"other"}];
    assert.equal(matchInput(store,"web","USB Mic"),null);
});
test("typing starts once on user toggle, ignores guilds, cancels on next press",()=>{
    const events=[];
    const Common={SelectedChannelStore:{getChannelId:()=>"dm"},FluxDispatcher:{dispatch:e=>events.push(e)}};
    const dm=dmControls({Webpack:{Common}},null,assert.fail,()=>true,()=>"me");
    try {
        for(const type of [0,1,1]) dm.toggle({id:"dm",type});
        assert.deepEqual(events,[{type:"TYPING_START_LOCAL",channelId:"dm"}]);
    } finally {dm.stop()}
});
