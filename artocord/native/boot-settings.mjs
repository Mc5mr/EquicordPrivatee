/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
export function prepareSettings(file) {
    let prefs={plugins:{}}, recovered=false;
    if (fs.existsSync(file)) {
        if (!fs.lstatSync(file).isFile()) throw Error('Invalid settings path');
        const content=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'');
        try {
            prefs=JSON.parse(content);
            if (!prefs || typeof prefs!=='object' || Array.isArray(prefs)) throw Error();
        } catch {
            fs.copyFileSync(file,file+'.invalid-'+randomUUID()+'.bak',fs.constants.COPYFILE_EXCL);
            prefs={plugins:{}};recovered=true;
        }
    }
    let changed=recovered;
    if (prefs.autoUpdate!==false) {
        // This is the legacy plugin-only updater. The gateway owns signed updates.
        prefs.autoUpdate=false;
        changed=true;
    }
    // PlatformSpoofer alters connection identification; keep it disabled at startup,
    // including profiles migrated from earlier versions. Preserve unrelated options.
    if (!prefs.plugins || typeof prefs.plugins!=='object' || Array.isArray(prefs.plugins)) {
        prefs.plugins={};
        changed=true;
    }
    const spoofer=prefs.plugins.PlatformSpoofer;
    if (!spoofer || typeof spoofer!=='object' || Array.isArray(spoofer)) {
        prefs.plugins.PlatformSpoofer={enabled:false};
        changed=true;
    } else if (spoofer.enabled!==false) {
        spoofer.enabled=false;
        changed=true;
    }
    if (changed) {
        fs.mkdirSync(dirname(file),{recursive:true});
        const tmp=file+'.'+randomUUID()+'.tmp';
        try {fs.writeFileSync(tmp,JSON.stringify(prefs,null,2),{flag:'wx'});fs.renameSync(tmp,file);}
        finally {try{fs.unlinkSync(tmp);}catch{}}
    }
    return recovered;
}
