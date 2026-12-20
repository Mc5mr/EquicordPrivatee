// SPDX-License-Identifier: GPL-3.0-or-later
export const shortcuts = {
    SharePainter: ["ارسم على الشير", "M4 16 16 4l4 4L8 20H4zM13 7l4 4"],
    QuickPanel: ["تحكم المكالمة", "M4 8h16M4 16h16M9 5v6M15 13v6"],
    KyveStudio: [
        "ضبط المايك",
        "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6",
    ],
    ShareCover: [
        "صورة الانتظار",
        "M3 4h18v14H3ZM3 15l6-6 8 9M13 13l3-3 5 5M9 21h6",
    ],
};
export const units = {
    vocal: ["وضوح الفوكال", "dB"],
    bassHz: ["تردد البيس", "Hz"],
    bass: ["الجهير", "dB"],
    mid: ["الترددات المتوسطة", "dB"],
    treble: ["الترددات العالية", "dB"],
    compression: ["الضغط", ""],
    delay: ["تأخير الصدى", "ms"],
    feedback: ["تكرار الصدى", "%"],
    echo: ["مستوى الصدى", "%"],
    glass: ["ضبابية الخلفية", "px"],
    motion: ["مدة الحركة", "ms"],
};
export function header(name, common, api, open, titleFor) {
    const shortcut = shortcuts[name];
    if (!shortcut) return;
    const [original, path] = shortcut;
    const icon = ({ width = 20, height = 20, className } = {}) =>
        common.React.createElement(
            "svg",
            {
                width,
                height,
                className,
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 1.9,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                "aria-hidden": true,
            },
            common.React.createElement("path", { d: path }),
        );
    return {
        icon,
        render: () => {
            const title =
                titleFor &&
                ["SharePainter"].includes(name)
                    ? titleFor(name)
                    : original;
            const h = common.React.createElement;
            const onClick = (e) => open(name, e?.currentTarget);
            return api.HeaderBar?.HeaderBarButton
                ? h(api.HeaderBar.HeaderBarButton, {
                      icon,
                      tooltip: title,
                      onClick,
                  })
                : h(
                      "button",
                      {
                          onClick,
                          title,
                          "aria-label": title,
                          style: {
                              background: "transparent",
                              color: "var(--interactive-normal)",
                              cursor: "pointer",
                              display: "flex",
                              WebkitAppRegion: "no-drag",
                          },
                      },
                      h(icon),
                  );
        },
    };
}
export const theme = `
:host{font:14px/1.55 var(--font-primary,system-ui),Tahoma,sans-serif;color:var(--text-normal,#e7e7eb);direction:rtl;color-scheme:dark}
*{box-sizing:border-box;min-width:0} [hidden]{display:none!important}
section,aside,output,.island{position:fixed;z-index:2147483000;background:var(--background-floating,#18191c);border:1px solid #ffffff1c;border-radius:14px;box-shadow:0 8px 30px #0006;padding:16px}
section{top:42px;right:14px;width:min(342px,calc(100vw - 20px));max-height:calc(100dvh - 56px);overflow:auto;scrollbar-width:thin;scrollbar-color:#ffffff38 transparent;overscroll-behavior:contain}
article{padding:4px 0}
section,article{overflow-wrap:anywhere;text-align:right}
aside{left:12px;bottom:105px}output{top:80px;left:16px;max-width:70vw}
button,input,textarea{font:inherit;color:inherit}
button,input::file-selector-button{background:var(--background-modifier-selected,#34363c);border:0;border-radius:8px;cursor:pointer;margin:4px 0 0 5px;padding:7px 12px;font-weight:600;color:inherit}
button:hover,input::file-selector-button:hover{background:#5865f2;color:white}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #98a6ff;outline-offset:2px}
header,label{display:flex;align-items:center;justify-content:space-between;gap:8px}
header{direction:ltr;padding-bottom:10px;border-bottom:1px solid #ffffff18}
strong{font-size:16px}header button{margin:0;padding:0;width:28px;height:28px;background:transparent;font-size:20px}
p{white-space:pre-line;margin:10px 0;color:var(--text-muted,#b9bbc6)}p:empty{display:none}
label{margin:14px 0 3px;font-weight:500}
bdi{font:600 13px system-ui;color:#b5bdff;font-variant-numeric:tabular-nums}
select{direction:ltr;text-align:left;text-overflow:ellipsis;font:inherit;color:inherit;background:#24262f;border:1px solid #ffffff25;border-radius:7px;width:100%;padding:7px;margin:3px 0}
input,textarea,img{display:block;width:100%;max-width:100%;margin:0;accent-color:var(--brand-500,#7886ff)}
input[type=checkbox]{width:auto}input[type=color]{width:74px;height:32px}input:not([type]),input[type=number]{background:#10131d;border:1px solid #ffffff30;padding:8px;border-radius:8px;max-width:72%;margin:6px 0}input[type=range]{cursor:pointer;height:20px}textarea{resize:vertical;background:#0003;border:1px solid #ffffff23;border-radius:8px;padding:10px}
img{max-height:140px;object-fit:contain;border-radius:8px}
[data-cover]{background:#4752c4;color:white}
.island{top:34px;left:50%;transform:translateX(-50%);padding:5px 16px;max-width:44vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

section{inset:50% auto auto 50%!important;transform:translate(-50%,-50%);width:min(540px,94vw,90dvh);height:min(540px,94vw,90dvh);max-height:90dvh;box-shadow:0 28px 90px #0009,0 0 0 100vmax #05071070;border-radius:22px;padding:21px;background:#121622;color:#eef2ff}
section[data-plugin=FakeGroup]{width:min(690px,95vw);height:min(610px,92dvh)}
.groups{display:grid;gap:12px;text-align:start;font:14px/1.5 system-ui;color:#ecf2ff}
.groups .gRow{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.groups .gRow>*{flex:none}
.groups .gRow :is(select,input[type=text],span),.groups .gLog .gRow div{flex:1 1 90px}
.groups :is(button,select,input){border:0;background:#232c42;padding:9px 12px;margin:0;border-radius:11px;color:inherit}
.groups input{background:#0c1220;border:1px solid #35405b}
.groups button:hover{background:#3b4870}
.groups button:disabled{opacity:.5}
.groups .primary{background:#5967e8;color:white}
.groups :is(img,i){display:grid;place-items:center;background:#405480;font:600 16px system-ui;width:34px;height:34px;border-radius:50%;object-fit:cover}
.groups small{color:#aab6d0;font-size:12px}
.groups .gList,.groups .gLog{height:clamp(140px,34vh,285px);overflow:auto;background:#0e1422;padding:12px;border-radius:14px;scrollbar-width:thin}
.groups .gList button{width:100%;text-align:start;background:transparent}
.groups .gList button:hover{background:#243150}
.groups .gLog .gRow{padding:10px 2px;align-items:flex-start;white-space:pre-wrap}
.groups .gLog button{background:transparent;color:#98a6bf}
.groups .chips button{padding:4px 10px;background:#253758;color:#bcd5ff}
.groups input[type=datetime-local]{width:150px}
section header{padding-bottom:12px}section header strong{font:700 19px system-ui}section header button{background:#ffffff0c;border-radius:50%}
[data-plugin]:is([data-plugin=KyveSoundLab],[data-plugin=KyveStudio],[data-plugin=EchoStudio]){container-type:inline-size}
nav{display:flex;background:#090e18;border-radius:13px;padding:4px;gap:3px;margin:14px 0}
nav button{flex:1;background:transparent;color:#9faec6;margin:0;line-height:1.5;font-size:13px}
nav button[aria-pressed=true]{background:#334368;color:white;box-shadow:0 2px 6px #0004}
.page{font:14px/1.45 system-ui;text-align:start;color:#e1e9fd;padding:11px;border-radius:16px;background:#1b2233}
.page p{font-size:13px;line-height:1.45;margin:5px 0 9px;color:#bfcce3}
.page .signal{color:#61dfc0;font-weight:600;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.page meter{width:100%;height:10px;display:block}
.page label{display:block;margin:10px 0 4px}
.page select{background:#101727;color:#eef4ff;height:37px;margin-top:5px}
.page button{font-size:13px;padding:8px 12px;border-radius:10px;background:#35415a}
.page button:hover{background:#515e85}.page button.primary{background:#5559d9;color:white}
.page button:disabled{opacity:.42}
.page .hint{margin-top:10px;font-size:12px}
.rack{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.rack label{background:#111928;padding:10px;border-radius:12px;font-size:13px;margin:0}
.rack bdi{float:left;font-size:12px;color:#6bdfc8}
.rack input{margin-top:6px;accent-color:#65d9c4}
.chainBox [draggable]{padding:5px 9px;border-radius:9px;background:#111928;margin:4px 0}
.chainBox [draggable] button{margin:0;padding:5px 10px}
.chainBox label{display:flex}
@container (max-width:390px){.rack{grid-template-columns:1fr}.page{padding:9px}nav button{padding:6px 3px;font-size:12px}}
@media(max-width:550px){section{height:min(640px,90dvh);width:94vw;padding:12px}}
`;
