const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {app,BrowserWindow,protocol}=require('electron');
const {createHash}=require('node:crypto');
app.whenReady().then(async()=>{
 try {
 const directory='/tmp/client156';
 new Function('require','__dirname',fs.readFileSync('release-v158-data/bridge-main.cjs','utf8'))(require,directory);
 protocol.handle('https',()=>new Response('<html><body>fixture</body></html>',{headers:{'content-type':'text/html'}}));
 const browser=new BrowserWindow({show:false,webPreferences:{preload:path.resolve('release-v158-data/bridge-preload.cjs'),contextIsolation:true,sandbox:true}});
 await browser.loadURL('https://discord.com/channels/@me');
 const result=await browser.webContents.executeJavaScript(`(async()=>{const bytes=await Mc5mrVoiceCardNative.load();const module=await WebAssembly.compile(new Uint8Array(bytes));return{size:bytes.length,imports:WebAssembly.Module.imports(module).map(x=>x.name)};})()`);
 assert.equal(result.size,fs.readFileSync(directory+'/mc5mr-voice-cards.wasm').length);
 await browser.loadURL('https://example.com/');
 assert.equal(await browser.webContents.executeJavaScript(`Mc5mrVoiceCardNative.load().then(()=>false,()=>true)`),true);
 browser.destroy();console.log('PASS real Electron isolated/sandboxed preload: trusted-origin local WASM load and compilation, foreign-origin rejection');app.exit(0);
 }catch(error){console.error(error);app.exit(1);}
});

