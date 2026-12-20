// SPDX-License-Identifier: GPL-3.0-or-later
// No preload, filesystem access, network or screen recording in this window.
export function painterHTML(ar) {
    return `<!doctype html><html dir="${ar ? "rtl" : "ltr"}"><meta charset=utf-8>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
body{margin:0;overflow:hidden;font:14px system-ui}canvas{display:block;touch-action:none;cursor:crosshair;background:rgba(0,0,0,.008)}
nav{position:fixed;top:16px;left:50%;transform:translateX(-50%);padding:9px 15px;border:1px solid #ffffff33;background:#151928;color:white;border-radius:18px;display:flex;gap:9px;align-items:center;white-space:nowrap}
button,input{cursor:pointer;max-width:88px}button{background:#383e60;color:white;border:none;padding:8px;border-radius:9px}button:last-child{background:#95384b}b{color:#9bcaff}
</style>
<canvas></canvas><nav><b>Kyve</b><input type=color value="#54f2cc"><input type=range min=2 max=24 value=5>
<input type=text maxlength=120 placeholder="${ar ? "اكتب واضغط على الشاشة" : "Type then click"}" style="max-width:175px">
<button>${ar ? "تراجع" : "Undo"}</button><button>${ar ? "امسح الكل" : "Clear"}</button><button>${ar ? "إغلاق" : "Close"} · Esc</button></nav>
<script>
const canvas=document.querySelector("canvas"), c=canvas.getContext("2d");
const [color,width,text]=document.querySelectorAll("input"),[undo,clear,exit]=document.querySelectorAll("button");
let line,history=[],points=0;
canvas.width=innerWidth;canvas.height=innerHeight;
function stroke(s,i){
 if(s.text){
   c.fillStyle=s.color;c.font="bold "+(16+2*s.width)+"px system-ui";
   c.textAlign="center";c.fillText(s.text,...s.p[0],canvas.width);return;
 }
 c.strokeStyle=s.color;c.lineWidth=s.width;c.lineCap=c.lineJoin="round";c.beginPath();
 c.moveTo(...s.p[Math.max(0,i-1)]);c.lineTo(...s.p[i]);c.stroke();
}
canvas.onpointerdown=e=>{
 if(e.button!==0||line||points>=50000||history.length>=1000)return;
 if(text.value.trim()){
   const note={color:color.value,width:+width.value,text:text.value,p:[[e.clientX,e.clientY]]};
   history.push(note);points++;stroke(note,0);text.value="";return;
 }
 canvas.setPointerCapture(e.pointerId);
 line={id:e.pointerId,color:color.value,width:+width.value,p:[[e.clientX,e.clientY]]};
 history.push(line);points++;stroke(line,0);
};
canvas.onpointermove=e=>{
 if(line&&line.id===e.pointerId&&points<50000){
 line.p.push([e.clientX,e.clientY]);points++;stroke(line,line.p.length-1);
 }
};
canvas.onlostpointercapture=()=>line=null;
function redraw(){
 line=null;c.clearRect(0,0,canvas.width,canvas.height);
 for(const s of history)for(let i=0;i<s.p.length;i++)stroke(s,i);
}
undo.onclick=()=>{points-=history.pop()?.p.length||0;redraw()};
clear.onclick=()=>{history=[];points=0;redraw()};
exit.onclick=()=>window.close();
window.onkeydown=e=>{if(e.key==="Escape")window.close();if(e.target!==text&&e.ctrlKey&&e.code==="KeyZ")undo.click()};
</script></html>`;
}
export function installPainter(
    { ipcMain, BrowserWindow, screen, launch },
    guard,
) {
    let current;
    ipcMain.handle("artocord:paint-screen", async (e, open, ar) => {
        if (!guard(e) || typeof open !== "boolean")
            throw Error("Access denied");
        const owner = e.sender;
        if (current && current.owner !== owner)
            throw Error("Another screen is being annotated");
        current?.win.destroy();
        if (!open) return;
        if (launch) {
            const handle = {
                owner,
                win: {
                    destroy() {
                        handle.closed = true;
                        handle.child?.kill();
                        if (current === handle) current = null;
                    },
                },
            };
            current = handle;
            const close = () => handle.win.destroy();
            try {
                const child = (handle.child = await launch(ar === true));
                if (handle.closed || owner.isDestroyed()) {
                    child.kill();
                    return;
                }
                for (const k of [
                    "destroyed",
                    "render-process-gone",
                    "did-navigate",
                ])
                    owner.once(k, close);
                child.once("exit", () => {
                    if (current === handle) current = null;
                    for (const k of [
                        "destroyed",
                        "render-process-gone",
                        "did-navigate",
                    ])
                        owner.removeListener(k, close);
                });
            } catch (error) {
                close();
                throw error;
            }
            return;
        }
        const bounds = screen.getDisplayNearestPoint(
            screen.getCursorScreenPoint(),
        ).bounds;
        const win = new BrowserWindow({
            ...bounds,
            frame: false,
            transparent: true,
            backgroundColor: "#00000000",
            show: false,
            alwaysOnTop: true,
            resizable: false,
            skipTaskbar: true,
            webPreferences: {
                sandbox: true,
                contextIsolation: true,
                nodeIntegration: false,
                partition: "kyve-painter",
            },
        });
        current = { owner, win };
        const close = () => {
            if (!win.isDestroyed()) win.destroy();
        };
        owner.once("destroyed", close);
        owner.once("render-process-gone", close);
        owner.once("did-navigate", close);
        win.once("closed", () => {
            for (const k of [
                "destroyed",
                "render-process-gone",
                "did-navigate",
            ])
                owner.removeListener(k, close);
            if (current?.win === win) current = null;
        });
        win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        win.webContents.on("will-navigate", (event) => event.preventDefault());
        win.webContents.on("before-input-event", (_, input) => {
            if (input.key === "Escape") close();
        });
        win.webContents.once("render-process-gone", close);
        try {
            await win.loadURL(
                "data:text/html;charset=utf-8," +
                    encodeURIComponent(painterHTML(ar === true)),
            );
            if (!win.isDestroyed()) win.show();
        } catch (err) {
            close();
            throw err;
        }
    });
}
