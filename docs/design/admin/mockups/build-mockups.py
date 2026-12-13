"""브랜드 톤 시안(에디터 · AI 대화 · 에이전트) HTML 생성기. 공통 CSS와 마스코트 심볼을 한 곳에 둔다."""
import pathlib
import sys

OUT = pathlib.Path(sys.argv[1])

BODY = "m723.2 208.8c-65.28 0-120.7 36.86-150.8 75.65-1.408 1.664-2.688 1.408-4.224 0-34.94-49.15-86.53-75.65-149.6-75.65-76.29 0-143.9 45.57-177.5 139.5-34.18 95.23-72.06 174.8-127.4 240-8.704 10.37-16.26 20.1-22.02 28.8-16.64 23.68-25.98 50.3-25.98 70.91 0 21.25 13.82 33.15 32.77 33.15 20.35 0 50.3-14.08 77.82-29.31 22.78-13.82 45.18-32.9 69.25-55.04 42.62-39.42 86.66-67.07 122.5-67.07 33.66 0 53.38 20.48 53.38 53.5 0 24.58-6.528 59.78-6.528 77.7 0 30.46 16.51 40.96 47.1 43.14 17.66 1.28 34.18 1.792 49.79 1.792 63.36 0 85.5-10.11 94.46-46.34 5.632-23.3 8.576-49.54 15.74-71.55 9.472-29.57 30.21-44.03 52.99-44.03 34.05 0 46.72 31.74 49.54 85.76 1.92 38.27 0.384 60.93 31.74 70.27 15.62 4.352 44.42 5.632 69.38 5.632 25.09 0 52.35-2.048 72.19-5.632 37.5-6.784 49.66-24.19 54.02-58.5 2.816-22.78 3.584-45.82 3.584-61.06 0-272.4-101.1-411.6-232.2-411.6z"
EYES = """<path d="m430.5 267.8c-81.92 0-117.8 45.95-117.8 99.46 0 31.36 4.736 64 13.18 84.1 10.88 25.22 34.94 34.56 64.9 34.56 15.62 0 34.3-2.176 51.46-5.248 51.33-9.6 69.12-33.92 69.12-73.6 0-26.11-1.792-55.42-6.784-78.85-8.704-41.34-31.74-60.42-74.11-60.42z" fill="#FBFBFB"/>
<path d="m687 284.9c-65.41 0-96 31.87-103.4 93.7-2.176 17.92-3.2 35.97-3.2 50.43 0 39.81 12.29 58.62 43.01 66.18 15.62 3.584 33.28 4.608 50.18 4.608 23.81 0 44.93-2.432 60.42-7.552 27.14-9.216 38.66-27.01 44.42-53.89 4.352-21.760 6.016-47.49 6.016-68.35 0-57.86-27.26-85.12-97.41-85.12z" fill="#FBFBFB"/>
<path d="m376.6 370.2c-27.14 0-46.85 20.86-46.85 48.26 0 34.82 20.61 57.6 46.59 57.6 27.65 0 48.13-22.02 48.13-52.61 0-30.21-21.76-53.25-47.87-53.25z" fill="#212223"/>
<path d="m639.7 379.5c-28.42 0-47.62 22.66-47.62 55.55 0 35.97 19.33 55.3 45.95 55.3 26.88 0 50.43-25.22 50.43-58.88 0-30.72-21.76-51.97-48.77-51.970z" fill="#212223"/>"""
TIP = "m103.2 616.2c-4.352 0-8.448 0.512-11.52 1.28-16.640 23.3-25.98 49.92-25.98 70.53 0 21.25 13.82 33.15 32.77 33.15 20.35 0 50.3-14.08 77.82-29.31 0.384-2.432 0.384-4.736 0.384-7.168 0-37.12-42.62-68.48-73.47-68.48z"
PILLOW = "M144.7 51.7C144.2 58.3 143.0 66.4 141.5 71.4C139.9 76.4 137.8 78.8 135.3 81.7C132.9 84.7 130.0 87.0 126.7 89.2C123.4 91.4 119.8 93.2 115.3 94.8C110.8 96.4 107.3 97.7 99.7 98.6C92.2 99.5 80.1 100.0 70.1 100.0C60.0 100.0 47.4 99.6 39.4 98.8C31.5 97.9 27.3 96.7 22.6 94.9C17.8 93.2 14.1 90.9 11.0 88.3C7.9 85.7 5.7 82.7 4.0 79.2C2.2 75.8 1.2 72.9 0.6 67.7C-0.1 62.5 -0.1 54.5 0.2 48.0C0.4 41.4 1.1 33.5 2.2 28.5C3.3 23.4 4.7 20.7 6.7 17.5C8.8 14.3 11.3 11.6 14.5 9.3C17.8 6.9 21.6 5.0 26.3 3.5C31.0 2.1 35.0 1.0 42.8 0.5C50.5 -0.1 62.8 -0.1 72.7 0.2C82.7 0.5 94.8 1.2 102.5 2.2C110.3 3.1 114.2 4.3 119.0 5.9C123.7 7.5 127.7 9.4 131.1 11.7C134.6 14.1 137.5 16.7 139.6 20.0C141.8 23.3 143.4 26.1 144.3 31.4C145.1 36.7 145.2 45.0 144.7 51.7Z"

SYMBOLS = f"""<svg width="0" height="0" style="position:absolute">
<symbol id="logo" viewBox="65.5 208.5 890 537.5"><path d="{BODY}" fill="#f53836"/>{EYES}<path d="{TIP}" fill="#22232b"/></symbol>
<symbol id="eyes" viewBox="0 0 720 497"><path d="{PILLOW}" transform="scale(4.9655 4.97)" fill="#f53836"/><g transform="translate(-188.6 -135.3)">{EYES}</g></symbol>
</svg>"""

I = {
    "back": '<path d="m15 18-6-6 6-6"/>',
    "eye": '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    "panel": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
    "down": '<path d="m6 9 6 6 6-6"/>',
    "right": '<path d="m9 18 6-6-6-6"/>',
    "check": '<path d="M20 6 9 17l-5-5"/>',
    "x": '<path d="M18 6 6 18M6 6l12 12"/>',
    "pen": '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a1 1 0 0 1 3 3l-9 9a2 2 0 0 1-.9.5l-2.9.8a.5.5 0 0 1-.6-.6l.8-2.9a2 2 0 0 1 .5-.9z"/>',
    "max": '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    "clip": '<path d="m16 6-8.4 8.6a2 2 0 0 0 2.8 2.8l8.4-8.6a4 4 0 1 0-5.7-5.7l-8.4 8.6a6 6 0 1 0 8.5 8.5l8.4-8.6"/>',
    "book": '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    "up": '<path d="m5 12 7-7 7 7M12 19V5"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "filepen": '<path d="m18 5-2.4-2.4A2 2 0 0 0 14.2 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2"/><path d="M21.4 12.6a1 1 0 0 0-3-3l-4 4a2 2 0 0 0-.5.9l-.8 2.9a.5.5 0 0 0 .6.6l2.9-.8a2 2 0 0 0 .9-.5z"/>',
    "lang": '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
    "doc": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    "tag": '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r=".5"/>',
    "image": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    "wrench": '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
    "trash": '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    "sliders": '<path d="M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3"/>',
    "folder": '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    "monitor": '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
    "moon": '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    "history": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
}
AIMARK = '<svg class="aimark" viewBox="0 0 720 497"><use href="#eyes"/></svg>'
SPARKLE = '<svg class="spark" viewBox="0 0 24 24"><path d="M9.9 15.5A2 2 0 0 0 8.5 14l-6.1-1.6a.5.5 0 0 1 0-1L8.5 9.9A2 2 0 0 0 9.9 8.5l1.6-6.1a.5.5 0 0 1 1 0L14 8.5a2 2 0 0 0 1.5 1.4l6.1 1.6a.5.5 0 0 1 0 1L15.5 14a2 2 0 0 0-1.4 1.5l-1.6 6.1a.5.5 0 0 1-1 0z"/></svg>'


def ic(name, cls="i"):
    return f'<svg class="{cls}" viewBox="0 0 24 24">{I[name]}</svg>'


def logo(w, h, extra=""):
    return f'<svg width="{w}" height="{h}" {extra}><use href="#logo"/></svg>'


def eyes(w, h):
    return f'<svg width="{w}" height="{h}"><use href="#eyes"/></svg>'


CSS = """
:root{--page:#f6f2f1;--card:#fff;--border:#ece3e2;--divider:#f3eeed;--ink:#2d1b19;--label:#695d5c;--muted:#8b8281;--field:#f4f0ee;--field2:#ede8e7;--hover:#faf7f6;--brand:#f53836;--deep:#e42226;--soft:#fff1f1;--softline:#fbe1e0;--ai:#c8231f;}
.wrap{width:100%;overflow:hidden;border-radius:12px}
.frame{position:relative;width:1440px;height:900px;transform-origin:0 0;display:flex;background:var(--page);color:var(--ink);font-family:"Pretendard Variable",Pretendard,-apple-system,system-ui,sans-serif;font-size:14px;letter-spacing:-.01em}
.i{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.9;flex:none}
.spark{width:13px;height:13px;fill:var(--ai);flex:none}
.aimark{width:19px;height:13px;flex:none}
.lacts{margin-left:auto;display:flex;gap:12px}
.lacts span{color:var(--label);cursor:pointer}
.lacts span.apply{color:var(--deep)}
.dot{position:absolute;top:6px;right:4px;width:10px;height:10px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 2px var(--page)}
.say{position:absolute;right:calc(100% - 6px);top:7px;height:24px;padding:0 9px;border-radius:9px 9px 3px 9px;background:#fff;border:1px solid var(--border);box-shadow:0 2px 6px rgba(80,30,30,.06);font-size:12px;font-weight:600;color:var(--label);white-space:nowrap;display:flex;align-items:center;gap:4px}
.say b{color:var(--deep)}
.card{position:relative;z-index:1;background:var(--card);border:1px solid var(--border);border-radius:24px;box-shadow:0 2px 6px rgba(80,30,30,.04),0 18px 40px -12px rgba(80,30,30,.10);display:flex;flex-direction:column;min-width:0}
.btn{height:40px;min-width:40px;border-radius:12px;background:var(--field);display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;font-weight:600;color:var(--ink)}
.btn.icon{padding:0;color:var(--label)}
.btn.on{background:var(--soft);color:var(--deep);box-shadow:inset 0 0 0 1px var(--softline)}
.btn.cta{background:var(--deep);color:#fff;font-weight:700;box-shadow:0 6px 14px -6px rgba(228,34,38,.55)}
.btn.sm{height:32px;min-width:32px;border-radius:10px;font-size:13px;padding:0 10px}
.btn.ghost{background:transparent;color:var(--label)}
.split{display:inline-flex;border-radius:12px;overflow:hidden;box-shadow:0 6px 14px -6px rgba(228,34,38,.55)}
.split span{height:40px;background:var(--deep);color:#fff;font-weight:700;display:inline-flex;align-items:center;padding:0 16px}
.split span+span{padding:0 10px;border-left:1px solid rgba(255,255,255,.28)}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;height:24px;padding:0 10px 0 8px;border-radius:8px}
.pill::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.pill.chg{color:#c2410c;background:#fff4ea}
.badge{position:absolute;min-width:18px;height:18px;border-radius:9px;background:var(--ink);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;border:2px solid #fff}
.peek{position:absolute;z-index:0;cursor:pointer}
.field{height:40px;border-radius:12px;background:var(--field);display:flex;align-items:center;gap:8px;padding:0 14px;color:var(--ink)}
.lbl{font-size:13px;font-weight:600;color:var(--ink);margin-bottom:8px;display:flex;align-items:center;gap:6px}
/* 사이드바 */
.side{width:248px;padding:26px 14px 16px;display:flex;flex-direction:column;gap:28px;flex:none}
.lockup{display:flex;align-items:center;gap:10px;padding:0 8px;font-weight:700;font-size:17px}
.nav{display:flex;flex-direction:column;gap:2px}
.nav a{display:flex;align-items:center;gap:10px;height:40px;padding:0 12px;border-radius:12px;color:var(--label);font-weight:500}
.nav a .i{width:18px;height:18px;stroke-width:1.75}
.nav a.on{background:var(--card);color:var(--ink);font-weight:700;box-shadow:0 1px 2px rgba(80,30,30,.05),0 0 0 1px var(--border)}
.nav a.on .i{stroke:var(--brand)}
.nav a .n{margin-left:auto;color:var(--muted);font-size:12px;font-weight:500}
.side .foot{margin-top:auto;display:flex;flex-direction:column;gap:2px}
.theme{display:flex;gap:2px;background:var(--field);border-radius:10px;padding:3px;margin:6px 4px 0}
.theme span{flex:1;height:26px;border-radius:8px;display:grid;place-items:center;color:var(--muted)}
.theme span.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(80,30,30,.08)}
.theme .i{width:15px;height:15px}
/* 에디터 */
.topbar{height:72px;flex:none;display:flex;align-items:center;gap:10px;padding:0 20px;border-bottom:1px solid var(--divider)}
.topbar .t{font-size:16px;font-weight:700}
.topbar .crumb{color:var(--muted);font-weight:500}
.topbar .tools{margin-left:auto;display:flex;align-items:center;gap:8px}
.saved{display:inline-flex;align-items:center;gap:5px;color:var(--muted);font-size:13px;margin-right:4px}
.saved .i{width:14px;height:14px}
.article{width:680px;margin:0 auto;padding:52px 0 0;line-height:1.75;font-size:15.5px;color:#3d2c2a}
.article h1{font-size:30px;line-height:1.3;letter-spacing:-.03em;margin:0 0 22px;color:var(--ink)}
.article h2{font-size:18px;margin:30px 0 8px;color:var(--ink)}
.article p{margin:0 0 14px}
.sug{background:linear-gradient(transparent 62%,#ffdcda 62%);border-radius:2px;color:var(--ai)}
.num{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--deep);color:#fff;font-size:11px;font-weight:700;margin-left:4px;vertical-align:2px;line-height:1}
code{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:13px;background:var(--field);padding:2px 6px;border-radius:6px}
.scard{position:absolute;z-index:3;width:440px;background:#fff;border:1px solid var(--border);border-radius:20px;box-shadow:0 4px 10px rgba(80,30,30,.06),0 24px 48px -12px rgba(80,30,30,.22);padding:14px 16px 16px;font-size:14px;line-height:1.6}
.scard .h{display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:10px}
.scard .h .nav2{margin-left:auto;color:var(--muted);font-weight:500;font-size:13px;display:flex;align-items:center;gap:6px}
.diff{background:var(--hover);border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:13.5px}
.diff del{color:var(--muted);text-decoration-color:#d9a5a3}
.diff ins{text-decoration:none;background:#ffe4e2;color:var(--ink);border-radius:3px;padding:0 1px}
.scard .row{display:flex;gap:8px;align-items:center;margin-top:12px}
.scard .row .field{flex:1;height:36px;font-size:13px;color:var(--muted);border-radius:10px}
/* 패널 */
.panel{width:340px;flex:none;padding:0}
.panel .ph{height:72px;display:flex;align-items:center;padding:0 16px 0 22px;font-weight:700;font-size:16px;border-bottom:1px solid var(--divider)}
.panel .ph .btn{margin-left:auto}
.panel .pb{padding:20px 22px;display:flex;flex-direction:column;gap:20px}
.mono{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:13px}
.chip{height:28px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1px var(--border);display:inline-flex;align-items:center;gap:4px;padding:0 6px 0 10px;font-size:13px;font-weight:500}
.chip .i{width:12px;height:12px;color:var(--muted)}
.switch{width:36px;height:20px;border-radius:10px;background:var(--field2);position:relative}
.switch::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.15)}
/* 대화 */
.chat{position:absolute;z-index:5;right:20px;bottom:20px;width:420px;height:640px;background:#fff;border:1px solid var(--border);border-radius:24px;box-shadow:0 4px 12px rgba(80,30,30,.07),0 32px 64px -16px rgba(80,30,30,.28);display:flex;flex-direction:column;overflow:hidden}
.chat .ch{height:60px;flex:none;display:flex;align-items:center;gap:4px;padding:0 10px 0 18px;border-bottom:1px solid var(--divider)}
.chat .ch .tt{font-weight:700;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chat .body{flex:1;padding:18px 18px 8px;display:flex;flex-direction:column;gap:18px;overflow:hidden;line-height:1.6}
.ub{align-self:flex-end;max-width:80%;background:var(--soft);box-shadow:inset 0 0 0 1px var(--softline);border-radius:18px 18px 6px 18px;padding:10px 14px}
.ab{display:flex;gap:10px}
.ab .av{flex:none;margin-top:1px}
.ab .c{flex:1;display:flex;flex-direction:column;gap:10px;min-width:0}
.trace{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--label)}
.trace div{display:flex;align-items:center;gap:8px}
.trace .i{width:14px;height:14px;color:var(--muted)}
.trace small{color:var(--muted);font-size:12px}
.approve{border:1px solid var(--border);border-radius:16px;overflow:hidden}
.approve .ah{background:var(--hover);padding:8px 14px;font-size:12px;font-weight:600;color:var(--label);display:flex;align-items:center;gap:6px}
.approve .ah::before{content:"";width:6px;height:6px;border-radius:50%;background:#f97316}
.approve .ai{padding:12px 14px 6px}
.approve .ai b{display:block;font-weight:600}
.approve .ai span{color:var(--muted);font-size:12px}
.approve .aa{display:flex;justify-content:flex-end;gap:6px;padding:6px 10px 10px}
.thinking{display:flex;align-items:center;gap:10px;color:var(--label);font-size:13px;font-weight:500}
.thinking i{display:inline-flex;gap:3px}
.thinking i b{width:4px;height:4px;border-radius:50%;background:var(--muted);opacity:.5}
.thinking i b:first-child{opacity:1}
.cin{margin:8px 12px 12px;border-radius:18px;background:var(--field);padding:12px 12px 10px 16px;display:flex;flex-direction:column;gap:10px}
.cin .ph2{color:var(--muted)}
.cin .tb{display:flex;align-items:center;justify-content:space-between}
.stop{width:32px;height:32px;border-radius:10px;background:var(--ink);display:grid;place-items:center}
.stop b{width:10px;height:10px;border-radius:2px;background:#fff}
"""

FIT = """<script>const w=document.getElementById('wrap'),f=document.getElementById('frame');const fit=()=>{const s=w.clientWidth/1440;f.style.transform=`scale(${s})`;w.style.height=__H__*s+'px'};fit();addEventListener('resize',fit);</script>"""


def page(title, inner, h=900):
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"/><title>{title}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css"/>
<style>{CSS}</style></head><body>{SYMBOLS}<div class="wrap" id="wrap"><div class="frame" id="frame" style="height:{h}px">{inner}</div></div>{FIT.replace("__H__", str(h))}</body></html>"""


# 마스코트 런처: 카드 윗변 뒤에서 눈만 내민다(카드 위 여백 30px).
def peek(right, badge=None):
    b = '<span class="dot"></span>' if badge else ""
    return f'<div class="peek" style="right:{right}px;top:2px">{logo(92, 56)}{b}</div>'


def topbar(extra_tools=""):
    return f"""<div class="topbar">
  <span class="btn icon">{ic("back")}</span>
  <span class="crumb">안내 /</span><span class="t">API 키 넣기</span><span class="pill chg">바뀜</span>
  <div class="tools">
    <span class="saved">{ic("check")}저장됨</span>
    <span class="btn icon">{ic("eye")}</span>
    {extra_tools}
    <span class="split"><span>발행하기</span><span>{ic("down")}</span></span>
  </div>
</div>"""


ARTICLE_REST = """<h2>키 만들기</h2>
<p>설정의 관리자 탭에서 새 키를 만든다. 키 이름은 쓰는 곳을 알아볼 수 있게 짓는다. 만든 키는 이 화면을 닫으면 다시 볼 수 없으니, 바로 사이트의 환경 변수에 넣어 둔다.</p>
<p>키는 쓰기 권한까지 가진다. 저장소에 올리지 않고, 새어 나갔다고 생각되면 곧바로 지우고 새로 만든다.</p>
<h2>사이트에 넣기</h2>
<p>환경 변수 이름은 <code>MONTI_API_KEY</code>이다. 배포한 뒤에는 사이트를 다시 시작해야 새 키를 읽는다.</p>"""

# ---------- 1. 에디터 + 글 설정 + 본문 속 AI 제안 ----------
editor = f"""
<div style="flex:1;display:flex;gap:12px;padding:34px 12px 12px;position:relative">
  {peek(12 + 340 + 12 + 24, 1)}
  <section class="card" style="flex:1">
    {topbar(f'<span class="btn icon on">{ic("panel")}</span>')}
    <div class="article">
      <h1>API 키 넣기</h1>
      <p><span class="sug">관리 화면에서 API 키를 넣는 길을 안내한다. 키는 처음 만들 때 한 번만 보인다.</span><span class="num">1</span></p>
      <div style="height:236px"></div>
      {ARTICLE_REST}
    </div>
    <div class="scard" style="left:calc(50% - 340px);top:238px">
      <div class="h">{eyes(26, 18)}요약 다듬기<span class="nav2">{ic("back")} 1 / 1 {ic("right")}</span></div>
      <div class="diff"><del>관리 화면에서 API 키를 넣는 길을 차근차근 안내한다. 키는 처음 만들 때 한 번만 보인다. 잃어버리면 새로 만든다.</del><br/><ins>관리 화면에서 API 키를 넣는 길을 안내한다. 키는 처음 만들 때 한 번만 보인다.</ins></div>
      두 문장으로 줄여 핵심만 남겼어요.
      <div class="row"><span class="field">이어서 부탁하기</span><span class="btn sm">버리기</span><span class="btn sm cta">받기</span></div>
    </div>
  </section>
  <aside class="card panel">
    <div class="ph">글 설정<span class="btn icon ghost">{ic("x")}</span></div>
    <div class="pb">
      <div><div class="lbl">주소</div><div class="field"><span class="mono" style="color:var(--muted)">/guide/</span><span class="mono">api-key</span></div></div>
      <div><div class="lbl">폴더</div><div class="field">{ic("folder")}안내<span style="margin-left:auto;color:var(--muted)">{ic("down")}</span></div></div>
      <div><div class="lbl">글쓴이</div><div class="field">정유나</div></div>
      <div><div class="lbl">태그</div><div class="field" style="height:auto;min-height:40px;padding:6px;flex-wrap:wrap;gap:6px"><span class="chip">리뷰{ic("x")}</span><span class="chip">번역{ic("x")}</span><span style="color:var(--muted);padding-left:4px">태그 더하기</span></div></div>
      <div><div class="lbl">SEO 제목 {AIMARK}<span class="lacts"><span>되돌리기</span><span class="apply">적용하기</span></span></div><div class="field" style="color:var(--ai)">Monti에서 API 키 넣는 법</div></div>
      <div style="display:flex;align-items:center;justify-content:space-between"><span class="lbl" style="margin:0">목록에 숨기기</span><span class="switch"></span></div>
    </div>
  </aside>
</div>"""

# ---------- 2. 에디터 + 떠 있는 AI 대화 ----------
chat = f"""
<div style="flex:1;display:flex;gap:12px;padding:34px 12px 12px;position:relative">
  {peek(36)}
  <section class="card" style="flex:1">
    {topbar(f'<span class="btn icon">{ic("panel")}</span>')}
    <div class="article" style="margin-left:150px">
      <h1>API 키 넣기</h1>
      <p><span class="sug">관리 화면에서 API 키를 넣는 길을 안내한다. 키는 처음 만들 때 한 번만 보인다.</span><span class="num">1</span></p>
      {ARTICLE_REST}
    </div>
  </section>
  <div class="chat">
    <div class="ch"><span class="tt">'API 키 넣기' 요약 다듬기</span><span class="btn icon ghost">{ic("pen")}</span><span class="btn icon ghost">{ic("max")}</span><span class="btn icon ghost">{ic("x")}</span></div>
    <div class="body">
      <div class="ub">요약을 두 문장으로 줄이고, 태그에 '보안'을 더해 줘.</div>
      <div class="ab"><span class="av">{eyes(28, 20)}</span><div class="c">
        <div class="trace"><div>{ic("book")}글 'API 키 넣기' 읽음 <small>1.2초</small></div><div>{ic("search")}'보안' 태그 찾음 <small>2건</small>{ic("right")}</div></div>
        <div>요약은 본문에 제안해 두었어요. 태그는 아래에서 승인해 주세요.</div>
        <div class="approve"><div class="ah">승인이 필요해요</div>
          <div class="ai"><b>'API 키 넣기'에 태그 '보안' 더하기</b><span class="mono">entries_update · 태그</span></div>
          <div class="aa"><span class="btn sm">거절</span><span class="btn sm cta">승인</span></div></div>
      </div></div>
      <div class="thinking">{eyes(28, 20)}생각하는 중 <i><b></b><b></b><b></b></i></div>
    </div>
    <div class="cin"><span class="ph2">Monti에게 부탁하기</span><div class="tb"><span style="color:var(--label)">{ic("clip")}</span><span class="stop"><b></b></span></div></div>
  </div>
</div>"""

# ---------- 3. 에이전트 첫 화면 ----------
side = f"""<aside class="side">
  <div class="lockup">{eyes(40, 28)}Monti 블로그</div>
  <nav class="nav">
    <a class="on"><svg class="i" viewBox="0 0 720 497" style="stroke:none;width:22px"><use href="#eyes"/></svg>에이전트</a>
    <a>{ic("doc")}글<span class="n">16</span></a><a>{ic("tag")}태그</a><a>{ic("image")}미디어</a><a>{ic("wrench")}도구</a>
  </nav>
  <div class="foot"><div class="nav"><a>{ic("trash")}휴지통</a><a>{ic("sliders")}설정</a></div>
  <div class="theme"><span>{ic("monitor")}</span><span class="on">{ic("sun")}</span><span>{ic("moon")}</span></div></div>
</aside>"""
starters = "".join(f'<span class="btn" style="font-weight:500;background:#fff;box-shadow:inset 0 0 0 1px var(--border)">{ic(i)}{t}</span>' for i, t in [("filepen", "새 글 초안 잡기"), ("book", "쓰다 만 초안 이어 쓰기"), ("lang", "미번역 글 한꺼번에 옮기기")])
agent = f"""{side}
<div style="flex:1;display:flex;padding:12px 12px 12px 0">
  <section class="card" style="flex:1;padding:28px 32px">
    <div style="display:flex;align-items:center;gap:12px"><span style="font-size:26px;font-weight:700;letter-spacing:-.03em">에이전트</span>
      <span class="btn" style="margin-left:auto;font-weight:500">{ic("history")}지난 대화</span></div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:60px">
      <div style="font-size:24px;font-weight:700;letter-spacing:-.03em;margin-bottom:92px">무엇을 함께 작업할까요?</div>
      <div style="position:relative;width:640px">
        <div style="position:absolute;left:50%;transform:translateX(-50%);top:-74px;z-index:0">{logo(150, 91)}</div>
        <div class="card" style="border-radius:22px;padding:18px 18px 14px 22px;gap:28px;box-shadow:0 2px 6px rgba(80,30,30,.05),0 24px 48px -16px rgba(80,30,30,.18)">
          <span style="color:var(--muted);font-size:15px">Monti에게 부탁하기</span>
          <div style="display:flex;justify-content:space-between;align-items:center"><span style="color:var(--label)">{ic("clip")}</span><span class="btn cta" style="width:36px;height:36px;min-width:36px;padding:0;border-radius:11px">{ic("up")}</span></div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:18px">{starters}</div>
    </div>
  </section>
</div>"""

(OUT / "editor-brand.html").write_text(page("Monti 에디터 — 브랜드 시안", editor))
(OUT / "chat-brand.html").write_text(page("Monti AI 대화 — 브랜드 시안", chat))
(OUT / "agent-brand.html").write_text(page("Monti 에이전트 — 브랜드 시안", agent))
print("ok")

# ---------- 4. 설정 · 컬렉션 필드 ----------
I.update({
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    "layers": '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/>',
    "lock": '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    "more": '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    "t_text": '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    "t_long": '<path d="M15 12H3M17 18H3M21 6H3"/>',
    "t_one": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>',
    "t_many": '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
    "t_url": '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    "t_bool": '<rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="16" cy="12" r="2.5"/>',
})
GRIP = '<svg class="grip" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>'
TYPES = {"text": ("t_text", "한 줄 글"), "long": ("t_long", "긴 글"), "one": ("t_one", "하나 고르기"), "many": ("t_many", "여럿 고르기"), "url": ("t_url", "주소"), "bool": ("t_bool", "켜고 끄기")}

CSS += """
.srail{width:168px;flex:none;display:flex;flex-direction:column;gap:2px}
.srail a{display:flex;align-items:center;gap:10px;height:40px;padding:0 12px;border-radius:12px;color:var(--label);font-weight:500}
.srail a .i{width:17px;height:17px;stroke-width:1.75}
.srail a.on{background:var(--field);color:var(--ink);font-weight:700}
.srail a .n{margin-left:auto;color:var(--muted);font-size:12px;font-weight:500}
.srail a.add{color:var(--muted);margin-top:8px}
.segs{height:40px;border-radius:12px;background:var(--field);display:inline-flex;padding:3px;gap:2px}
.segs span{padding:0 14px;border-radius:9px;display:flex;align-items:center;color:var(--label);font-weight:500;gap:5px}
.segs span.on{background:#fff;color:var(--ink);font-weight:700;box-shadow:0 1px 2px rgba(80,30,30,.08)}
.segs span small{color:var(--muted);font-weight:500;font-size:12px}
.fl{flex:1;min-width:0;display:flex;flex-direction:column}
.gh{display:flex;align-items:center;gap:8px;height:36px;padding:0 8px;margin-top:10px;font-size:13px;font-weight:700;color:var(--label)}
.gh small{color:var(--muted);font-weight:500}
.gh .ln{flex:1;height:1px;background:var(--divider)}
.gh.closed{color:var(--muted);font-weight:600;margin-top:0;height:40px;border-top:1px solid var(--divider)}
.gh.closed .i{width:14px;height:14px}
.fr{position:relative;display:flex;align-items:center;gap:10px;height:44px;padding:0 10px 0 6px;border-radius:12px;white-space:nowrap}
.fr .grip{width:14px;height:14px;fill:#cdc4c3;flex:none;opacity:0}
.fr.hov{background:var(--hover)}.fr.hov .grip{opacity:1}
.fr.sel{background:var(--soft);box-shadow:inset 0 0 0 1px var(--softline)}.fr.sel .grip{opacity:1}
.tile{width:28px;height:28px;border-radius:8px;background:var(--field);display:grid;place-items:center;color:var(--label);flex:none}
.tile .i{width:15px;height:15px}
.fr.sel .tile{background:#fff;color:var(--deep)}
.fr .nm{font-weight:600}
.fr .key{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12.5px;color:var(--muted)}
.fr .opts{color:var(--muted);font-size:13px;overflow:hidden;text-overflow:ellipsis;min-width:0}
.fr .ty{margin-left:auto;color:var(--label);font-size:13px;flex:none}
.req{font-size:11.5px;font-weight:700;color:var(--deep);background:var(--soft);height:20px;padding:0 6px;border-radius:6px;display:inline-flex;align-items:center;flex:none}
.reqslot{width:40px;display:flex;justify-content:flex-end;flex:none}
.branch{margin:2px 0 6px 20px;padding-left:18px;border-left:2px solid var(--border);display:flex;flex-direction:column}
.bl{display:flex;align-items:center;gap:6px;height:30px;font-size:12.5px;color:var(--label);font-weight:500}
.bl b{color:var(--ink);background:var(--field);border-radius:6px;padding:1px 7px;font-weight:600}
.bl.closed{color:var(--muted)}
.bl .i{width:13px;height:13px}
.addf{display:flex;align-items:center;gap:6px;height:34px;padding-left:12px;color:var(--muted);font-size:13px;font-weight:500}
.addf .i{width:14px;height:14px}
.note{color:var(--muted);font-size:12.5px;padding:4px 0 6px 20px}
.dsec{padding:18px 22px;border-bottom:1px solid var(--divider);display:flex;flex-direction:column;gap:14px}
.dsec h4{margin:0;font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px}
.dsec h4 small{color:var(--muted);font-weight:500}
.opt{display:flex;align-items:center;gap:8px;height:38px;border-radius:10px;padding:0 6px 0 4px}
.opt .grip{width:14px;height:14px;fill:#cdc4c3}
.opt .v{flex:1;height:34px;border-radius:9px;background:var(--field);display:flex;align-items:center;padding:0 12px}
.opt .v.edit{background:#fff;box-shadow:0 0 0 1.5px var(--deep),0 0 0 4px rgba(228,34,38,.12)}
.opt .i{color:var(--muted)}
.cond{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;color:var(--label)}
.cond .field{height:36px;border-radius:10px;font-weight:600;padding:0 10px 0 12px;gap:6px}
.cond .field .i{width:14px;height:14px;color:var(--muted)}
"""


def frow(t, name, key, opts="", req=False, cls=""):
    icon, tname = TYPES[t]
    o = f'<span class="opts">{opts}</span>' if opts else ""
    r = '<span class="req">필수</span>' if req else ""
    return f'<div class="fr {cls}">{GRIP}<span class="tile">{ic(icon)}</span><span class="nm">{name}</span><span class="key">{key}</span>{o}<span class="ty">{tname}</span><span class="reqslot">{r}</span></div>'


sside = f"""<aside class="side">
  <div class="lockup">{eyes(40, 28)}Monti 쇼케이스</div>
  <nav class="nav">
    <a>{ic("doc")}글<span class="n">26</span></a><a>{ic("tag")}태그<span class="n">8</span></a><a>{ic("user")}사람<span class="n">2</span></a><a>{ic("layers")}연재<span class="n">2</span></a><a>{ic("image")}미디어</a>
  </nav>
  <div class="foot"><div class="nav"><a>{ic("trash")}휴지통<span class="n">2</span></a><a>{ic("wrench")}도구</a><a class="on">{ic("sliders")}설정</a></div>
  <div class="theme"><span>{ic("monitor")}</span><span class="on">{ic("sun")}</span><span>{ic("moon")}</span></div></div>
</aside>"""

fields = f"""
<div class="gh">기본 <small>4</small><span class="ln"></span></div>
{frow("text", "제목", "title", req=True)}
{frow("long", "요약", "summary", cls="hov")}
{frow("one", "주제", "topic", "안내 · 소식 · 생각 · 리뷰")}
{frow("many", "계절", "seasons", "봄 · 여름 · 가을 · 겨울")}
<div class="gh">형식 <small>6</small><span class="ln"></span></div>
{frow("one", "형식", "format", "글 · 영상 · 링크", req=True)}
<div class="branch">
  <div class="bl"><b>영상</b>일 때</div>
  {frow("url", "영상 주소", "videoUrl", req=True)}
  {frow("one", "영상 출처", "videoSource", "YouTube · Vimeo · 직접 올림", cls="sel")}
  <div class="addf">{ic("plus")}영상일 때 필드</div>
  <div class="bl closed">{ic("right")}<b>링크</b>일 때 <small>2</small></div>
</div>
<div class="note">글일 때는 더 받는 필드가 없어요</div>
{frow("bool", "맨 위 고정", "pinned")}
<div class="gh closed" style="margin-top:12px">{ic("right")}미디어 <small>2</small></div>
<div class="gh closed">{ic("right")}관계 <small>2</small></div>
<div class="gh closed">{ic("right")}SEO <small>6</small><span style="margin-left:auto;display:flex;align-items:center;gap:4px;font-weight:500;font-size:12px">{ic("lock")}기본 제공</span></div>
<div style="display:flex;gap:18px;margin-top:8px"><div class="addf">{ic("plus")}필드 추가</div><div class="addf">{ic("plus")}묶음 추가</div></div>
"""

settings = f"""{sside}
<div style="flex:1;display:flex;gap:12px;padding:34px 12px 12px 0;position:relative;min-width:0">
  {peek(12 + 340 + 12 + 24)}
  <section class="card" style="flex:1;padding:24px 28px 20px">
    <div style="display:flex;align-items:center;gap:20px">
      <span style="font-size:26px;font-weight:700;letter-spacing:-.03em">설정</span>
      <span class="segs"><span>사이트</span><span>언어</span><span class="on">컬렉션</span><span>관리자</span></span>
      <span class="saved" style="margin-left:auto">{ic("check")}모두 저장됨</span>
    </div>
    <div style="display:flex;gap:24px;margin-top:26px;min-height:0">
      <nav class="srail">
        <a class="on">{ic("doc")}글<span class="n">22</span></a><a>{ic("tag")}태그<span class="n">3</span></a><a>{ic("user")}사람<span class="n">4</span></a><a>{ic("layers")}연재<span class="n">3</span></a>
        <a class="add">{ic("plus")}새 컬렉션</a>
      </nav>
      <div class="fl">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:2px">
          <span style="font-size:18px;font-weight:700">글</span><span class="key mono" style="color:var(--muted)">article</span>
          <span class="segs" style="margin-left:auto;height:34px"><span>기본</span><span class="on">필드 <small>22</small></span></span>
        </div>
        {fields}
      </div>
    </div>
  </section>
  <aside class="card panel">
    <div class="ph">영상 출처<span class="btn icon ghost" style="margin-left:auto">{ic("more")}</span><span class="btn icon ghost" style="margin-left:0">{ic("x")}</span></div>
    <div class="dsec">
      <div><div class="lbl">라벨</div><div class="field">영상 출처</div></div>
      <div><div class="lbl">종류</div><div class="field"><span class="tile" style="width:22px;height:22px;background:#fff">{ic("t_one")}</span>하나 고르기<span style="margin-left:auto;color:var(--muted)">{ic("down")}</span></div></div>
      <div style="display:flex;align-items:center;justify-content:space-between"><span class="lbl" style="margin:0">필수</span><span class="switch"></span></div>
    </div>
    <div class="dsec" style="gap:6px">
      <h4>선택지 <small>3</small></h4>
      <div class="opt">{GRIP}<span class="v">YouTube</span>{ic("more")}</div>
      <div class="opt">{GRIP}<span class="v edit">Vimeo|</span>{ic("more")}</div>
      <div class="opt">{GRIP}<span class="v">직접 올림</span>{ic("more")}</div>
      <div class="addf" style="padding-left:26px">{ic("plus")}선택지 추가</div>
    </div>
    <div class="dsec">
      <h4>보일 때</h4>
      <div class="cond"><span class="field">형식{ic("down")}</span>이(가)<span class="field">영상{ic("down")}</span>일 때</div>
      <div class="addf" style="padding-left:0;height:24px">{ic("plus")}조건 추가</div>
    </div>
    <div class="dsec" style="border:0;flex-direction:row;align-items:center;gap:6px;color:var(--label);font-weight:600">{ic("right")}고급<span style="margin-left:auto;color:var(--muted);font-size:12.5px;font-weight:500">식별자 · 언어 · AI 안내</span></div>
  </aside>
</div>"""

(OUT / "settings-fields-brand.html").write_text(page("Monti 설정 · 컬렉션 필드 — 브랜드 시안", settings, 960))
print("ok settings")
