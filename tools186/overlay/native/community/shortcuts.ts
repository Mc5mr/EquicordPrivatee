// SPDX-License-Identifier: GPL-3.0-or-later
export function installShortcuts(host:any,plugins:any){
 const items=[
 ["CallRequests","طلبات المكالمة","channel","M4 5h16v11H9l-5 4z M8 10h8"],
 ["VoiceStatePreview","معاينة أزرار الصوت","header","M3 7h18M3 17h18M8 4v6M16 14v6"],
 ["FollowUser","متابعة صديق","header area","M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20a7 6 0 0 1 14 0M17 10l2 2 4-5"],
 ["FollowUsers","قائمة المتابعة","header","M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12"],
 ["VoiceExplorer","$ 6mr · مستكشف الصوت","header area chat","M16 10a6 6 0 1 0-12 0 6 6 0 1 0 12 0M15 15l6 6M8 9v2m4-4v6"],
 ["LinkDestination","فحص الرابط","chat","M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"]
 ];
 for(const [key,title,places,path] of items){
  const plugin=plugins[key];
  const h=(...args:any[])=>host.Webpack.Common.React.createElement(...args);
  const icon=({width=19,height=19,className}:any={})=>h("svg",{className,width,height,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.9,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},h("path",{d:path}));
  const onClick=()=>{const c=host.Webpack.Common;c.openModal((props:any)=>h(c.Modal,{...props,title,size:"md"},
    h("div",{dir:"rtl",className:"kv-shortcuts"},h("small",{dir:"ltr"},key+" · Mc5mr + 6mr_."),
    h(plugin.settingsAboutComponent),h("button",{onClick:props.onClose},"إغلاق"))));};
  const props={icon,tooltip:title,onClick,"aria-label":title};
  if(places.includes("header")||places==="channel")plugin.headerBarButton={icon,priority:6,...(places==="channel"?{location:"channeltoolbar"}:{}),
    render:()=>h(places==="channel"?host.Api.HeaderBar.ChannelToolbarButton:host.Api.HeaderBar.HeaderBarButton,props)};
  if(places.includes("area"))plugin.userAreaButton={icon,render:()=>h("button",{type:"button",title,"aria-label":title,onClick,style:{display:"grid",placeItems:"center",width:30,height:30,color:"var(--interactive-normal)",cursor:"pointer"}},h(icon))};
  if(places.includes("chat"))plugin.chatBarButton={icon,render:({isAnyChat=true}:any={})=>isAnyChat?h(host.Api.ChatButtons.ChatBarButton,{tooltip:title,onClick},h(icon)):null};
 }
}
