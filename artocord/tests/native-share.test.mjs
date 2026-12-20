import { test } from "node:test";
import assert from "node:assert/strict";
import { desktopStream, nativeCover } from "../native/suite/share.mjs";
function fixture() {
    const history = [],
        photos = [];
    const c = {
        context: "stream",
        userId: "u",
        streamUserId: "u",
        selfVideo: true,
        conn: {
            setDesktopSourceWithOptions: (opts) => {
                history.push([opts.type, opts.sourceId]);
                return true;
            },
        },
    };
    const store = {
        getGoLiveSource: () => ({ desktopSource: { id: "screen:0:0" } }),
        getMediaEngine: () => ({ connections: new Set([c]) }),
    };
    const api = nativeCover(
        () => desktopStream(store, "u"),
        async (bytes) => {
            photos.push(bytes);
            return "window:902:0";
        },
        () => {},
    );
    return { c, history, store, api, photos };
}
test("outgoing stream changes to image and restores the exact original source", async () => {
    const { api, history, photos } = fixture();
    assert.equal(await api.toggle("png"), true);
    assert.equal(await api.toggle(), false);
    assert.deepEqual(history, [
        ["window", "902"],
        ["screen", "0"],
    ]);
    assert.deepEqual(photos, ["png", null]);
});
test("ignore remote streams, camera, duplicate shares and destroyed connections", () => {
    const { store, c } = fixture();
    assert.equal(desktopStream(store, "other"), null);
    for (const patch of [
        { context: "default" },
        { selfVideo: false },
        { destroyed: true },
        { streamUserId: "other" },
    ]) {
        assert.equal(
            desktopStream(
                {
                    ...store,
                    getMediaEngine: () => ({
                        connections: [{ ...c, ...patch }],
                    }),
                },
                "u",
            ),
            null,
        );
    }
    assert.equal(
        desktopStream(
            {
                ...store,
                getMediaEngine: () => ({ connections: [c, { ...c }] }),
            },
            "u",
        ),
        null,
    );
});
test("do not restore stale video into another stream", async () => {
    const { api, c, history } = fixture();
    await api.toggle("png");
    c.destroyed = true;
    await api.toggle();
    assert.equal(history.length, 1);
});
test("a rejected native change leaves the control idle", async () => {
    const { api, c, photos } = fixture();
    c.conn.setDesktopSourceWithOptions = () => false;
    await assert.rejects(api.toggle("png"));
    assert.equal(api.covered, false);
    assert.equal(photos.at(-1), null);
});

test("a share can wait for a sender and then use a connection map", () => {
    const { store, c } = fixture();
    const connections = new Map();
    store.getMediaEngine = () => ({ connections });
    assert.equal(desktopStream(store, "u"), null);
    connections.set("stream", c);
    assert.equal(desktopStream(store, "u").conn, c.conn);
});
