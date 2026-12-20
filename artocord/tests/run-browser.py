"""Run from artocord in an isolated Chromium profile with a synthetic microphone."""
import http.server, shutil, threading
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with http.server.ThreadingHTTPServer(('127.0.0.1',0), Quiet) as server, sync_playwright() as p:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=p.chromium.launch(executable_path=shutil.which("chromium"),args=["--autoplay-policy=no-user-gesture-required"])
    for name in ["suite-browser","extra-browser"]:
        page=browser.new_page()
        errors=[]
        page.on("pageerror",lambda err: errors.append(err.stack))
        page.goto(f'http://127.0.0.1:{server.server_port}/tests/{name}.html')
        for i in range(100):
            if page.title()=="passed" or errors: break
            page.wait_for_timeout(100)
        assert not errors and page.title()=="passed",(name,errors)
        print(name,page.title(),page.evaluate("window.results"))
        page.close()
    browser.close()
    server.shutdown()
