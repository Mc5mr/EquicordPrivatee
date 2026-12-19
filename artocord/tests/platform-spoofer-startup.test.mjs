/* SPDX-License-Identifier: GPL-3.0-or-later */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {prepareSettings} from '../native/boot-settings.mjs';

function fixture(t) {
    const dir=fs.mkdtempSync(join(tmpdir(),'kyve-settings-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    return {file:join(dir,'settings.json'),dir};
}

test('already migrated profile disables PlatformSpoofer and preserves unrelated settings',t=>{
    const {file,dir}=fixture(t),activation=join(dir,'activation.json');
    fs.writeFileSync(activation,'unchanged');
    const prefs={autoUpdate:false,theme:'dark',plugins:{PlatformSpoofer:{enabled:true,platform:'ios'},Theme:{enabled:true,custom:'value'}}};
    fs.writeFileSync(file,JSON.stringify(prefs));
    assert.equal(prepareSettings(file),false);
    const expected={...prefs,plugins:{...prefs.plugins,PlatformSpoofer:{enabled:false,platform:'ios'}}};
    assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),expected);
    assert.equal(fs.readFileSync(activation,'utf8'),'unchanged');
    const stat=fs.statSync(file);
    assert.equal(prepareSettings(file),false);
    assert.equal(fs.statSync(file).ino,stat.ino);
    assert.equal(fs.statSync(file).mtimeMs,stat.mtimeMs);
});

test('new profiles default to disabled and both slots are independent',t=>{
    const {dir}=fixture(t);
    for (const slot of ['Main','Second']) {
        const file=join(dir,slot,'settings.json');
        assert.equal(prepareSettings(file),false);
        assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{plugins:{PlatformSpoofer:{enabled:false}},autoUpdate:false});
    }
});

test('invalid settings are backed up and the recovered profile keeps PlatformSpoofer disabled',t=>{
    const {file,dir}=fixture(t);
    fs.writeFileSync(file,'{"plugins":');
    assert.equal(prepareSettings(file),true);
    const backup=fs.readdirSync(dir).find(name=>name.endsWith('.bak'));
    assert.equal(fs.readFileSync(join(dir,backup),'utf8'),'{"plugins":');
    assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).plugins.PlatformSpoofer.enabled,false);
});

test('a legacy boolean plugin entry is replaced with a disabled entry',t=>{
    const {file}=fixture(t);
    fs.writeFileSync(file,JSON.stringify({autoUpdate:false,plugins:{PlatformSpoofer:true,Other:true}}));
    prepareSettings(file);
    assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).plugins,{PlatformSpoofer:{enabled:false},Other:true});
});

test('explicit opt-in survives restart and one-shot rescue turns off shared and separated choices',async t=>{
    const {file,dir}=fixture(t);
    const realFile=join(dir,'settings','settings.json');
    prepareSettings(realFile);
    const data=JSON.parse(fs.readFileSync(realFile));
    data.plugins.PlatformSpoofer={enabled:true,platform:'ios'};
    data.plugins.Other={enabled:true};
    fs.writeFileSync(realFile,JSON.stringify(data));
    prepareSettings(realFile);
    assert.deepEqual(JSON.parse(fs.readFileSync(realFile)),data);
    const {accountPlugins}=await import('../native/account-plugins.mjs');
    const accounts=accountPlugins(dir);
    accounts.enable('123456789012345678',data.plugins);
    accounts.switchTo('234567890123456789');
    accounts.save(accounts.snapshot().generation,data.plugins);
    const reset=join(dir,'settings','disable-platform.once');
    fs.writeFileSync(reset,'1');
    prepareSettings(realFile);
    data.plugins.PlatformSpoofer.enabled=false;
    assert.equal(fs.existsSync(reset),false);
    assert.deepEqual(JSON.parse(fs.readFileSync(realFile)),data);
    assert.deepEqual(accounts.snapshot().plugins,data.plugins);
    accounts.switchTo('123456789012345678');
    assert.deepEqual(accounts.snapshot().plugins,data.plugins);
    assert.ok(!fs.existsSync(file));
});
