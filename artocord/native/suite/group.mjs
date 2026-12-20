// SPDX-License-Identifier: GPL-3.0-or-later
// Keep simulated channels separate from Discord's channel cache and network actions.
export function groups(
    panel,
    host,
    key,
    ar,
    notice,
    add,
    btn,
    earn,
    route = {},
) {
    const t = (en, sa) => (ar ? sa : en);
    const { UserStore: users, RelationshipStore } = host.Webpack.Common;
    const self = users?.getCurrentUser?.()?.id;
    if (!self) return add(panel, "p", t("Sign in first", "سجّل دخول أول"));
    const root = add(panel, "div");
    root.className = "groups";
    root.dir = ar ? "rtl" : "ltr";
    let rooms = [];
    try {
        rooms = JSON.parse(localStorage.getItem(key) || "[]");
        if (!Array.isArray(rooms)) rooms = [];
    } catch {}
    const user = (id) => users.getUser?.(id);
    const name = (id) =>
        user(id)?.globalName ||
        user(id)?.username ||
        (id === self ? t("Me", "أنا") : id);
    function save() {
        if (users.getCurrentUser()?.id !== self) return;
        try {
            localStorage.setItem(key, JSON.stringify(rooms));
            route.save?.();
        } catch {
            notice(
                t(
                    "Storage full. Changes are temporary.",
                    "التخزين مليان، تغييراتك مؤقتة",
                ),
            );
        }
    }
    function row(parent) {
        const n = add(parent, "div");
        n.className = "gRow";
        return n;
    }
    function avatar(parent, id, src) {
        const pic = src || user(id)?.getAvatarURL?.(undefined, 64);
        if (pic) {
            const img = add(parent, "img");
            img.alt = "";
            img.src = pic;
        } else add(parent, "i", id ? name(id).slice(0, 1) : "#");
    }
    function field(parent, placeholder, maxLength = 80) {
        const f = add(parent, "input");
        Object.assign(f, { placeholder, maxLength, dir: "auto", type: "text" });
        return f;
    }
    function edit(room) {
        root.replaceChildren();
        const top = row(root);
        let photo = room?.photo;
        const pick = add(top, "input");
        pick.type = "file";
        pick.hidden = true;
        pick.accept = "image/png,image/jpeg,image/webp";
        const logo = btn(top, "", () => pick.click());
        logo.title = t("Group photo", "صورة القروب");
        avatar(logo, null, photo);
        pick.onchange = async () => {
            const f = pick.files[0];
            if (!f) return;
            try {
                if (f.size > 3000000) throw Error();
                const bitmap = await createImageBitmap(f, {
                    resizeWidth: 96,
                    resizeHeight: 96,
                });
                const c = document.createElement("canvas");
                c.width = c.height = 96;
                c.getContext("2d").drawImage(bitmap, 0, 0);
                bitmap.close();
                photo = c.toDataURL();
                logo.replaceChildren();
                avatar(logo, null, photo);
            } catch {
                notice(
                    t("Choose an image under 3 MB", "اختَر صورة أقل من ٣ ميغا"),
                );
            }
        };
        const title = field(top, t("Group name", "وش نسمي القروب؟"), 48);
        title.value = room?.title || "";
        if (rooms.length)
            btn(top, t("Back", "رجوع"), () => chat(room || rooms[0]));
        const search = field(
            root,
            t(
                "Search friends or paste user ID",
                "دوّر باسم خويك أو الصق آيدي شخص",
            ),
            64,
        );
        const chosen = new Set(room?.ids || []);
        const chips = row(root);
        chips.classList.add("chips");
        const list = add(root, "div");
        list.className = "gList";
        const friends =
            RelationshipStore ?? host.Webpack.findStore?.("RelationshipStore");
        const ids = Array.from(friends?.getFriendIDs?.() ?? []);
        const submit = btn(
            root,
            room ? t("Save", "احفظ") : t("Create group", "سوّ القروب"),
            () => {
                if (!chosen.size) return;
                const result = room || { messages: [] };
                Object.assign(result, {
                    title:
                        title.value.trim() ||
                        [...chosen].map(name).join(", ").slice(0, 48),
                    ids: [...chosen],
                    photo,
                });
                if (!room) rooms.unshift(result);
                save();
                if (!route.created?.(rooms.indexOf(result))) chat(result);
                earn("demo");
            },
        );
        submit.className = "primary";
        function draw() {
            chips.replaceChildren();
            list.replaceChildren();
            submit.disabled = !chosen.size;
            for (const id of chosen)
                btn(chips, name(id) + " ×", () => {
                    chosen.delete(id);
                    draw();
                });
            const q = search.value.trim().toLowerCase();
            const raw = q.match(/^(?:<@!?)?(\d{15,20})>?$/)?.[1];
            const options = raw
                ? [raw]
                : ids.filter(
                      (id) =>
                          !q ||
                          [id, name(id), user(id)?.username]
                              .join(" ")
                              .toLowerCase()
                              .includes(q),
                  );
            for (const id of options
                .filter((i) => i !== self && !chosen.has(i))
                .slice(0, 60)) {
                const b = btn(list, "", () => {
                    chosen.add(id);
                    search.value = "";
                    draw();
                });
                b.className = "gRow";
                avatar(b, id);
                add(b, "span", name(id));
                add(
                    b,
                    "small",
                    user(id)?.username
                        ? "@" + user(id).username
                        : t("ID only", "آيدي بس"),
                );
                add(b, "strong", "+");
            }
            if (!list.childElementCount)
                add(
                    list,
                    "p",
                    t("Paste another user ID", "الصق آيدي شخص ثاني"),
                );
        }
        search.oninput = draw;
        draw();
    }
    function chat(room) {
        route.select?.(rooms.indexOf(room));
        root.replaceChildren();
        const top = row(root);
        avatar(top, null, room.photo);
        const switcher = add(top, "select");
        rooms.forEach((r, i) => {
            const opt = add(
                switcher,
                "option",
                r.title + " · " + (r.ids.length + 1),
            );
            opt.value = i;
            opt.selected = r === room;
        });
        switcher.onchange = () => chat(rooms[switcher.value]);
        btn(top, t("Members", "الأعضاء"), () => edit(room));
        btn(top, t("+ New", "+ جديد"), () => edit());
        const del = btn(top, t("Delete", "حذف"), () => {
            del.hidden = true;
            btn(top, t("Confirm delete", "تأكيد الحذف"), () => {
                rooms = rooms.filter((r) => r !== room);
                save();
                const initial = rooms[route.index ?? 0];
                initial ? chat(initial) : edit();
            });
        });
        const log = add(root, "div");
        log.className = "gLog";
        const line = row(root);
        add(line, "strong", "FakeDM");
        const author = add(line, "select");
        for (const id of [self, ...room.ids]) {
            const opt = add(author, "option", name(id));
            opt.value = id;
        }
        const mode = add(line, "select");
        [
            t("Message", "رسالة"),
            t("Call", "مكالمة"),
            t("Missed call", "مكالمة فائتة"),
        ].forEach((label, i) => (add(mode, "option", label).value = i));
        const date = add(line, "input");
        date.type = "datetime-local";
        date.title = t("Optional time", "وقت اختياري");
        const bottom = row(root);
        const msg = field(
            bottom,
            t("Local message", "اكتب بالقروب المحلي"),
            2000,
        );
        mode.onchange = () => (msg.disabled = mode.value !== "0");
        function paint() {
            log.replaceChildren();
            add(log, "small", room.ids.map(name).join(" · "));
            for (const m of room.messages) {
                const item = row(log);
                avatar(item, m.id);
                const body = add(item, "div");
                add(body, "strong", name(m.id));
                add(
                    body,
                    "small",
                    "  " + new Date(m.time).toLocaleString(ar ? "ar-SA" : "en"),
                );
                const content = add(body, "div");
                content.dir = "auto";
                content.textContent =
                    m.mode === "0"
                        ? m.text
                        : "☎ " + mode.options[m.mode].textContent;
                btn(item, "×", () => {
                    room.messages = room.messages.filter((v) => v !== m);
                    save();
                    paint();
                });
            }
            log.scrollTop = log.scrollHeight;
        }
        const send = btn(bottom, t("Add", "أضف"), () => {
            const time = date.value
                ? new Date(date.value).getTime()
                : Date.now();
            if (
                !Number.isFinite(time) ||
                (!msg.value.trim() && mode.value === "0")
            )
                return;
            room.messages.push({
                id: author.value,
                time,
                mode: mode.value,
                text: mode.value === "0" ? msg.value.trim() : "",
            });
            room.messages = room.messages.slice(-200);
            msg.value = "";
            save();
            paint();
            msg.focus();
        });
        send.className = "primary";
        msg.onkeydown = (e) => {
            if (e.key === "Enter" && !e.isComposing) {
                e.preventDefault();
                send.click();
            }
        };
        paint();
    }
    const initial = rooms[route.index ?? 0];
    initial ? chat(initial) : edit();
}
