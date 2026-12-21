/* $ 6mr — cached guild/channel filters. SPDX-License-Identifier: GPL-3.0-or-later */
export function idList(value:unknown):string[]{
 if(Array.isArray(value))return [...new Set(value.filter((v):v is string=>typeof v==="string"&&v.trim().length>0).map(v=>v.trim()))];
 if(typeof value!=="string"||!value.trim())return [];
 try{const parsed=JSON.parse(value);if(Array.isArray(parsed))return idList(parsed);}catch{}
 return [...new Set(value.split(/[\s,]+/).map(v=>v.trim()).filter(Boolean))];
}
export function guildAllowed(store:any,guildId?:string|null):boolean{
 if(!guildId)return true;const ids=idList(store.guildFilterIds);
 return store.guildFilterMode==="all"?true:store.guildFilterMode==="include"?ids.includes(guildId):!ids.includes(guildId);
}
