/* SPDX-License-Identifier: GPL-3.0-or-later */
export function MemoryPanel({React,api}:any){
 const [rows,setRows]=React.useState([]),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
 const read=async()=>{setBusy(true);try{setRows(await api.memorySnapshot());setError('');}catch{setError('تعذّرت قراءة الذاكرة.');}finally{setBusy(false);}};
 React.useEffect(()=>{void read();},[]);
 const labels:any={Browser:'التطبيق الرئيسي',Tab:'الواجهة والنوافذ',GPU:'الرسم والفيديو',Utility:'الخدمات المساعدة',Other:'أخرى'};
 const format=(n:number|null)=>n===null?'—':(n/1024).toFixed(1)+' MiB';
 return <section className="ac-native-settings-section">
  <div className="ac-native-setting"><h3>ذاكرة هذا التطبيق</h3><button className="ac-native-button" disabled={busy} onClick={read}>{busy?'جارٍ القياس…':'تحديث القياس'}</button></div>
  {error&&<p role="alert">{error}</p>}
  {rows.length>0&&<table style={{width:'100%',textAlign:'start',lineHeight:2.1}}>
  <thead><tr>{['النوع','العمليات','في الرام','خاصة'].map(x=><th key={x} style={{textAlign:'start'}}>{x}</th>)}</tr></thead>
  <tbody>{rows.map((r:any)=><tr key={r.name}><td>{labels[r.name]}</td><td>{r.count}</td><td dir="ltr" style={{textAlign:'right'}}>{format(r.resident)}</td><td dir="ltr" style={{textAlign:'right'}}>{format(r.privateKiB)}</td></tr>)}</tbody></table>}
  <p className="ac-native-muted">لقطة عند فتح الإعدادات أو تحديث القياس. قد تتكرر الذاكرة المشتركة بين العمليات. قارن القراءة قبل المكالمة وأثناءها.</p>
 </section>;
}
