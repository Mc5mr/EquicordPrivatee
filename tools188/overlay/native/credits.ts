// SPDX-License-Identifier: GPL-3.0-or-later
const owner="523157034141745153", partner="335996659546980352";
export function installCredits(host:any,Card:any,openModal:any,Modal:any){
 const plugins=host.Plugins.plugins;
 function catalog(id:string){
  return [...new Set(Object.keys(plugins))].filter(key=>plugins[key]).sort();
 }
 function show(id:string){
  const common=host.Webpack.Common,R=common.React,h=R.createElement;
  const keys=catalog(id);
  function Directory(props:any){
   const [query,set]=R.useState(""),[limit,more]=R.useState(24),[restart,warn]=R.useState(false),[,refresh]=R.useReducer((n:number)=>n+1,0);
   const user=common.UserStore?.getUser(id),avatar=user?.getAvatarURL?.(undefined,64);
   const who=user?.username||(id===owner?"Mc5mr":"6mr_.");
   const search=query.trim().toLowerCase();
   const picked=new Set((window as any).__ARTOCORD_PLUGIN_RESTORATION?.incoming??[]);
   const ordered=[...keys.filter(k=>picked.has(k)),...keys.filter(k=>!picked.has(k))];
   const found=search?ordered.filter(k=>(k+" "+plugins[k].description).toLowerCase().includes(search)):ordered;
   const locked=new Set<string>();
   for(const p of Object.values(plugins) as any[]){
    if(p.started||host.Plugins.isPluginEnabled?.(p.name))for(const dep of p.dependencies??[])locked.add(dep);
   }
   const title=h("div",{className:"kv-byline"},avatar&&h("img",{src:avatar,alt:"",width:32,height:32}),who,h("small",{className:"kv-dev"},"DEV"));
   return h(Modal,{...props,title,size:"md"},h("div",{className:"kv-directory",dir:"ltr"},
    h("div",{className:"kv-count"},who+" · "+keys.length+" plugins in this edition"),
    h("div",{className:"kv-credit"},"Mc5mr  +  6mr_."),
    h("input",{type:"search",placeholder:"بحث في الإضافات",dir:"auto","aria-label":"بحث في الإضافات",value:query,onChange:(e:any)=>{set(e.target.value);more(24);}}),
    restart&&h("div",{role:"status",dir:"rtl"},"أعد تشغيل التطبيق لتطبيق التغييرات."),
    h("div",{className:"kv-plugin-list",key:query,onScroll:(e:any)=>{const el=e.currentTarget;if(el.scrollHeight-el.scrollTop-el.clientHeight<150&&limit<found.length)more((v:number)=>v+24);}},
     ...found.slice(0,limit).map(k=>h(Card,{key:k,plugin:plugins[k],disabled:!!plugins[k].required||!!plugins[k].hidden||locked.has(k)||k.endsWith("API"),onEnabledChange:refresh,onRestartNeeded:()=>warn(true)})),
     !found.length&&h("p",null,"ما فيه نتائج"),
     limit<found.length&&h("button",{onClick:()=>more(limit+24)},"عرض المزيد"))));
  }
  openModal((props:any)=>h(Directory,props));
 }
 for(const id of [owner,partner])host.Api.Badges.addProfileBadge({
  id:"kyve_team_"+id,position:0,iconSrc:"https://cdn.discordapp.com/emojis/1562267648857997356.webp?size=128",
  description:"KyveCord DEV · "+(id===owner?"Mc5mr · كل الإضافات":"6mr_. · كل الإضافات")+" · "+catalog(id).length,
  shouldShow:({userId}:any)=>userId===id,onClick:()=>show(id)
 });
}
