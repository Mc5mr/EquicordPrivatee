/* SPDX-License-Identifier: GPL-3.0-or-later */
// A background renewal may retry a transport error, but must never grant
// more time. The signed deadline, explicit denial and cold boot are strict.
export function renewalController({client,lock,set=setTimeout,clear=clearTimeout}) {
    let expiry,renewal,busy,epoch=0,armed=false,failures=0;
    const remaining=()=>client.deadline-client.monotonic();
    function stop(){
        clear(expiry);clear(renewal);
        armed=false;epoch++;busy=undefined;failures=0;
    }
    function deny(reason){
        stop();
        lock(reason||'تعذّر تجديد الاشتراك. تأكد من الاتصال وحاول مرة ثانية.');
    }
    function arm(){
        stop();
        if(!client.valid())return deny();
        armed=true;
        const current=epoch;
        const expire=()=>{
            if(!armed||current!==epoch)return;
            if(!client.valid())return deny();
            expiry=set(expire,Math.max(1,Math.ceil(remaining())));
        };
        expire();
        renewal=set(refresh,Math.min(60000,Math.max(1000,Math.floor(remaining()/2))));
    }
    function refresh(){
        if(!armed)return;
        if(!client.valid())return deny();
        if(busy)return busy;
        clear(renewal);
        const current=epoch;
        busy=(async()=>{
            try{
                await client.refresh();
                if(current===epoch)arm();
            }catch(error){
                if(current!==epoch)return;
                if(!error?.transient||!client.valid())return deny(error?.message);
                const delay=Math.min(30000,5000*2**Math.min(3,failures++));
                if(remaining()>delay)renewal=set(refresh,delay);
            }finally{
                if(current===epoch)busy=undefined;
            }
        })();
        return busy;
    }
    return {arm,stop,refresh};
}
