"""Run from artocord with Chromium and Python Playwright. Optional path to previous suite."""
import functools, http.server, threading, sys, tempfile, shutil, pathlib, json
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def metrics(session):
    return {m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}

with tempfile.TemporaryDirectory() as d, sync_playwright() as p:
    versions=['native/suite']+sys.argv[1:]
    for i,folder in enumerate(versions):
        shutil.copytree(folder,pathlib.Path(d)/str(i))
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=d))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    for i,folder in enumerate(versions):
        page=browser.new_page()
        page.goto('http://127.0.0.1:%d/%d/'%(server.server_port,i))
        c=page.context.new_cdp_session(page)
        c.send('Performance.enable')
        page.evaluate("""async()=>{
          document.body.innerHTML='<div id="app-mount"><div id="chat" data-list-id="chat-messages"></div></div>';
          const {suite}=await import('./index.mjs'),{names}=await import('./names.mjs');
          const plugins=Object.fromEntries(Object.keys(names).map(name=>[name,{name}]));
          window.items=suite({Plugins:{plugins},Webpack:{Common:{}},Api:{DataStore:{get:async()=>null}}});
          for(const item of items)plugins[item.name]=item;
          window.burst=async()=>{
            const chat=document.querySelector('#chat');
            const start=performance.now();
            for(let i=0;i<100;i++){
              for(let j=0;j<20;j++){
                const msg=document.createElement("div");
                msg.id="message-content-"+j;
                msg.textContent="Settings";
                chat.append(msg);
              }
              await Promise.resolve();
              chat.replaceChildren();
            }
            return performance.now()-start;
          }
        }""")
        for state in ['off','active','stopped','cycled']:
            if state=='active':page.evaluate('()=>items.forEach(x=>x.start())')
            if state=='stopped':page.evaluate('()=>[...items].reverse().forEach(x=>x.stop())')
            if state=='cycled':
                page.evaluate('''async()=>{for(let i=0;i<25;i++){items.forEach(x=>x.start());await Promise.resolve();[...items].reverse().forEach(x=>x.stop());}}''')
            page.wait_for_timeout(200)
            c.send('HeapProfiler.collectGarbage')
            a=metrics(c)
            page.wait_for_timeout(3000)
            b=metrics(c)
            page.evaluate('()=>burst()')
            runs=sorted(page.evaluate('()=>burst()') for _ in range(15))
            print(folder,state,json.dumps(dict(heapMiB=round(a['JSHeapUsedSize']/1048576,3),
                idleTaskMs=round(1000*(b['TaskDuration']-a['TaskDuration']),3),nodes=a['Nodes'],
                listeners=a['JSEventListeners'],medianBurstMs=round(runs[7],2))),flush=True)
        page.close()
    browser.close()
    server.shutdown()
