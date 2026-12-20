import test from "node:test";
import assert from "node:assert/strict";
import { validOrder } from "../native/suite/extras.mjs";
import { sanitize } from "../native/suite/model.mjs";
import { usage } from "../native/memory.mjs";
import { installPainter } from "../native/painter.mjs";
import { EventEmitter } from "node:events";

test("reject duplicate / unknown audio routes and clamp gains", () => {
    const normal = validOrder(null);
    assert.deepEqual(validOrder([...normal].reverse()), [...normal].reverse());
    assert.deepEqual(validOrder(["__proto__", ...normal.slice(1)]), normal);
    assert.deepEqual(validOrder(normal.map(() => "echo")), normal);
    assert.equal(sanitize({ bassHz: 500 }).bassHz, 260);
    assert.equal(sanitize({ vocal: -22 }).vocal, -9);
});
test("usage only returns aggregate data, never pid, titles or paths", async () => {
    let n = 0;
    const report = await usage(
        () => [
            {
                pid: 456,
                type: "Tab",
                memory: { workingSetSize: 384 },
                cpu: { cumulativeCPUUsage: n++ },
            },
        ],
        async () => {},
    );
    assert.equal(report.rows[0].resident, 384);
    assert.ok(report.corePercent > 0);
    assert.equal("pid" in report.rows[0], false);
    assert.equal(n, 2);
});
test("drawing window is guarded and closes with its owner", async () => {
    let handler, win;
    class Window extends EventEmitter {
        constructor(opts) {
            super();
            win = this;
            this.options = opts;
            this.webContents = new EventEmitter();
            this.webContents.setWindowOpenHandler = () => {};
        }
        destroy() {
            this.gone = true;
            this.emit("closed");
        }
        isDestroyed() {
            return !!this.gone;
        }
        async loadURL(url) {
            assert.match(url, /^data:text\/html/);
        }
        show() {
            this.visible = true;
        }
    }
    const owner = new EventEmitter();
    installPainter(
        {
            BrowserWindow: Window,
            ipcMain: { handle: (k, h) => (handler = h) },
            screen: {
                getCursorScreenPoint: () => 0,
                getDisplayNearestPoint: () => ({
                    bounds: { width: 800, height: 500 },
                }),
            },
        },
        (e) => e.allowed,
    );
    await assert.rejects(handler({}, true));
    await handler({ allowed: true, sender: owner }, true);
    assert.ok(win.visible && win.options.webPreferences.sandbox);
    await assert.rejects(
        handler({ allowed: true, sender: new EventEmitter() }, false),
    );
    owner.emit("did-navigate");
    assert.ok(win.gone);
    assert.equal(owner.listenerCount("destroyed"), 0);
});
