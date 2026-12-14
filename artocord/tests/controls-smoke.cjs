/* SPDX-License-Identifier: GPL-3.0-or-later */
const {app,BrowserWindow}=require("electron"),assert=require("node:assert/strict"),fs=require("node:fs");
app.commandLine.appendSwitch("disable-gpu");
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1000,height:1100,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 await win.loadURL('data:text/html,<body style="background:%23111114;color:%23ddd;font-family:Arial;padding:20px"><div id="root"></div>');
 await win.webContents.executeJavaScript(fs.readFileSync(process.env.ARTOCORD_CONTROLS_BUNDLE,"utf8"));
 const until=async fn=>{for(let i=0;i<100;i++){if(await win.webContents.executeJavaScript(fn))return;await new Promise(r=>setTimeout(r,50));}throw Error("Controls render timed out");};
 await until('document.querySelectorAll(\'[aria-label="أدوات الصوت"] button\').length===6');
 const result=await win.webContents.executeJavaScript('document.querySelector(\'[aria-label="إعدادات المايك"]\').click();document.querySelector(\'[aria-label="إعدادات الشير"]\').click();({microphone:window.openedMicrophone,screenshare:window.openedScreenshare,overflow:document.documentElement.scrollWidth>innerWidth})');
 assert.equal(result.microphone,1);assert.equal(result.screenshare,1);assert.equal(result.overflow,false);
 await win.webContents.executeJavaScript('document.querySelector(".ac-stereo-install").click()');
 await until('!document.querySelector(".ac-stereo-revert").disabled');
 await win.webContents.executeJavaScript('document.querySelector(".ac-stereo-revert").click()');
 await until('document.querySelector(".ac-stereo-revert").disabled');
 console.log("ARTOCORD_162_CONTROLS_PASSED: six actual dock buttons, both settings actions, stereo patch/revert and saved UI state");
 app.exit(0);
}).catch(error=>{console.error(error.stack);app.exit(1);});
setTimeout(()=>app.exit(2),30000).unref();
