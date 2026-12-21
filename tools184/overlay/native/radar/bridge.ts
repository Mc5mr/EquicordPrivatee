// SPDX-License-Identifier: GPL-3.0-or-later
declare const e1n:any;
export * from "../community/bridge";
export {definePlugin as default} from "../community/bridge";
export const Logger=class { info=console.info; warn=console.warn; error=console.error; debug=console.debug; log=console.log; };
const common=()=>e1n.Webpack.Common;
const lazy=(get:any)=>new Proxy({}, {get(_,key){const target=get(),value=target?.[key];return typeof value==="function"?value.bind(target):value;}});
export const DataStore=lazy(()=>e1n.Api.DataStore),Notifications=lazy(()=>e1n.Api.Notifications);
export const RestAPI=lazy(()=>common().RestAPI),MessageStore=lazy(()=>common().MessageStore);
export const Modal=(props:any)=>common().React.createElement(common().Modal,props);
export const openModal=(...args:any[])=>common().openModal(...args);
export const openUserProfile=(id:string)=>e1n.Util.openUserProfile?.(id)??common().openUserProfileModal?.({userId:id});
export const getCurrentChannel=()=>common().ChannelStore.getChannel(common().SelectedChannelStore.getChannelId());
export const findByProps=(...args:any[])=>e1n.Webpack.findByProps(...args);
export const addContextMenuPatch=(...args:any[])=>e1n.Api.ContextMenu.addContextMenuPatch(...args);
export const removeContextMenuPatch=(...args:any[])=>e1n.Api.ContextMenu.removeContextMenuPatch(...args);
export const allowed=(id:string)=>!!id&&!!common().RelationshipStore?.isFriend(id);
