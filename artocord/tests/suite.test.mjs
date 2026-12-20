import {test} from "node:test";
import assert from "node:assert/strict";
import {convert,sanitize,report,descriptions} from "../native/suite/model.mjs";
import {suite} from "../native/suite/index.mjs";
test("suite is inert during registration",()=>{
 const plugins=suite({Webpack:{Common:{}},Api:{}});
 assert.equal(plugins.length,23);
 assert.equal(new Set(plugins.map(p=>p.name)).size,23);
 assert.ok(plugins.every(p=>!p.enabledByDefault&&descriptions[p.name]));
});
test("Arabic 101 and English",()=>{
 assert.equal(convert("hgsghl ugd;l"),"السلام عليكم");
 assert.equal(convert("اثممخ"),"hello");
 assert.equal(convert("123 🌳"),"123 🌳");
});
test("paired presets are bounded and only known fields survive",()=>{
 const s=sanitize({bass:-99,feedback:400,echo:"abc",url:"invalid"});
 assert.equal(s.bass,-12);assert.equal(s.feedback,70);assert.equal(s.echo,20);assert.ok(!s.url);
});
test("doctor reports missing dependencies and overlaps",()=>{
 assert.equal(report({ShareCover:{dependencies:["A"]}},{ShareCover:{enabled:true},Mc5mrShareFreeze:{enabled:true}}).length,2);
});
test("each plugin owns settings and only live tools register header controls",()=>{
 const plugins=suite({Webpack:{Common:{}},Api:{}});
 assert.ok(plugins.every(p=>typeof p.settingsAboutComponent==="function"));
 assert.deepEqual(plugins.filter(p=>p.headerBarButton).map(p=>p.name).sort(),["EchoStudio","KyveSoundLab","KyveStage","KyveStudio","QuickPanel","ShareCover","SharePainter"]);
 assert.deepEqual(plugins.filter(p=>p.userAreaButton).map(p=>p.name),["AvatarDock"]);
});

import { cableInput } from "../native/suite/model.mjs";
test("only a unique matching virtual cable can be selected", () => {
    const d = { id: "d", name: "CABLE-D Output (VB-Audio)" };
    const devices = { d, other: { id:"c", name:"CABLE-C Output" } };
    assert.equal(cableInput("CABLE-D Input", devices), d);
    assert.equal(cableInput("CABLE Input", devices), undefined);
    assert.equal(cableInput("VoiceMeeter Input", devices), undefined);
    assert.equal(cableInput("CABLE-D Input", [d, {...d,id:"2"}]), undefined);
});
