// SPDX-License-Identifier: GPL-3.0-or-later
export const shortcuts = {
    SharePainter: ["ارسم على الشير", "M4 16 16 4l4 4L8 20H4zM13 7l4 4"],
    KyveStage: [
        "جلسة الفويس",
        "M3 6l9-4 9 4v12l-9 4-9-4zM3 6l9 5 9-5M12 11v11",
    ],
    KyveSoundLab: ["استوديو الفلاتر", "M3 12h3M8 5v14M12 2v20M16 6v12M19 12h3"],
    QuickPanel: ["تحكم المكالمة", "M4 8h16M4 16h16M9 5v6M15 13v6"],
    EchoStudio: ["الصدى", "M3 10v4M7 6v12M12 3v18M17 6v12M21 10v4"],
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
            const title = titleFor && ["SharePainter","KyveStage","KyveSoundLab"].includes(name) ? titleFor(name) : original;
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
`;
