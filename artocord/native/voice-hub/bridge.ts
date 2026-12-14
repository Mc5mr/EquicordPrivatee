/* SPDX-License-Identifier: GPL-3.0-or-later */
// Keep the room model host-independent. Resolve the legacy UI bindings only
// after webpack is ready, never while the registry is being assembled.
declare const e1n:any;
function lazy(name:string) {
    return new Proxy({}, {get(_target, key) {
        const obj=e1n.Webpack.Common[name];
        const value=obj?.[key];
        return typeof value==="function" && name.endsWith("Store") ? value.bind(obj) : value;
    }});
}
export const React=lazy('React'), Menu=lazy('Menu'), ChannelStore=lazy('ChannelStore'),
 UserStore=lazy('UserStore'), GuildStore=lazy('GuildStore'), PermissionStore=lazy('PermissionStore'),
 PermissionsBits=lazy('PermissionsBits'), VoiceStateStore=lazy('VoiceStateStore'),
 RelationshipStore=lazy('RelationshipStore'), PresenceStore=lazy('PresenceStore'),
 ChannelActions=lazy('ChannelActions'), NavigationRouter=lazy('NavigationRouter');
export const FluxDispatcher={
 subscribe:(...args:any[])=>e1n.Webpack.Common.FluxDispatcher.subscribe(...args),
 unsubscribe:(...args:any[])=>e1n.Webpack.Common.FluxDispatcher.unsubscribe(...args)
};
export const createRoot=(el:HTMLElement)=>e1n.Webpack.Common.createRoot(el);
export const get=(key:string)=>e1n.Api.DataStore.get(key);
export const set=(key:string,data:unknown)=>e1n.Api.DataStore.set(key,data);
export const showNotification=async(value:unknown)=>e1n.Api.Notifications.showNotification(value);
