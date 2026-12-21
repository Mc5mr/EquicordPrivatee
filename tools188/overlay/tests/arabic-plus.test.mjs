import test from "node:test";
import assert from "node:assert/strict";
import {names} from "../native/suite/names.mjs";
import {help,label} from "../native/suite/arabic.mjs";
import {descriptions,report} from "../native/suite/model.mjs";

test("178 catalog titles and suite help have Arabic labels, preserving unknown identifiers",()=>{
    assert.equal(Object.keys(names).length,792);
    for (const title of Object.values(names)) assert.match(title,/\p{Script=Arabic}/u);
    for (const id of Object.keys(descriptions)) assert.ok(help[id] && label(id)!==id);
    assert.equal(label("UnknownPlugin"),"UnknownPlugin");
});
test("diagnostics identify all installed animation blockers by translated names",()=>{
    for (const id of ["DisableAnimations","NoAnimations","Mc5mrDisableAnimations"]) {
        const active = {enabled:true};
        assert.deepEqual(report({}, {SmoothAnimations:active,[id]:active},label),
            ["تداخل محتمل · حركة القوائم + "+names[id]]);
        assert.deepEqual(report({}, {SmoothAnimations:active,[id]:{enabled:false}},label),[]);
    }
});
