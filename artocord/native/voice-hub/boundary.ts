/* SPDX-License-Identifier: GPL-3.0-or-later */
declare const e1n:any;
export default {wrap(Component:any) {
 let Safe:any;
 return function Home(props:any) {
   const {React}=e1n.Webpack.Common;
   Safe??=e1n.Components?.ErrorBoundary?.wrap?.(Component,{noop:true})??Component;
   return React.createElement(Safe,props);
 };
}};
