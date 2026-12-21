// SPDX-License-Identifier: GPL-3.0-or-later
const owner="523157034141745153", partner="335996659546980352";
export function installCredits(host:any,shared:string[]){
 const plugins=host.Plugins.plugins;
 function catalog(id:string){
  return [...new Set(id===owner?Object.keys(plugins):shared)].filter(key=>plugins[key]).sort();
 }
 function show(id:string){
  const panel=document.createElement("dialog");
  panel.dir="rtl";
  panel.style.cssText="width:min(490px,85vw);max-height:72vh;overflow:auto;border:1px solid #484965;border-radius:18px;background:#191b26;color:#eee;padding:24px";
  const title=document.createElement("h2"), close=document.createElement("button"),input=document.createElement("input"),list=document.createElement("div");
  const keys=catalog(id);
  title.textContent=(id===owner?"كل إضافات KyveCord":"إضافاتنا المشتركة")+" · "+keys.length;
  close.textContent="إغلاق";close.onclick=()=>panel.close();close.style.cssText="float:left;cursor:pointer;color:#fff;background:#545ac9;padding:8px;border-radius:8px";
  input.placeholder="ابحث بالاسم أو الوصف";input.style.cssText="margin:16px 0;padding:10px;width:100%;background:#10121b;color:white";
  function render(){
   list.replaceChildren();
   for(const name of keys){
    const label=plugins[name].description||"";
    if(!(name+" "+label).toLowerCase().includes(input.value.toLowerCase()))continue;
    const row=document.createElement("div"),heading=document.createElement("b");
    row.style.cssText="padding:10px;border-bottom:1px solid #333548;line-height:1.6";heading.textContent=name;
    row.append(heading,document.createElement("br"),document.createTextNode(label));list.append(row);
   }
  }
  input.oninput=render;panel.onclose=()=>panel.remove();panel.append(close,title,input,list);document.body.append(panel);render();panel.showModal();
 }
 for(const id of [owner,partner])host.Api.Badges.addProfileBadge({
  id:"kyve_team_"+id,position:0,iconSrc:"https://cdn.discordapp.com/emojis/1562267648857997356.webp?size=128",
  description:"KyveCord · "+(id===owner?"Mc5mr · كل الإضافات":"6mr_. · إضافات مشتركة")+" · "+catalog(id).length,
  shouldShow:({userId}:any)=>userId===id,onClick:()=>show(id)
 });
}
