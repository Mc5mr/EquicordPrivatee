/* SPDX-License-Identifier: GPL-3.0-or-later */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from 'node:url';
const home=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
for(const[from,to]of [['index.html','index.txt'],['app.js','app.txt'],['style.css','style.txt']]){fs.mkdirSync(path.join(home,'cloud/static'),{recursive:true});fs.copyFileSync(path.join(home,'server/public',from),path.join(home,'cloud/static',to));}
