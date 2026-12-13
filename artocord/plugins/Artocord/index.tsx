/* SPDX-License-Identifier: GPL-3.0-or-later */
import definePlugin from "@utils/types";
import { React } from "@webpack/common";
function openUpdater(){const api=(window as any).ArtocordNative;if(api?.openUpdater)return api.openUpdater();}
export default definePlugin({name:"Artocord",description:"artocord desktop subscription and signed application updates.",authors:[{name:"Mc5mr",id:523157034141745153n}],required:true,settingsAboutComponent:()=> <div dir="rtl"><h3>artocord 160</h3><p>التفعيل والإعدادات محفوظة على هذا الجهاز. افتح Updater للتحقق من الإصدار الجديد وتنزيله وتثبيته.</p><button type="button" onClick={()=>void openUpdater()}>Updater</button></div>});
