/* SPDX-License-Identifier: GPL-3.0-or-later */
import {spawn,execFile}from 'node:child_process';import {once}from 'node:events';import fs from 'node:fs';import path from 'node:path';
const desktop=path.resolve(process.argv[2]??'desktop'),exe=process.argv[3]?path.resolve(process.argv[3]):path.join(desktop,'dist/win-unpacked/artocord.exe');if(!fs.existsSync(exe))throw Error('Packaged executable missing');
const child=spawn(exe,[],{stdio:['ignore','pipe','pipe'],windowsHide:true});let output='',exited=false;child.stdout.on('data',c=>output+=c);child.stderr.on('data',c=>output+=c);child.once('exit',()=>{exited=true;});await new Promise(r=>setTimeout(r,9000));
const report={aliveAfter9Seconds:!exited,unhandledMainError:/UnhandledPromiseRejection|Uncaught Exception|Cannot find module|Error: ENOENT[^\n]*trust\.json/i.test(output),output};fs.writeFileSync(path.join(desktop,'dist/packaged-startup.json'),JSON.stringify(report,null,2));
if(!exited){await new Promise(resolve=>execFile('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true},()=>resolve()));}
if(exited&&child.exitCode!==null&&child.exitCode!==0)throw Error('Packaged app terminated early: '+child.exitCode+' '+output.slice(-3000));
if(!report.aliveAfter9Seconds||report.unhandledMainError)throw Error('Packaged app startup failed: '+output.slice(-3000));console.log('Packaged artocord starts without an unhandled main-process crash.');
