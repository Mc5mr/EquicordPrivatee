/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Based on mint's vc-stripexif (056b2def5b3c2304f965a40a2cf1521957262435).
 * artocord changes: bounded serial processing, cancellation on account changes,
 * current toast API, and fail-closed handling of malformed/oversized images.
 */
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { FluxDispatcher, UserStore, showToast } from "@webpack/common";
import { cleanImage, MAX_FILE_BYTES } from "./processing";
const settings=definePluginSettings({notify:{type:OptionType.BOOLEAN,description:"Notify when image metadata is removed.",default:true}});
type UploadEvent={type:string;files?:Array<{file:unknown;[key:string]:unknown}>;[key:string]:unknown};
const processed=new WeakSet<object>();
let running=false,generation=0,pending=0,queue=Promise.resolve();
const notice=(text:string)=>showToast({text,variant:"critical"});
const candidate=(file:unknown):file is File=>file instanceof File && /^(image\/(jpeg|png))$/.test(file.type);
function intercept(event:UploadEvent){
    if(!running||event.type!=="UPLOAD_ATTACHMENT_ADD_FILES"||processed.has(event))return false;
    const items=event.files;if(!Array.isArray(items)||!items.some(x=>candidate(x.file)))return false;
    if(items.length>10||pending>=4||items.some(x=>candidate(x.file)&&x.file.size>MAX_FILE_BYTES)){notice("StripExif: cancelled upload. Use at most 10 files, images up to 25 MB, and wait for pending uploads.");return true;}
    const epoch=generation,owner=UserStore.getCurrentUser()?.id;
    if(!owner)return true;
    const current=()=>running&&generation===epoch&&UserStore.getCurrentUser()?.id===owner;
    const snapshot={...event,files:items.map(x=>({...x}))};
    pending++;
    queue=queue.then(async()=>{
        if(!current())return;
        let removed=0;
        for(const item of snapshot.files){
            if(!current())return;
            if(!candidate(item.file))continue;
            const original=item.file,result=cleanImage(new Uint8Array(await original.arrayBuffer()));
            if(!current())return;
            if(!result)throw Error("Image could not be parsed; no files were added. Disable StripExif explicitly to upload the original.");
            if(result.removed){item.file=new File(result.parts as BlobPart[],original.name,{type:original.type,lastModified:original.lastModified});removed+=result.removed;}
        }
        if(!current())return;
        processed.add(snapshot);
        FluxDispatcher.dispatch(snapshot as any);
        if(removed&&settings.store.notify)showToast({text:"StripExif: removed "+removed+" metadata blocks locally.",variant:"success"});
    }).catch(error=>{if(current())notice("StripExif: "+String(error?.message??error));}).finally(()=>{pending--;});
    return true;
}
export default definePlugin({
    name:"StripExif",description:"Remove metadata from JPEG/PNG uploads locally. Processes one image at a time, up to 25 MB; rejects malformed images.",
    authors:[{name:"mint",id:0n},{name:"Mc5mr",id:523157034141745153n}],enabledByDefault:false,settings,
    start(){running=true;generation++;FluxDispatcher.addInterceptor(intercept as any);},
    stop(){running=false;generation++;const index=FluxDispatcher._interceptors?.indexOf(intercept as any);if(index!=null&&index>=0)FluxDispatcher._interceptors.splice(index,1);},
    flux:{LOGOUT(){generation++;},CONNECTION_OPEN(){generation++;}}
});
