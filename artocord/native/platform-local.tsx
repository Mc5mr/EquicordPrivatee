// SPDX-License-Identifier: GPL-3.0-or-later
import { React, UserStore } from "@webpack/common";
import { badge, platforms } from "./local-platform.mjs";

function Label() {
    const name=React.useSyncExternalStore(badge.subscribe,badge.snapshot);
    return name==="Off"?null:<span title="شارة محلية • PlatformSpooferLocal" dir="ltr" style={{fontSize:11,color:"var(--text-muted)",marginInline:4}}>{name}</span>;
}
function choose() {
    const value=React.useSyncExternalStore(badge.subscribe,badge.snapshot);
    const [error,setError]=React.useState("");
    async function change(event:any) {
        try {
            const saved=await (window as any).ArtocordNative.setDesktopSettings({localPlatform:event.target.value});
            badge.set(saved.values.localPlatform);
            setError("");
        } catch {setError("تعذّر حفظ المنصة.");}
    }
    return <div dir="rtl"><p>اختر شارة تظهر لك فقط بجانب اسمك. لا تغيّر بيانات اتصال Discord أو المنصة عند الآخرين.</p>
        <label>المنصة <select value={value} onChange={change}>{platforms.map(name=><option key={name} value={name}>{name==="Off"?"إخفاء":name}</option>)}</select></label>
        {error&&<p role="alert">{error}</p>}</div>;
}
function own(id:string) { return id&&id===UserStore.getCurrentUser()?.id?<Label/>:null; }
export default {
    name:"PlatformSpooferLocal",
    description:"Local platform badge for your name only. شارة المنصة المحلية",
    tags:["PlatformSpoofer","PlatformDSpoofer","platform","شارة"],
    authors:[{name:"Mc5mr",id:523157034141745153n}],
    dependencies:["MemberListDecoratorsAPI","NicknameIconsAPI"],
    settingsAboutComponent:choose,
    renderMemberListDecorator:(props:any)=>own(props.user?.id),
    renderNicknameIcon:(props:any)=>own(props.userId)
};
