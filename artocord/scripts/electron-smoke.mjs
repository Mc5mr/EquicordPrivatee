/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from 'node:url';import {createRequire}from 'node:module';import {spawn}from 'node:child_process';import {once}from 'node:events';import {createConfig}from '../server/setup.mjs';import {createService}from '../server/main.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),home=path.resolve(here,'..'),desktop=path.resolve(process.argv[2]??'desktop'),require=createRequire(path.join(desktop,'package.json'));
const smoke=path.join(desktop,'.artocord-smoke');fs.mkdirSync(path.join(smoke,'dist/js'),{recursive:true});fs.cpSync(path.join(desktop,'static/artocord'),path.join(smoke,'static/artocord'),{recursive:true});fs.copyFileSync(path.join(desktop,'dist/js/artocordPreload.js'),path.join(smoke,'dist/js/artocordPreload.js'));
const {config}=createConfig();config.publicUrl='http://127.0.0.1:17869';config.port=17869;config.bind='127.0.0.1';
const trust=JSON.parse(fs.readFileSync(path.join(smoke,'static/artocord/trust.json'),'utf8'));trust.licensePublicKey=config.licensePublicKey;fs.writeFileSync(path.join(smoke,'static/artocord/trust.json'),JSON.stringify(trust));
const service=createService(config,path.join(smoke,'test-licenses.db'));await new Promise(r=>service.server.listen(config.port,config.bind,r));const [record]=service.store.create(1,'CI-only');
const outfile=path.join(smoke,'dist/js/runtime.cjs');await require('esbuild').build({entryPoints:[path.join(desktop,'src/main/artocord/runtime.mjs')],outfile,format:'cjs',platform:'node',bundle:true,external:['electron']});
let child;try{
 child=spawn(require('electron'),[path.join(home,'tests/electron-smoke.cjs')],{env:{...process.env,ARTOCORD_SMOKE_PROFILE:path.join(smoke,'profile'),ARTOCORD_SMOKE_BUNDLE:outfile,ARTOCORD_SMOKE_URL:config.publicUrl,ARTOCORD_SMOKE_CODE:record.code},stdio:['pipe','pipe','pipe'],windowsHide:true});
 let output='';child.stdout.on('data',chunk=>{const text=chunk.toString();process.stdout.write(text);output+=text;if(output.includes('ARTOCORD_SMOKE_ACTIVE')&&!output.includes('REVOKED_ACK')){output+='REVOKED_ACK';service.store.change(record.id,'revoke');child.stdin.write('revoked\n');}});child.stderr.pipe(process.stderr);
 const timer=setTimeout(()=>child.kill(),60000);const [code]=await once(child,'exit');clearTimeout(timer);if(code!==0||!output.includes('ARTOCORD_SMOKE_PASSED'))throw Error('Electron activation/IPC smoke test failed, exit '+code);
}finally{child?.kill();await service.close();}
