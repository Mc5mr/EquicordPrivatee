/* SPDX-License-Identifier: GPL-3.0-or-later */
let recent:any, measuring:Promise<any>|undefined;
export function MemoryPanel({React,api}:any){
 const [rows,setRows]=React.useState([]),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
 const [profile,setProfile]=React.useState(recent),[sampling,setSampling]=React.useState(!!measuring);
 const read=async()=>{setBusy(true);try{setRows(await api.memorySnapshot());setError('');}catch{setError('تعذّر قياس الرام.');}finally{setBusy(false);}};
 const sample=async()=>{
  setSampling(true);
  try{
   measuring??=api.samplePlugins().then((p:any)=>{if(p)recent=p;return p;}).finally(()=>{measuring=undefined;});
   const value=await measuring;
   if(value)setProfile(value);
  }catch{setProfile({error:true});}finally{setSampling(false);}
 };
 React.useEffect(()=>{void read();if(measuring)void sample();},[]);
 const labels:any={Browser:'المشغّل',Tab:'الواجهة والنوافذ',GPU:'الرسم والفيديو',Utility:'الخدمات',Other:'أخرى'};
 const format=(n:number|null)=>n===null?'—':(n/1024).toFixed(1)+' MiB';
 return <section className="ac-native-settings-section">
  <div className="ac-native-setting"><h3>استهلاك الرام</h3><button className="ac-native-button" disabled={busy} onClick={read}>{busy?'نقيس…':'تحديث الأرقام'}</button></div>
  {error&&<p role="alert">{error}</p>}
  {rows.length>0&&<table style={{width:'100%',textAlign:'start',lineHeight:2.1}}>
   <thead><tr>{['النوع','العمليات','في الرام','خاصة'].map(x=><th key={x} style={{textAlign:'start'}}>{x}</th>)}</tr></thead>
   <tbody>{rows.map((r:any)=><tr key={r.name}><td>{labels[r.name]}</td><td>{r.count}</td><td dir="ltr" style={{textAlign:'right'}}>{format(r.resident)}</td><td dir="ltr" style={{textAlign:'right'}}>{format(r.privateKiB)}</td></tr>)}</tbody></table>}
  <p className="ac-native-muted">الأرقام لهذي النسخة فقط. بعض الذاكرة مشتركة بين أكثر من عملية.</p>
  <div className="ac-native-setting"><div><strong>أي بلوقن يستهلك أكثر؟</strong>
   <p className="ac-native-muted">ابدأ القياس وسوّ الشي اللي يثقّل عليك. ارجع هنا بعد ١٥ ثانية.</p></div>
   <button className="ac-native-button ac-primary" disabled={sampling} onClick={sample}>{sampling?'القياس شغّال…':'قياس البلوقنات'}</button></div>
  {!sampling&&profile&&(profile.error?<p role="alert">اقفل أدوات المطوّر وانتظر ١٥ ثانية وجرّب مرة ثانية.</p>:<>
   <p className="ac-native-muted">عيّنة من الذاكرة الجديدة اللي قدرنا نربطها بالبلوقنات. ما تشمل كل استهلاك التطبيق أو الذاكرة المحجوزة قبل القياس.</p>
   {profile.plugins.length===0?<p>ما ظهر نشاط كافي نقدر ننسبه لبلوقن محدد.</p>:profile.plugins.map(({name,bytes}:any)=><div className="ac-sample-row" key={name} dir="ltr"><bdi>{name}</bdi><progress max={profile.assigned} value={bytes}/><bdi>{bytes<1048576?Math.ceil(bytes/1024)+' KiB':format(bytes/1024)}</bdi></div>)}
  </>)}
 </section>;
}
