/*
 * artocord — local privacy shield
 * Copyright (c) 2026 Mc5mr and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import definePlugin from "@utils/types";
let overlay:HTMLDivElement|undefined;
function hide(){overlay?.remove();overlay=undefined;}
function show(){if(overlay)return;overlay=document.createElement("div");overlay.setAttribute("role","alert");overlay.setAttribute("aria-live","assertive");overlay.textContent="artocord · Privacy shield — press Escape";Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"2147483647",display:"grid",placeItems:"center",background:"#0d1015",color:"#c6c3d1",font:"16px system-ui",pointerEvents:"auto"});document.documentElement.append(overlay);}
function key(event:KeyboardEvent){if(event.ctrlKey&&event.altKey&&!event.shiftKey&&event.code==="KeyX"){if(event.repeat)return;event.preventDefault();event.stopImmediatePropagation();if(overlay)hide();else show();}else if(event.code==="Escape"&&overlay){event.preventDefault();event.stopImmediatePropagation();hide();}}
export default definePlugin({name:"PanicBlur",description:"Hide the entire Discord window locally with Ctrl+Alt+X; Escape restores it. A solid shield avoids continuous GPU blur.",authors:[{name:"Mc5mr",id:523157034141745153n}],enabledByDefault:false,start(){document.addEventListener("keydown",key,true);},stop(){document.removeEventListener("keydown",key,true);hide();},flux:{LOGOUT(){hide();}}});
