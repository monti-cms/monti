"""브랜드 톤 시안 3차: 여러 화면에 똑같이 나오는 상태들.

1. 글이 하나도 없을 때의 목록
2. 휴지통에서 완전히 지우기 전 확인 창
3. 어두운 화면의 목록 + 휴지통으로 옮긴 뒤의 알림

build-mockups.py의 색 · 마스코트 · 아이콘 · 공통 CSS를 그대로 가져다 쓴다.
실행: python3 build-mockups-3.py <출력 폴더>
"""
import importlib.util
import pathlib
import sys
import tempfile

OUT = pathlib.Path(sys.argv[1])
HERE = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location("bm", HERE / "build-mockups.py")
bm = importlib.util.module_from_spec(spec)
_argv = sys.argv
sys.argv = ["build-mockups.py", tempfile.mkdtemp()]  # 앞선 시안은 임시 폴더에 쓰고 버린다
spec.loader.exec_module(bm)
sys.argv = _argv

ic, logo, eyes, I = bm.ic, bm.logo, bm.eyes, bm.I
I.update({
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    "grid": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    "arrowdown": '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    "undo": '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
})

LIST_CSS = """
.cap{font:600 15px/1.4 "Pretendard Variable",Pretendard,system-ui,sans-serif;color:var(--muted-foreground,#695d5c);margin:34px 4px 12px}
.cap:first-child{margin-top:0}
.cap b{color:var(--foreground,#2d1b19);margin-right:8px}
.frame{flex:none}
.main{position:relative;flex:1;padding:34px 12px 12px 0;display:flex;min-width:0}
.main>.card{flex:1;padding:28px 32px 20px}
.peek{right:60px;top:2px}
.head{display:flex;align-items:center;gap:12px}
.title{font-size:26px;font-weight:700;letter-spacing:-.03em}
.count{color:var(--muted);font-size:15px;font-weight:500;margin-top:4px}
.head .tools{margin-left:auto;display:flex;align-items:center;gap:8px}
.search{width:260px;color:var(--muted)}
.sel{height:40px;border-radius:12px;background:var(--field);display:flex;align-items:center;gap:6px;padding:0 12px 0 14px;font-weight:600}
.sel .chev{color:var(--muted)}
.seg{height:40px;border-radius:12px;background:var(--field);display:flex;padding:3px;gap:2px}
.seg span{width:36px;border-radius:9px;display:grid;place-items:center;color:var(--muted)}
.seg span.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(80,30,30,.08)}
.btn.cta .i{stroke-width:2.4}
table{width:100%;border-collapse:separate;border-spacing:0;margin-top:22px}
th{text-align:left;font-size:12.5px;font-weight:600;color:var(--muted);height:38px;padding:0 12px;border-bottom:1px solid var(--border);white-space:nowrap}
th .s{display:inline-flex;align-items:center;gap:4px}
th .i{width:13px;height:13px;stroke-width:2}
td{height:46px;padding:0 12px;border-bottom:1px solid var(--divider);white-space:nowrap}
tr.hov td{background:var(--hover)}
tr.picked td{background:var(--soft);border-bottom-color:var(--softline)}
td:first-child,th:first-child{width:28px;padding-left:10px;padding-right:4px}
tr td:first-child{border-radius:12px 0 0 12px}
tr td:last-child{border-radius:0 12px 12px 0}
.cb{width:18px;height:18px;border-radius:6px;box-shadow:inset 0 0 0 1.5px var(--ring);background:var(--card);display:grid;place-items:center}
.cb.on{background:var(--deep);box-shadow:none}
.cb .i{width:12px;height:12px;stroke:#fff;stroke-width:3}
td.t{font-weight:600}
.fold{display:inline-flex;align-items:center;gap:10px;font-weight:600}
.fold i{width:26px;height:22px;border-radius:7px;background:var(--field);display:grid;place-items:center;color:var(--label)}
.fold i .i{width:14px;height:14px}
.fold small{color:var(--muted);font-weight:500;font-size:12.5px}
.st{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;height:24px;padding:0 10px 0 8px;border-radius:8px}
.st::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.st.pub{color:var(--ok);background:var(--oksoft)}
.st.chg{color:var(--warn);background:var(--warnsoft)}
.st.drf{color:var(--label);background:var(--field)}
.st.drf::before{background:transparent;box-shadow:inset 0 0 0 1.5px currentColor}
td.l{color:var(--label)}
td.d{color:var(--muted);font-variant-numeric:tabular-nums;text-align:right}
td.m{color:var(--muted);text-align:right;letter-spacing:1px;width:24px}
.foot2{display:flex;align-items:center;gap:14px;margin-top:auto;padding-top:14px;color:var(--label);font-size:13px;font-variant-numeric:tabular-nums}
.foot2 .sz{display:inline-flex;align-items:center;gap:4px;font-weight:600;color:var(--ink);background:var(--field);height:30px;padding:0 10px;border-radius:9px}
.foot2 .sz .i{width:14px;height:14px}
.bulk{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;background:var(--tip);color:var(--tipink);border-radius:16px;padding:6px 6px 6px 16px;box-shadow:0 12px 32px -8px rgba(45,27,25,.45);font-weight:600}
.bulk .x{opacity:.6;margin:0 10px 0 6px}
.bulk span.b{height:34px;padding:0 12px;border-radius:10px;display:inline-flex;align-items:center}
.bulk span.b.p{background:var(--deep);color:#fff}
.bulk span.b.d{color:#ffb4b2}
.bulk .sep{width:1px;height:18px;background:#5a4644;margin:0 4px}
/* 1. 비어 있을 때 */
.empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding-bottom:40px}
.empty .mascot{position:relative;margin-bottom:10px}
.empty .mascot::after{content:"";position:absolute;left:12%;right:12%;bottom:-10px;height:14px;border-radius:50%;background:radial-gradient(closest-side,rgba(80,30,30,.12),transparent)}
.empty b{font-size:18px;font-weight:700;letter-spacing:-.02em}
/* 2. 확인 창 */
.scrim{position:absolute;inset:0;z-index:5;background:rgba(45,27,25,.30)}
.dlg{position:absolute;z-index:6;left:50%;top:50%;transform:translate(-50%,-50%);width:400px;background:var(--card);border:1px solid var(--border);border-radius:24px;box-shadow:0 4px 10px rgba(80,30,30,.08),0 32px 64px -16px rgba(45,27,25,.40);padding:24px 24px 20px}
.dlg b{display:block;font-size:18px;font-weight:700;letter-spacing:-.02em;margin-bottom:8px}
.dlg p{margin:0 0 24px;color:var(--label);font-size:14px;line-height:1.55}
.dlg .ft{display:flex;justify-content:flex-end;gap:8px}
.btn.danger{background:var(--errsoft);color:var(--err);font-weight:700}
/* 3. 알림 */
.toast{position:absolute;z-index:4;left:50%;bottom:22px;transform:translateX(-50%);height:48px;border-radius:16px;background:var(--tip);color:var(--tipink);display:flex;align-items:center;gap:16px;padding:0 6px 0 18px;font-weight:500;box-shadow:0 12px 32px -8px rgba(0,0,0,.55)}
.toast .ck{width:20px;height:20px;border-radius:50%;background:var(--ok);display:grid;place-items:center;margin-right:-6px}
.toast .ck .i{width:12px;height:12px;stroke:#fff;stroke-width:3}
.toast span.u{height:36px;border-radius:11px;padding:0 12px;display:flex;align-items:center;gap:6px;font-weight:700;background:color-mix(in srgb,var(--tipink) 12%,transparent)}
.toast span.u .i{width:15px;height:15px}
/* 밝게 · 어둡게 */
.frame{--ring:#cdc4c3;--ok:#15803d;--oksoft:#ecfdf3;--warn:#c2410c;--warnsoft:#fff4ea;--err:#b42318;--errsoft:#fdecea;--tip:#2d1b19;--tipink:#fff}
.frame.dark{--page:#191515;--card:#221e1d;--border:#3a3433;--divider:#2e2928;--ink:#ebe7e6;--label:#bcb5b5;--muted:#958c8b;--field:#35302f;--field2:#413c3b;--hover:#2a2524;--deep:#e42226;--soft:#3a1819;--softline:#4a2021;--ring:#6e6665;--ok:#4ade80;--oksoft:#153324;--warn:#fb923c;--warnsoft:#3a2314;--err:#f4978c;--errsoft:#3d1d19;--tip:#fbf8f7;--tipink:#191515}
.dark .card{box-shadow:0 2px 6px rgba(0,0,0,.25),0 18px 40px -12px rgba(0,0,0,.5)}
.dark .nav a.on{box-shadow:0 0 0 1px var(--border)}
.dark .theme span.on,.dark .seg span.on{background:var(--field2);box-shadow:none}
.dark .dot{box-shadow:0 0 0 2px var(--page);background:var(--ink)}
.dark .btn.cta{box-shadow:none}
"""


def sidebar(active, counts):
    top = [("doc", "글"), ("tag", "태그"), ("user", "사람"), ("layers", "연재"), ("image", "미디어")]
    bottom = [("trash", "휴지통"), ("wrench", "도구"), ("sliders", "설정")]

    def a(icon, name):
        n = counts.get(name, "")
        return f'<a class="{"on" if name == active else ""}">{ic(icon)}{name}<span class="n">{n}</span></a>'

    theme = "".join(f'<span class="{"on" if on else ""}">{ic(i)}</span>' for i, on in [("monitor", False), ("sun", active != "dark"), ("moon", active == "dark")])
    return f"""<aside class="side">
  <div class="lockup">{eyes(40, 28)}Monti 블로그</div>
  <nav class="nav">{"".join(a(i, n) for i, n in top)}</nav>
  <div class="foot"><div class="nav">{"".join(a(i, n) for i, n in bottom)}</div>
  <div class="theme">{theme}</div></div>
</aside>"""


def sidebar_dark(counts):
    return sidebar("글", counts).replace(
        f'<span class="on">{ic("sun")}</span><span class="">{ic("moon")}</span>',
        f'<span class="">{ic("sun")}</span><span class="on">{ic("moon")}</span>')


def peek():
    return f'<div class="peek">{logo(92, 56)}</div>'


def list_tools():
    return f"""<div class="tools">
  <div class="field search">{ic("search")}제목으로 찾기</div>
  <div class="sel">{ic("folder")}최상위{ic("down", "i chev")}</div>
  <div class="sel">한국어{ic("down", "i chev")}</div>
  <div class="seg"><span class="on">{ic("list")}</span><span>{ic("grid")}</span></div>
  <span class="btn cta">{ic("plus")}새 글</span>
</div>"""


ST = {"p": '<span class="st pub">발행됨</span>', "c": '<span class="st chg">바뀜</span>', "d": '<span class="st drf">초안</span>'}


def cb(on):
    return f'<div class="cb {"on" if on else ""}">{ic("check") if on else ""}</div>'


def post_rows(rows):
    out = []
    for r in rows:
        if r[0] == "f":
            out.append(f'<tr><td></td><td></td><td colspan="3"><span class="fold"><i>{ic("folder")}</i>{r[1]} <small>{r[2]}</small></span></td><td class="m">···</td></tr>')
            continue
        cls = r[4] if len(r) > 4 else ""
        out.append(f'<tr class="{cls}"><td>{cb(cls == "picked")}</td><td>{ST[r[0]]}</td><td class="t">{r[1]}</td><td class="l">{r[2]}</td><td class="d">{r[3]}</td><td class="m">···</td></tr>')
    return "".join(out)


POST_HEAD = f"""<thead><tr><th>{cb(False)}</th><th><span class="s">상태{ic("down")}</span></th><th style="width:46%">제목</th>
<th><span class="s">태그{ic("down")}</span></th><th style="text-align:right"><span class="s" style="color:var(--ink)">수정일{ic("arrowdown")}</span></th><th></th></tr></thead>"""

# ---------- 1. 글이 하나도 없을 때 ----------
empty = f"""{sidebar("글", {})}
<div class="main">{peek()}
<section class="card">
  <div class="head"><span class="title">글</span><span class="count">0편</span>
    <div class="tools"><span class="btn cta">{ic("plus")}새 글</span></div></div>
  <div class="empty">
    <div class="mascot">{logo(240, 145)}</div>
    <b>아직 글이 없어요</b>
  </div>
</section></div>"""

# ---------- 2. 휴지통 · 완전히 지우기 확인 ----------
trash_rows = [
    ("글", "지난 공지 모음", "안내", "12. 12", True),
    ("글", "임시 메모", "최상위", "12. 11", True),
    ("미디어", "cover-old.png", "미디어", "12. 10", False),
    ("글", "테스트 글", "소식", "12. 09", False),
    ("미디어", "draft-banner.jpg", "미디어", "12. 08", False),
]
trash_body = "".join(
    f'<tr class="{"picked" if on else ""}"><td>{cb(on)}</td><td class="t">{t}</td><td class="l">{k}</td><td class="l">{f}</td><td class="d">{d}</td><td class="m">···</td></tr>'
    for k, t, f, d, on in trash_rows)
trash = f"""{sidebar("휴지통", {"글": "16", "태그": "8", "사람": "2", "연재": "2", "휴지통": "5"})}
<div class="main">{peek()}
<section class="card">
  <div class="head"><span class="title">휴지통</span><span class="count">5개</span>
    <div class="tools"><div class="field search">{ic("search")}이름으로 찾기</div></div></div>
  <table><thead><tr><th>{cb(False)}</th><th style="width:44%">이름</th><th>종류</th><th>있던 곳</th>
  <th style="text-align:right"><span class="s" style="color:var(--ink)">버린 날{ic("arrowdown")}</span></th><th></th></tr></thead>
  <tbody>{trash_body}</tbody></table>
  <div class="foot2"><span>1–5 / 5개</span></div>
  <div class="bulk">2개 선택 <span class="x">✕</span><span class="b">되살리기</span><span class="sep"></span><span class="b d">완전히 지우기</span></div>
</section></div>
<div class="scrim"></div>
<div class="dlg"><b>2개를 완전히 지울까요?</b><p>되살릴 수 없어요.</p>
  <div class="ft"><span class="btn ghost">취소</span><span class="btn danger">완전히 지우기</span></div></div>"""

# ---------- 3. 어두운 목록 + 휴지통으로 옮긴 뒤 알림 ----------
dark_rows = [
    ("f", "안내", "3편"), ("f", "소식", "5편"),
    ("c", "API 키 넣기", "리뷰, 번역", "12. 07"),
    ("d", "본문 블록 둘러보기", "디자인, 메모", "12. 06"),
    ("c", "표 넣기", "사진, 소식", "12. 06"),
    ("p", "각주 달기", "메모, 리뷰", "12. 05", "hov"),
    ("d", "그림과 캡션", "안내, 기술", "12. 05"),
    ("p", "인용과 구분선", "소식, 디자인", "12. 04"),
    ("c", "초안과 발행본", "리뷰, 번역", "12. 04"),
    ("p", "바뀐 글 다시 발행하기", "기술, 사진", "12. 04"),
    ("d", "언어별 주소", "디자인, 메모", "12. 03"),
    ("p", "여러 글 옮기기", "번역, 안내", "12. 03"),
]
dark = f"""{sidebar_dark({"글": "14", "태그": "8", "사람": "2", "연재": "2", "휴지통": "2"})}
<div class="main">{peek()}
<section class="card">
  <div class="head"><span class="title">글</span><span class="count">14편</span>{list_tools()}</div>
  <table>{POST_HEAD}<tbody>{post_rows(dark_rows)}</tbody></table>
  <div class="foot2"><span>1–14 / 14편</span><span class="sz">25개씩{ic("down")}</span></div>
  <div class="toast"><span class="ck">{ic("check")}</span>2편을 휴지통으로 옮겼어요<span class="u">{ic("undo")}되돌리기</span></div>
</section></div>"""

FRAMES = [
    ("글이 하나도 없을 때", "", empty),
    ("휴지통 · 완전히 지우기 전 확인", "", trash),
    ("어두운 화면 · 2편을 휴지통으로 옮긴 직후", "dark", dark),
]
body = "".join(
    f'<h3 class="cap"><b>{n + 1}</b>{cap}</h3><div class="wrap"><div class="frame {cls}">{inner}</div></div>'
    for n, (cap, cls, inner) in enumerate(FRAMES))
FIT = """<script>const fit=()=>document.querySelectorAll('.wrap').forEach(w=>{const f=w.firstElementChild,s=w.clientWidth/1440;f.style.transform=`scale(${s})`;w.style.height=900*s+'px'});fit();addEventListener('resize',fit);</script>"""
html = f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"/><title>Monti 공통 상태 — 브랜드 시안</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css"/>
<style>body{{margin:0}}{bm.CSS}{LIST_CSS}</style></head><body>{bm.SYMBOLS}{body}{FIT}</body></html>"""
(OUT / "states-brand.html").write_text(html)
print("ok")
