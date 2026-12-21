// SPDX-License-Identifier: GPL-3.0-or-later
// P is definePluginSettings in the pinned v158 renderer.
declare const P: any, e1n: any;
export const definePluginSettings = (definitions:any)=>P(definitions);
export const OptionType={STRING:0,NUMBER:1,BOOLEAN:3,SELECT:4,SLIDER:5};
export const makeRange=(min:number,max:number,step:number)=>Array.from({length:1+(max-min)/step},(_,i)=>min+i*step);
export const authors=()=>[{name:'Mc5mr',id:523157034141745153n},{name:'6mr_.',id:335996659546980352n}];
export const definePlugin=(value:any)=>({...value,enabledByDefault:false,authors:authors()});
export * from '../voice-hub/bridge';
export const SelectedChannelStore={getVoiceChannelId:()=>e1n.Webpack.Common.SelectedChannelStore.getVoiceChannelId()};
export const showToast=(...args:any[])=>e1n.Webpack.Common.showToast?.(...args);
export const useState=(...args:any[])=>e1n.Webpack.Common.React.useState(...args);
export const useEffect=(...args:any[])=>e1n.Webpack.Common.React.useEffect(...args);
export const findByPropsLazy=(...props:string[])=>new Proxy({}, {get(_,key){
    const target=e1n.Webpack.findByProps(...props);
    const value=target?.[key];
    return typeof value==='function'?value.bind(target):value;
}});
