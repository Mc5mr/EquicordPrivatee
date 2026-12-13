/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from "node:fs";import path from "node:path";import {createRequire}from "node:module";import {spawn}from "node:child_process";import {once}from "node:events";import {fileURLToPath}from "node:url";
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),desktop=path.resolve(process.argv[2]??"desktop"),require=createRequire(path.join(desktop,"package.json")),tmp=path.join(desktop,".artocord-stereo-smoke"),out=path.join(desktop,"dist");
fs.mkdirSync(tmp,{recursive:true});fs.mkdirSync(out,{recursive:true});
const bundle=path.join(tmp,"stereo.js");await require("esbuild").build({entryPoints:[path.join(home,"common/stereo.mjs")],outfile:bundle,bundle:true,format:"iife",globalName:"Stereo",platform:"browser"});
const child=spawn(require("electron"),[path.join(home,"tests/stereo-smoke.cjs")],{env:{...process.env,ARTOCORD_STEREO_TMP:tmp,ARTOCORD_STEREO_BUNDLE:bundle,ARTOCORD_STEREO_OUT:out},stdio:["ignore","pipe","pipe"],windowsHide:true});
let output="";child.stdout.on("data",chunk=>{output+=chunk.toString();process.stdout.write(chunk);});child.stderr.pipe(process.stderr);
const timer=setTimeout(()=>child.kill(),70000);const [code]=await once(child,"exit");clearTimeout(timer);if(code!==0||!output.includes("ARTOCORD_STEREO_WEBRTC_PASSED"))throw Error("Real WebRTC stereo test failed, exit "+code);
