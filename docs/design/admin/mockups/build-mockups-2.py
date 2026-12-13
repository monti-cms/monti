"""브랜드 톤 시안 2차: 부품 모음(밝게·어둡게), 속성 패널 상태 모음, 미디어, 번역.

build-mockups.py의 색 · 마스코트 · 아이콘 · 공통 CSS를 그대로 가져다 쓴다.
실행: python3 build-mockups-2.py <출력 폴더>
"""
import importlib.util
import pathlib
import sys

OUT = pathlib.Path(sys.argv[1])
HERE = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location("bm", HERE / "build-mockups.py")
bm = importlib.util.module_from_spec(spec)
_argv = sys.argv
sys.argv = ["build-mockups.py", str(OUT)]
spec.loader.exec_module(bm)
sys.argv = _argv

ic, eyes, logo, peek, page, GRIP, I = bm.ic, bm.eyes, bm.logo, bm.peek, bm.page, bm.GRIP, bm.I

I.update({
    "upload": '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    "refresh": '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
    "alert": '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
    "file": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    "grid": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
})


def sidebar(active):
    items = [("doc", "글", "26"), ("tag", "태그", "8"), ("user", "사람", "2"), ("layers", "연재", "2"), ("image", "미디어", "")]
    top = "".join(f'<a class="{"on" if n == active else ""}">{ic(i)}{n}<span class="n">{c}</span></a>' for i, n, c in items)
    return f"""<aside class="side">
  <div class="lockup">{eyes(40, 28)}Monti 쇼케이스</div>
  <nav class="nav">{top}</nav>
  <div class="foot"><div class="nav"><a>{ic("trash")}휴지통<span class="n">2</span></a><a>{ic("wrench")}도구</a><a>{ic("sliders")}설정</a></div>
  <div class="theme"><span>{ic("monitor")}</span><span class="on">{ic("sun")}</span><span>{ic("moon")}</span></div></div>
</aside>"""


# ====================================================================
# 1. 부품 모음 (밝게 · 어둡게)
# ====================================================================
KIT_CSS = """
.kit{flex:1;padding:28px 30px;display:flex;flex-direction:column;gap:22px;background:var(--k-card);color:var(--k-ink)}
.lt{--k-page:#f6f2f1;--k-card:#fff;--k-float:#fff;--k-border:#ece3e2;--k-divider:#f3eeed;--k-ink:#2d1b19;--k-label:#695d5c;--k-muted:#8b8281;--k-field:#f4f0ee;--k-field2:#ede8e7;--k-hover:#faf7f6;--k-deep:#e42226;--k-acc:#e42226;--k-soft:#fff1f1;--k-softline:#fbe1e0;--k-err:#b42318;--k-errsoft:#fdecea;--k-ai:#c8231f;--k-ring:#cdc4c3;--k-ok:#15803d;--k-oksoft:#ecfdf3;--k-warn:#c2410c;--k-warnsoft:#fff4ea;--k-shadow:0 4px 10px rgba(80,30,30,.06),0 24px 48px -12px rgba(80,30,30,.22);--k-tip:#2d1b19;--k-tipink:#fff}
.dk{--k-page:#191515;--k-card:#221e1d;--k-float:#2d2727;--k-border:#3a3433;--k-divider:#332e2d;--k-ink:#ebe7e6;--k-label:#bcb5b5;--k-muted:#958c8b;--k-field:#35302f;--k-field2:#413c3b;--k-hover:#282322;--k-deep:#e42226;--k-acc:#ff8a7f;--k-soft:#3a1819;--k-softline:#552324;--k-err:#f4978c;--k-errsoft:#3d1d19;--k-ai:#fc7266;--k-ring:#6e6665;--k-ok:#4ade80;--k-oksoft:#153324;--k-warn:#fb923c;--k-warnsoft:#3a2314;--k-shadow:0 4px 12px rgba(0,0,0,.32),0 20px 44px rgba(0,0,0,.46);--k-tip:#fbf8f7;--k-tipink:#191515}
.kh{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:700;letter-spacing:-.02em}
.kh small{font-size:13px;color:var(--k-muted);font-weight:500}
.ks{display:flex;flex-direction:column;gap:10px}
.ks>h5{margin:0;font-size:12px;font-weight:700;color:var(--k-muted);letter-spacing:0}
.kr{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.kb{height:40px;border-radius:12px;display:inline-flex;align-items:center;gap:6px;padding:0 15px;font-weight:600;background:var(--k-field);color:var(--k-ink)}
.kb .i{width:16px;height:16px}
.kb.p{background:var(--k-deep);color:#fff;font-weight:700}
.kb.q{background:transparent;color:var(--k-label)}
.kb.d{background:var(--k-errsoft);color:var(--k-err)}
.kb.sm{height:32px;border-radius:10px;padding:0 11px;font-size:13px}
.kb.ic{width:40px;padding:0;justify-content:center;color:var(--k-label)}
.kb.dis{opacity:.4}
.kf{height:40px;border-radius:12px;background:var(--k-field);display:flex;align-items:center;gap:8px;padding:0 14px;color:var(--k-ink);width:100%;box-sizing:border-box}
.kf.ph{color:var(--k-muted)}
.kf.fo{background:var(--k-card);box-shadow:0 0 0 1.5px var(--k-deep),0 0 0 4px color-mix(in srgb,var(--k-deep) 16%,transparent)}
.kf.er{box-shadow:inset 0 0 0 1.5px var(--k-err)}
.kf.ai{color:var(--k-ai)}
.kf .i{width:16px;height:16px;color:var(--k-muted)}
.kl{font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;margin-bottom:7px}
.kl .acts{margin-left:auto;display:flex;gap:12px}.kl .acts span{color:var(--k-label)}.kl .acts span.a{color:var(--k-acc)}
.kerr{font-size:12px;color:var(--k-err);margin-top:6px;display:flex;align-items:center;gap:5px}
.kerr .i{width:13px;height:13px}
.kg{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px}
.cb2{width:18px;height:18px;border-radius:6px;box-shadow:inset 0 0 0 1.5px var(--k-ring);display:grid;place-items:center;background:var(--k-card)}
.cb2.on{background:var(--k-deep);box-shadow:none}
.cb2 .i{width:12px;height:12px;stroke:#fff;stroke-width:3}
.rd{width:18px;height:18px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--k-ring);display:grid;place-items:center;background:var(--k-card)}
.rd.on{box-shadow:inset 0 0 0 1.5px var(--k-deep)}.rd.on::after{content:"";width:8px;height:8px;border-radius:50%;background:var(--k-deep)}
.sw{width:36px;height:20px;border-radius:10px;background:var(--k-field2);position:relative}
.sw::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.sw.on{background:var(--k-deep)}.sw.on::after{left:18px}
.chk{display:inline-flex;align-items:center;gap:8px;font-size:13.5px}
.sg{height:36px;border-radius:11px;background:var(--k-field);display:inline-flex;padding:3px;gap:2px}
.sg span{padding:0 12px;border-radius:8px;display:flex;align-items:center;color:var(--k-label);font-size:13px;font-weight:500}
.sg span.on{background:var(--k-card);color:var(--k-ink);font-weight:700;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.st2{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;height:24px;padding:0 10px 0 8px;border-radius:8px}
.st2::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.st2.pub{color:var(--k-ok);background:var(--k-oksoft)}.st2.chg{color:var(--k-warn);background:var(--k-warnsoft)}.st2.drf{color:var(--k-label);background:var(--k-field)}
.st2.drf::before{background:transparent;box-shadow:inset 0 0 0 1.5px currentColor}
.chip2{height:28px;border-radius:8px;background:var(--k-card);box-shadow:inset 0 0 0 1px var(--k-border);display:inline-flex;align-items:center;gap:4px;padding:0 6px 0 10px;font-size:13px;font-weight:500}
.chip2 .i{width:12px;height:12px;color:var(--k-muted)}
.req2{font-size:11.5px;font-weight:700;color:var(--k-acc);background:var(--k-soft);height:20px;padding:0 6px;border-radius:6px;display:inline-flex;align-items:center}
.menu{width:220px;background:var(--k-float);border:1px solid var(--k-border);border-radius:16px;box-shadow:var(--k-shadow);padding:6px}
.menu div{height:34px;border-radius:9px;display:flex;align-items:center;gap:9px;padding:0 10px;font-size:13.5px}
.menu div .i{width:15px;height:15px;color:var(--k-label)}
.menu div.hl{background:var(--k-field)}
.menu div.dg{color:var(--k-err)}.menu div.dg .i{color:var(--k-err)}
.menu hr{border:0;border-top:1px solid var(--k-divider);margin:5px 4px}
.menu kbd{margin-left:auto;font:inherit;font-size:12px;color:var(--k-muted)}
.dlg{width:300px;background:var(--k-float);border:1px solid var(--k-border);border-radius:22px;box-shadow:var(--k-shadow);padding:20px}
.dlg b{display:block;font-size:16px;margin-bottom:6px}
.dlg p{margin:0 0 18px;color:var(--k-label);font-size:13.5px;line-height:1.55}
.dlg .ft{display:flex;justify-content:flex-end;gap:8px}
.toast2{height:44px;border-radius:14px;background:var(--k-tip);color:var(--k-tipink);display:inline-flex;align-items:center;gap:14px;padding:0 6px 0 16px;font-size:13.5px;font-weight:500;box-shadow:var(--k-shadow)}
.toast2 span{height:32px;border-radius:9px;padding:0 10px;display:flex;align-items:center;font-weight:700;background:color-mix(in srgb,var(--k-tipink) 14%,transparent)}
.ban{border-radius:14px;background:var(--k-errsoft);color:var(--k-err);display:flex;align-items:center;gap:10px;padding:0 8px 0 14px;height:48px;font-size:13.5px;font-weight:600}
.ban .i{width:16px;height:16px}
.ban .kb{margin-left:auto;background:var(--k-card);color:var(--k-ink)}
.tip2{display:inline-flex;align-items:center;height:28px;padding:0 10px;border-radius:8px;background:var(--k-tip);color:var(--k-tipink);font-size:12.5px;font-weight:600}
.aimk{width:19px;height:13px}
"""


def kit(theme, title):
    return f"""<section class="kit {theme}">
  <div class="kh">{title}</div>
  <div class="ks"><h5>버튼</h5>
    <div class="kr"><span class="kb p">발행하기</span><span class="kb">취소</span><span class="kb q">더 보기</span><span class="kb d">{ic("trash")}휴지통으로</span><span class="kb ic">{ic("search")}</span><span class="kb p dis">발행하기</span></div>
    <div class="kr"><span class="kb p sm">받기</span><span class="kb sm">버리기</span><span class="kb q sm">{ic("plus")}필드 추가</span><span class="kb d sm">지우기</span></div>
  </div>
  <div class="ks"><h5>입력칸</h5>
    <div class="kg">
      <div><div class="kl">제목</div><div class="kf ph">제목 쓰기</div></div>
      <div><div class="kl">요약</div><div class="kf fo">두 문장으로 줄였어요|</div></div>
      <div><div class="kl">대표 주소 <span class="req2">필수</span></div><div class="kf er">monti.site/old-text</div><div class="kerr">{ic("alert")}https://로 시작해야 해요</div></div>
      <div><div class="kl">SEO 제목 <svg class="aimk" viewBox="0 0 720 497"><use href="#eyes"/></svg><span class="acts"><span>되돌리기</span><span class="a">적용하기</span></span></div><div class="kf ai">Monti에서 API 키 넣는 법</div></div>
      <div><div class="kl">폴더</div><div class="kf">{ic("folder")}안내<span style="margin-left:auto">{ic("down")}</span></div></div>
      <div><div class="kl">태그</div><div class="kf" style="padding:0 6px;gap:6px"><span class="chip2">글자{ic("x")}</span><span class="chip2">서식{ic("x")}</span><span style="color:var(--k-muted);padding-left:4px">태그 더하기</span></div></div>
    </div>
  </div>
  <div class="ks"><h5>고르기 · 상태</h5>
    <div class="kr" style="gap:18px">
      <span class="chk"><span class="cb2 on">{ic("check")}</span>고름</span><span class="chk"><span class="cb2"></span>안 고름</span>
      <span class="chk"><span class="rd on"></span>글</span><span class="chk"><span class="rd"></span>영상</span>
      <span class="chk"><span class="sw on"></span></span><span class="chk"><span class="sw"></span></span>
      <span class="sg"><span class="on">목록</span><span>바둑판</span></span>
    </div>
    <div class="kr"><span class="st2 pub">발행됨</span><span class="st2 chg">바뀜</span><span class="st2 drf">초안</span><span class="tip2">제목으로 다시 만들기</span></div>
  </div>
  <div class="kr" style="align-items:flex-start;gap:16px">
    <div class="ks"><h5>메뉴</h5><div class="menu">
      <div>{ic("eye")}미리보기</div><div class="hl">{ic("folder")}옮기기</div><div>{ic("doc")}복제<kbd>⌘D</kbd></div><hr/><div class="dg">{ic("trash")}휴지통으로</div>
    </div></div>
    <div class="ks"><h5>확인 창</h5><div class="dlg"><b>2개를 완전히 지울까요?</b><p>되살릴 수 없어요.</p><div class="ft"><span class="kb q sm">취소</span><span class="kb d sm">완전히 지우기</span></div></div></div>
  </div>
  <div class="ks"><h5>알림 · 오류</h5>
    <div class="kr"><span class="toast2">3편을 휴지통으로 옮겼어요<span>되돌리기</span></span></div>
    <div class="ban">{ic("alert")}목록을 불러오지 못했어요<span class="kb sm">다시 시도</span></div>
  </div>
</section>"""


kit_page = f'<style>{KIT_CSS}</style><div style="display:flex;width:100%">{kit("lt", "밝게")}{kit("dk", "어둡게")}</div>'
(OUT / "components-brand.html").write_text(page("Monti 부품 모음 — 브랜드 시안", kit_page, 1040))

# ====================================================================
# 2. 속성 패널 상태 모음
# ====================================================================
PANEL_CSS = """
.pcol{flex:1;display:flex;flex-direction:column;gap:12px;min-width:0}
.pcap{font-size:14px;font-weight:700;display:flex;align-items:baseline;gap:8px;padding-left:4px}
.pcap small{color:var(--muted);font-weight:500;font-size:12.5px}
.pp{flex:1;background:#fff;border:1px solid var(--border);border-radius:24px;box-shadow:0 2px 6px rgba(80,30,30,.04),0 18px 40px -12px rgba(80,30,30,.10);overflow:hidden;position:relative}
.pp .ph{height:60px;display:flex;align-items:center;padding:0 12px 0 20px;font-weight:700;font-size:16px;border-bottom:1px solid var(--divider)}
.pp .ph .btn{margin-left:auto}
.sec{border-bottom:1px solid var(--divider)}
.sh{height:48px;display:flex;align-items:center;gap:6px;padding:0 16px 0 20px;font-weight:700;font-size:14px}
.sh .sum{margin-left:auto;color:var(--muted);font-weight:500;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px}
.sh .i{width:15px;height:15px;color:var(--muted);flex:none}
.sh .sum+.i{margin-left:6px}
.sh .dotw{width:7px;height:7px;border-radius:50%;background:#f97316}
.sb{padding:0 16px 16px 20px;display:flex;flex-direction:column;gap:8px}
.pr{display:flex;align-items:flex-start;gap:10px}
.pr>.k{width:64px;flex:none;font-size:13px;color:var(--label);padding-top:10px;font-weight:500}
.pr>.v{flex:1;min-width:0}
.vf{min-height:36px;border-radius:10px;background:var(--field);display:flex;align-items:center;gap:6px;padding:0 12px;font-size:13.5px;box-sizing:border-box}
.vf.mt{color:var(--muted)}
.vf.warn{color:#c2410c;background:#fff4ea}
.vf.fo{background:#fff;box-shadow:0 0 0 1.5px var(--deep),0 0 0 4px rgba(228,34,38,.12);align-items:flex-start;padding:9px 12px;line-height:1.5}
.vf.er{box-shadow:inset 0 0 0 1.5px #b42318}
.vf .i{width:15px;height:15px;color:var(--muted);flex:none}
.vf .end{margin-left:auto}
.sub2{font-size:12px;color:var(--muted);margin-top:4px;padding-left:2px}
.cnt{font-size:12px;color:var(--muted);text-align:right;margin-top:4px}
.drop{height:112px;border-radius:12px;border:1.5px dashed #ddd2d0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--muted);font-size:12.5px}
.drop .i{width:18px;height:18px}
.cover{height:120px;border-radius:12px;background:linear-gradient(160deg,#d8cbb5,#a28f74);position:relative}
.cover .mo{position:absolute;right:8px;top:8px;width:28px;height:28px;border-radius:9px;background:#fff;display:grid;place-items:center}
.cover .mo .i{width:15px;height:15px;color:var(--label)}
.att{display:flex;align-items:center;gap:8px;font-size:13.5px;min-height:36px}
.att .i{width:15px;height:15px;color:var(--label)}
.att small{margin-left:auto;color:var(--muted);font-size:12px}
.pop{position:absolute;z-index:4;background:#fff;border:1px solid var(--border);border-radius:16px;box-shadow:0 4px 10px rgba(80,30,30,.06),0 24px 48px -12px rgba(80,30,30,.22);padding:6px}
.pop div{height:36px;border-radius:9px;display:flex;align-items:center;padding:0 10px;font-size:13.5px;gap:8px}
.pop div small{margin-left:auto;color:var(--muted);font-size:12px}
.pop div.hl{background:var(--field)}
.pop div b{font-weight:700}
.pop hr{border:0;border-top:1px solid var(--divider);margin:4px}
.pop .i{width:15px;height:15px;color:var(--label)}
.avatar{width:22px;height:22px;border-radius:50%;background:var(--soft);color:var(--deep);font-size:11px;font-weight:700;display:grid;place-items:center}
.serp{border:1px solid var(--border);border-radius:12px;padding:10px 12px;font-size:12.5px;line-height:1.5}
.serp b{display:block;font-size:14px;color:var(--ink)}
.serp span{color:#15803d}
.serp p{margin:0;color:var(--label)}
.tipb{position:absolute;right:16px;top:-30px;height:26px;border-radius:8px;background:var(--ink);color:#fff;font-size:12px;font-weight:600;display:flex;align-items:center;padding:0 9px;white-space:nowrap}
"""


def sec(title, body="", summary="", open_=True, dot=False):
    d = '<span class="dotw"></span>' if dot else ""
    if not open_:
        return f'<div class="sec"><div class="sh">{title}{d}<span class="sum">{summary}</span>{ic("right")}</div></div>'
    return f'<div class="sec"><div class="sh">{title}{d}<span style="margin-left:auto">{ic("down")}</span></div><div class="sb">{body}</div></div>'


def prow(k, v):
    return f'<div class="pr"><span class="k">{k}</span><div class="v">{v}</div></div>'


def panel(cap, sub, inner):
    return f'<div class="pcol"><div class="pcap">{cap}<small>{sub}</small></div><div class="pp"><div class="ph">글 설정<span class="btn icon ghost">{ic("x")}</span></div>{inner}</div></div>'


p1 = panel("① 새 글", "빈 값 · 필수 빠짐",
    sec("기본", prow("주소", '<div class="vf mt">제목을 쓰면 채워져요</div>') + prow("요약", '<div class="vf mt">요약 쓰기</div>') + prow("부제", '<div class="vf mt">부제 쓰기</div>'))
    + sec("분류", prow("주제", f'<div class="vf warn">발행 전에 골라 주세요<span class="end">{ic("down")}</span></div>') + prow("계절", '<div class="vf mt">고르기</div>') + prow("태그", '<div class="vf mt">태그 더하기</div>'), dot=True)
    + sec("미디어", prow("표지", f'<div class="drop">{ic("image")}그림 고르기 · 끌어다 놓기</div>') + prow("첨부", f'<div class="att" style="color:var(--muted)">{ic("clip")}파일 더하기</div>'))
    + sec("관계", summary="비어 있음", open_=False) + sec("형식", summary="글 · 고정 안 함", open_=False) + sec("검색·공유", summary="제목·요약을 그대로 써요", open_=False))

p2 = panel("② 채운 값", "마우스 올림 · 입력 중",
    sec("기본", prow("주소", f'<div style="position:relative"><span class="tipb">제목으로 다시 만들기</span><div class="vf">examples-text<span class="end">{ic("refresh")}</span></div></div><div class="sub2">…/articles/examples-text</div>')
        + prow("요약", '<div class="vf fo">제목, 서식, 링크, 목록, 인용을 한 글에서 모두 써 봐요.|</div><div class="cnt">38 / 160</div>') + prow("부제", '<div class="vf">글자 역할 한눈에 보기</div>'))
    + sec("분류", summary="안내 · 봄 · 태그 3", open_=False)
    + sec("미디어", prow("표지", f'<div class="cover"><span class="mo">{ic("more")}</span></div><div class="sub2">사막-밤.jpg · 1600×900</div>') + prow("첨부", f'<div class="att">{ic("clip")}안내서.pdf<small>2.1MB</small></div>'))
    + sec("관계", summary="김하늘 · 관련 글 2", open_=False) + sec("형식", summary="글 · 고정 안 함", open_=False))

p3_inner = (sec("기본", summary="examples-text", open_=False)
    + sec("분류", prow("주제", '<div class="vf">안내</div>') + prow("계절", '<div class="vf">봄</div>') + prow("연재", '<div class="vf mt">고르기</div>')
        + prow("태그", '<div class="vf fo" style="padding:5px 6px;gap:6px;align-items:center"><span class="chip">글자' + ic("x") + '</span><span class="chip">서식' + ic("x") + '</span>사|</div>'))
    + sec("미디어", summary="표지 없음", open_=False) + sec("관계", summary="김하늘 · 관련 글 2", open_=False))
p3_pop = f'<div class="pop" style="left:94px;right:16px;top:332px"><div class="hl"><span><b>사</b>막</span><small>3편</small></div><div><span><b>사</b>진</span><small>5편</small></div><div><span>여행<b>사</b>진</span><small>1편</small></div><hr/><div>{ic("plus")}‘사’ 새 태그 만들기<small>↵</small></div></div>'
p3 = panel("③ 태그 고르기", "찾기 · 새로 만들기", p3_inner + p3_pop)

p4 = panel("④ 관계 · 형식 · 검색", "펼침 · 입력 오류",
    sec("기본", summary="examples-text", open_=False) + sec("분류", summary="안내 · 태그 2", open_=False)
    + sec("관계", prow("글쓴이", '<div class="vf"><span class="avatar">김</span>김하늘</div>') + prow("관련 글", '<div class="vf">사막의 밤하늘</div><div class="sub2">제목 없음 · 초안</div>'))
    + sec("형식", prow("형식", f'<div class="vf">글<span class="end">{ic("down")}</span></div>') + '<div class="pr"><span class="k">맨 위 고정</span><div class="v" style="display:flex;justify-content:flex-end;padding-top:9px"><span class="switch"></span></div></div>')
    + sec("검색·공유", '<div class="serp"><b>보기 모음 · 글자와 목록</b><span>monti.site › articles › examples-text</span><p>제목, 서식, 링크, 목록, 인용.</p></div>'
        + prow("검색 제목", '<div class="vf mt">글 제목을 써요<span class="end" style="font-size:12px">0/60</span></div>')
        + prow("대표 주소", f'<div class="vf er">monti.site/old-text</div><div class="kerr" style="color:#b42318;font-size:12px;margin-top:5px;display:flex;gap:5px;align-items:center">{ic("alert")}https://로 시작해야 해요</div>'), dot=True))

panels = f'<style>{PANEL_CSS}</style><div style="flex:1;display:flex;gap:16px;padding:26px 26px 22px">{p1}{p2}{p3}{p4}</div>'
(OUT / "panel-states-brand.html").write_text(page("Monti 글 설정 패널 상태 — 브랜드 시안", panels, 1000))

# ====================================================================
# 3. 미디어
# ====================================================================
MEDIA_CSS = """
.mfold{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:20px}
.fold{height:52px;border-radius:14px;background:var(--field);display:flex;align-items:center;gap:10px;padding:0 16px;font-weight:600}
.fold .i{width:17px;height:17px;color:var(--label)}
.fold small{margin-left:auto;color:var(--muted);font-weight:500}
.mgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 16px;margin-top:22px}
.tile2{display:flex;flex-direction:column;gap:8px;min-width:0}
.img{height:132px;border-radius:14px;position:relative}
.tile2.on .img{box-shadow:0 0 0 2px #fff,0 0 0 4.5px var(--deep)}
.tile2.on .img::after{content:"";position:absolute}
.ck{position:absolute;left:8px;top:8px;width:22px;height:22px;border-radius:7px;background:var(--deep);display:grid;place-items:center}
.ck .i{width:13px;height:13px;stroke:#fff;stroke-width:3}
.tn{font-weight:600;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tm{font-size:12.5px;color:var(--muted);margin-top:-5px}
.tm b{font-weight:500;color:#c2410c}
.dropt .img{border:1.5px dashed #ddd2d0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--muted);font-size:12.5px;box-sizing:border-box}
.dropt .img .i{width:18px;height:18px}
.mfilter{display:flex;align-items:center;gap:8px;margin-top:20px}
.mprev{height:200px;border-radius:16px;margin:16px 20px 4px;background:radial-gradient(circle at 50% 50%,#f3c04d 0 27%,#22304d 28%)}
.kv{display:flex;align-items:center;font-size:13.5px;min-height:34px}
.kv .k{width:64px;color:var(--label);font-size:13px;font-weight:500}
.kv .v{flex:1}
.kv small{color:var(--muted)}
"""
imgs = [
    ("review-drag-harbor.png", "960×600 · 안 쓰임", "linear-gradient(#cfe0ec 55%,#36607f 55%)", ""),
    ("review-square-renamed.png", "800×800 · 안 쓰임", "radial-gradient(circle at 50% 50%,#f3c04d 0 27%,#22304d 28%)", "on"),
    ("사막-밤.jpg", "1600×900 · 글 3", "linear-gradient(160deg,#d8cbb5,#a28f74)", ""),
    ("review.csv", "CSV · 8바이트 · 안 쓰임", "var(--field)", "file"),
    ("숲길.jpg", "2400×1600 · 글 2", "linear-gradient(160deg,#9fb58f,#3e5a3a)", ""),
    ("노을.png", "1200×800 · 글 1", "linear-gradient(#f6b38a,#e8665a)", ""),
    ("쓰지 않는 그림.png", "480×320 · 안 쓰임", "linear-gradient(#ececec 60%,#9a9696 60%)", ""),
]
tiles = ""
for name, meta, bg, kind in imgs:
    inner = f'<span class="ck">{ic("check")}</span>' if kind == "on" else ""
    if kind == "file":
        inner = f'<span style="position:absolute;inset:0;display:grid;place-items:center;color:var(--muted)">{ic("file")}</span>'
    tiles += f'<div class="tile2 {"on" if kind == "on" else ""}"><div class="img" style="background:{bg}">{inner}</div><div class="tn">{name}</div><div class="tm">{meta}</div></div>'
tiles += f'<div class="tile2 dropt"><div class="img">{ic("upload")}끌어다 놓아도 올라가요</div></div>'

media = f"""<style>{MEDIA_CSS}</style>{sidebar("미디어")}
<div style="flex:1;display:flex;gap:12px;padding:34px 12px 12px 0;position:relative;min-width:0">
  {peek(12 + 340 + 12 + 24)}
  <section class="card" style="flex:1;padding:26px 28px">
    <div style="display:flex;align-items:center;gap:12px">
      <span style="font-size:26px;font-weight:700;letter-spacing:-.03em">미디어</span><span style="color:var(--muted);font-size:15px;font-weight:500;margin-top:4px">파일 7 · 폴더 3</span>
      <div style="margin-left:auto;display:flex;gap:8px;align-items:center">
        <div class="field" style="width:220px;color:var(--muted)">{ic("search")}이름으로 찾기</div>
        <span class="btn cta">{ic("upload")}올리기</span>
      </div>
    </div>
    <div class="mfilter">
      <span class="btn" style="font-weight:500">종류: 모두{ic("down")}</span><span class="btn" style="font-weight:500">쓰임: 모두{ic("down")}</span>
      <span class="btn ghost" style="margin-left:auto;font-weight:500">올린 날 · 최근부터{ic("down")}</span>
      <span class="segs"><span class="on">{ic("grid")}</span><span>{ic("list")}</span></span>
    </div>
    <div class="mfold"><div class="fold">{ic("folder")}표지<small>4</small></div><div class="fold">{ic("folder")}인물<small>1</small></div><div class="fold">{ic("folder")}문서<small>2</small></div></div>
    <div class="mgrid">{tiles}</div>
  </section>
  <aside class="card panel">
    <div class="ph" style="font-size:15px">review-square-renamed.png<span class="btn icon ghost" style="margin-left:auto">{ic("more")}</span><span class="btn icon ghost" style="margin-left:0">{ic("x")}</span></div>
    <div class="mprev"></div>
    <div class="dsec">
      <h4>파일</h4>
      <div><div class="lbl">이름</div><div class="field">review-square-renamed<span style="margin-left:auto;color:var(--muted)">.png</span></div></div>
      <div><div class="lbl">폴더</div><div class="field">{ic("folder")}최상위<span style="margin-left:auto;color:var(--muted)">{ic("down")}</span></div></div>
    </div>
    <div class="dsec" style="gap:2px">
      <h4 style="margin-bottom:8px">정보</h4>
      <div class="kv"><span class="k">종류</span><span class="v">PNG 그림</span></div>
      <div class="kv"><span class="k">크기</span><span class="v">800×800 <small>· 27KB</small></span></div>
      <div class="kv"><span class="k">올린 날</span><span class="v">2026년 11월 14일</span></div>
    </div>
    <div class="dsec" style="border:0">
      <h4>쓰는 곳 <small>0</small></h4>
      <div style="color:var(--muted);font-size:13.5px">아직 쓰는 글이 없어요</div>
    </div>
  </aside>
</div>"""
(OUT / "media-brand.html").write_text(page("Monti 미디어 — 브랜드 시안", media))

# ====================================================================
# 4. 번역
# ====================================================================
TR_CSS = """
.tcols{flex:1;display:flex;min-height:0}
.tsrc{width:50%;background:var(--hover);border-right:1px solid var(--divider);display:flex;flex-direction:column}
.ttgt{width:50%;display:flex;flex-direction:column}
.tbar{height:56px;flex:none;display:flex;align-items:center;gap:8px;padding:0 20px 0 40px;border-bottom:1px solid var(--divider);font-size:13px;color:var(--label)}
.tbar .i{width:15px;height:15px}
.tdoc{padding:30px 40px;line-height:1.75;font-size:15px;color:#3d2c2a}
.tdoc h1{font-size:26px;line-height:1.3;letter-spacing:-.03em;margin:0 0 20px;color:var(--ink)}
.tdoc h2{font-size:17px;margin:26px 0 6px;color:var(--ink)}
.tdoc p{margin:0 0 12px}
.tsrc .tdoc{color:var(--label)}.tsrc .tdoc h1,.tsrc .tdoc h2{color:#5a4b49}
.cblk{border-radius:12px;background:var(--field);overflow:hidden;margin:6px 0 14px;font-size:13px}
.cblk .hd{height:34px;display:flex;align-items:center;gap:8px;padding:0 14px;color:var(--label);border-bottom:1px solid var(--field2);font-size:12.5px}
.cblk .hd code{background:none;padding:0}
.cblk .bd{padding:10px 14px;font-family:"IBM Plex Mono",ui-monospace,monospace}
.cblk .bd .n{color:var(--muted);margin-right:14px}.cblk .kw{color:#c8231f}.cblk .id{color:#2f5fb3}.cblk .s{color:#3f7a45}
.chg{position:relative;padding-left:16px;margin-left:-18px;border-left:3px solid #f97316;border-radius:2px}
.chgnote{display:flex;align-items:center;gap:10px;margin:-4px 0 14px -2px;font-size:12.5px;color:#c2410c;background:#fff4ea;border-radius:10px;padding:6px 6px 6px 12px}
.chgnote q{color:var(--label)}
.chgnote .btn{margin-left:auto}
.srcmark{background:linear-gradient(transparent 60%,#ffe3cc 60%)}
.ltabs{display:flex;gap:2px;height:36px;background:var(--field);border-radius:11px;padding:3px}
.ltabs span{padding:0 12px;border-radius:8px;display:flex;align-items:center;gap:6px;color:var(--label);font-weight:500;font-size:13px}
.ltabs span.on{background:#fff;color:var(--ink);font-weight:700;box-shadow:0 1px 2px rgba(80,30,30,.08)}
.ltabs .od{width:6px;height:6px;border-radius:50%;background:#f97316}
.pill.warn2{color:#c2410c;background:#fff4ea}
"""
code = '<div class="cblk"><div class="hd">TypeScript <code>src/name.ts</code></div><div class="bd"><span class="n">1</span><span class="kw">export const</span> <span class="id">name</span> = <span class="s">"monti"</span>;</div></div>'
trans = f"""<style>{TR_CSS}</style>
<div style="flex:1;display:flex;padding:34px 12px 12px;position:relative">
  {peek(36)}
  <section class="card" style="flex:1;overflow:hidden">
    <div class="topbar">
      <span class="btn icon">{ic("back")}</span>
      <span class="crumb">보기 모음 /</span><span class="t">Examples · the code's head and languages</span><span class="pill warn2">원문 바뀜 1곳</span>
      <div class="tools"><span class="saved">{ic("check")}저장됨</span><span class="btn icon">{ic("eye")}</span><span class="btn icon">{ic("panel")}</span><span class="split"><span>변경 발행</span><span>{ic("down")}</span></span></div>
    </div>
    <div class="tcols">
      <div class="tsrc">
        <div class="tbar">{ic("eye")}원문 · 한국어 · 읽기만 가능<span class="btn sm ghost" style="margin-left:auto">닫기</span></div>
        <div class="tdoc">
          <h1>보기 모음 · 코드의 머리와 언어</h1>
          <h2>파일 이름이 있는 코드</h2>
          <p><span class="srcmark">머리 줄에 언어와 파일 이름을 보여 줍니다.</span></p>
          {code}
          <h2>파일 이름이 없는 코드</h2>
          <p>머리 줄에 언어만.</p>
        </div>
      </div>
      <div class="ttgt">
        <div class="tbar" style="padding-left:40px">
          <span class="ltabs"><span>한국어</span><span class="on">English<i class="od"></i></span><span>日本語</span></span>
          <span class="btn sm ghost">{ic("plus")}언어</span>
          <span class="btn sm" style="margin-left:auto;gap:7px">{eyes(22, 15)}바뀐 곳 번역</span>
        </div>
        <div class="tdoc">
          <h1>Examples · the code's head and languages</h1>
          <h2>Code with a file name</h2>
          <p class="chg">The head line shows the language and file name.</p>
          <div class="chgnote">원문이 바뀌었어요 <q>머리 줄에 언어와 파일 이름을…</q><span class="btn sm" style="height:28px">그대로 두기</span><span class="btn sm cta" style="height:28px">다시 번역</span></div>
          {code}
          <h2>Code without a file name</h2>
          <p>Only the language in the head line.</p>
        </div>
      </div>
    </div>
  </section>
</div>"""
(OUT / "translation-brand.html").write_text(page("Monti 번역 — 브랜드 시안", trans))
print("ok 2")

# ====================================================================
# 5. 번역 · 문단 맞춰 나란히 보기
# ====================================================================
AL_CSS = """
.al{flex:1;overflow:hidden;display:flex;flex-direction:column}
.alh{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--divider);flex:none}
.alh>div{height:56px;display:flex;align-items:center;gap:8px;padding:0 24px 0 40px;font-size:13px;color:var(--label)}
.alh>div:first-child{background:var(--hover);border-right:1px solid var(--divider)}
.alh .i{width:15px;height:15px}
.arow{display:grid;grid-template-columns:1fr 1fr;position:relative}
.arow>div{padding:12px 40px;line-height:1.7;font-size:15px}
.arow>div:first-child{background:var(--hover);border-right:1px solid var(--divider);color:var(--label)}
.arow+.arow>div{border-top:1px dashed #efe7e5}
.arow h1,.arow h2{margin:0;color:var(--ink)}
.arow h1{font-size:24px;line-height:1.35;letter-spacing:-.03em}
.arow h2{font-size:16.5px}
.arow>div:first-child h1,.arow>div:first-child h2{color:#5a4b49}
.arow.hv>div:last-child{background:#fdfbfa}
.arow.ch::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:2px;background:#f97316}
.arow.ch>div:first-child{background:#fff8f1}
.arow .cblk{margin:2px 0}
.arow p{margin:0}
.rnum{position:absolute;left:12px;top:14px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.vt{height:32px;border-radius:10px;background:var(--field);display:inline-flex;padding:3px;gap:2px}
.vt span{padding:0 10px;border-radius:7px;display:flex;align-items:center;font-size:12.5px;color:var(--label);font-weight:500}
.vt span.on{background:#fff;color:var(--ink);font-weight:700;box-shadow:0 1px 2px rgba(80,30,30,.08)}
"""


def arow(src, tgt, cls=""):
    return f'<div class="arow {cls}"><div>{src}</div><div>{tgt}</div></div>'


rows = (
    arow("<h1>보기 모음 · 코드의 머리와 언어</h1>", "<h1>Examples · the code's head and languages</h1>")
    + arow("<h2>머리 줄</h2>", "<h2>The head line</h2>")
    + arow("<h2>파일 이름이 있는 코드</h2>", "<h2>Code with a file name</h2>", "hv")
    + arow('<p><span class="srcmark">머리 줄에 언어와 파일 이름을 보여 줍니다.</span></p>',
           '<p>The head line shows the language and file name.</p><div class="chgnote" style="margin:10px 0 2px">원문이 바뀌었어요<span class="btn sm" style="height:28px;margin-left:auto">그대로 두기</span><span class="btn sm cta" style="height:28px">다시 번역</span></div>', "ch")
    + arow(code, code)
    + arow("<h2>파일 이름이 없는 코드</h2>", "<h2>Code without a file name</h2>")
    + arow("<p>머리 줄에 언어만.</p>", "<p>Only the language in the head line.</p>")
)

aligned = f"""<style>{TR_CSS}{AL_CSS}</style>
<div style="flex:1;display:flex;padding:34px 12px 12px;position:relative">
  {peek(36)}
  <section class="card" style="flex:1;overflow:hidden">
    <div class="topbar">
      <span class="btn icon">{ic("back")}</span>
      <span class="crumb">보기 모음 /</span><span class="t">Examples · the code's head and languages</span><span class="pill warn2">원문 바뀜 1곳</span>
      <div class="tools"><span class="saved">{ic("check")}저장됨</span><span class="btn icon">{ic("eye")}</span><span class="btn icon">{ic("panel")}</span><span class="split"><span>변경 발행</span><span>{ic("down")}</span></span></div>
    </div>
    <div class="al">
      <div class="alh">
        <div>{ic("eye")}원문 · 한국어 · 읽기만 가능</div>
        <div style="padding-left:40px">
          <span class="ltabs"><span>한국어</span><span class="on">English<i class="od"></i></span><span>日本語</span></span>
          <span class="btn sm ghost">{ic("plus")}언어</span>
          <span style="margin-left:auto;display:flex;gap:8px;align-items:center">
            <span class="vt"><span class="on">나란히</span><span>번역만</span></span>
            <span class="btn sm" style="gap:7px">{eyes(22, 15)}바뀐 곳 번역</span>
          </span>
        </div>
      </div>
      {rows}
      <div class="arow" style="flex:1"><div></div><div></div></div>
    </div>
  </section>
</div>"""

# ====================================================================
# 6. 번역 · 블록별 표
# ====================================================================
I.update({
    "h": '<path d="M4 12h8M4 18V6M12 18V6M17 10l3-2v10"/>',
    "para": '<path d="M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/>',
    "code": '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
})
TB_CSS = """
.tw{flex:1;overflow:hidden;padding:20px 28px 0;display:flex;flex-direction:column;gap:16px}
.tbl{border:1px solid var(--border);border-radius:16px;overflow:hidden}
.tg{display:grid;grid-template-columns:64px 1fr 1fr 176px}
.tg>div{padding:12px 16px;border-top:1px solid var(--divider);font-size:14px;line-height:1.6;min-width:0}
.tg>div+div{border-left:1px solid var(--divider)}
.tg.hd>div{border-top:0;background:var(--hover);font-size:12.5px;font-weight:700;color:var(--label);padding:0 16px;height:40px;display:flex;align-items:center;gap:6px}
.tg .ty{display:flex;justify-content:center;padding:15px 0 0;color:var(--muted);font-size:11.5px;font-weight:600}
.tg .ty .i{width:15px;height:15px}
.tg .src{background:#fcfaf9;color:var(--label)}
.tg .src b,.tg .tgt b{color:var(--ink)}
.tg .tgt.fo{box-shadow:inset 0 0 0 1.5px var(--deep);background:#fff;border-radius:2px}
.tg .tgt.empty{color:var(--muted)}
.tg.ch>div{background:#fff8f1}
.tg.ch>div.ty{box-shadow:inset 3px 0 0 #f97316}
.tg .stc{display:flex;align-items:flex-start;flex-direction:column;gap:6px}
.sx{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;height:24px;padding:0 9px 0 7px;border-radius:8px}
.sx::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.sx.ok{color:#15803d;background:#ecfdf3}.sx.wn{color:#c2410c;background:#fff4ea}.sx.no{color:var(--label);background:var(--field)}
.sx.same{color:var(--muted);background:transparent;padding-left:0}.sx.same::before{display:none}
.lk{font-size:12.5px;font-weight:600;color:var(--deep);white-space:nowrap}
.lk.g{color:var(--label)}
.mono2{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12.5px;background:var(--field);border-radius:8px;padding:6px 10px;display:block;color:var(--ink)}
.srcmk{background:linear-gradient(transparent 60%,#ffe3cc 60%)}
.ttools{display:flex;align-items:center;gap:8px}
"""


LABELS = {"h1": "제목", "h2": "소제목", "para": "문단", "code": "코드"}


def trow(t, src, tgt, status, cls="", tcls=""):
    return f'<div class="tg {cls}"><div class="ty">{LABELS[t]}</div><div class="src">{src}</div><div class="tgt {tcls}">{tgt}</div><div class="stc">{status}</div></div>'


trows = (
    trow("h1", "<b>보기 모음 · 코드의 머리와 언어</b>", "<b>Examples · the code's head and languages</b>", '<span class="sx ok">번역됨</span>')
    + trow("h2", "<b>머리 줄</b>", "<b>The head line</b>", '<span class="sx ok">번역됨</span>')
    + trow("h2", "<b>파일 이름이 있는 코드</b>", "<b>Code with a file name</b>", '<span class="sx ok">번역됨</span>')
    + trow("para", '<span class="srcmk">머리 줄에 언어와 파일 이름을 보여 줍니다.</span>', "The head line shows the language and file name.",
           '<span class="sx wn">원문 바뀜</span><span style="display:flex;gap:10px"><span class="lk">다시 번역</span><span class="lk g">그대로 두기</span></span>', "ch")
    + trow("code", '<code class="mono2">export const name = "monti";</code>', '<code class="mono2">export const name = "monti";</code>', '<span class="sx same">원문과 같음</span>')
    + trow("h2", "<b>파일 이름이 없는 코드</b>", "<b>Code without a file name|</b>", '<span class="sx ok">번역됨</span>', tcls="fo")
    + trow("para", "머리 줄에 언어만.", "번역 쓰기", '<span class="sx no">비어 있음</span><span class="lk">번역하기</span>', tcls="empty")
)

table = f"""<style>{TR_CSS}{AL_CSS}{TB_CSS}</style>
<div style="flex:1;display:flex;padding:34px 12px 12px;position:relative">
  {peek(36)}
  <section class="card" style="flex:1;overflow:hidden">
    <div class="topbar">
      <span class="btn icon">{ic("back")}</span>
      <span class="crumb">보기 모음 /</span><span class="t">Examples · the code's head and languages</span><span class="pill warn2">원문 바뀜 1곳</span>
      <div class="tools"><span class="saved">{ic("check")}저장됨</span><span class="btn icon">{ic("eye")}</span><span class="btn icon">{ic("panel")}</span><span class="split"><span>변경 발행</span><span>{ic("down")}</span></span></div>
    </div>
    <div class="tw">
      <div class="ttools">
        <span class="ltabs"><span>한국어</span><span class="on">English<i class="od"></i></span><span>日本語</span></span>
        <span class="btn sm ghost">{ic("plus")}언어</span>
        <span class="btn sm" style="margin-left:16px;font-weight:500">상태: 모두{ic("down")}</span>
        <span style="margin-left:auto;display:flex;gap:8px;align-items:center">
          <span class="vt"><span class="on">표</span><span>번역만</span></span>
          <span class="btn sm" style="gap:7px">{eyes(22, 15)}바뀐 곳 번역</span>
        </span>
      </div>
      <div class="tbl">
        <div class="tg hd"><div></div><div>{ic("eye")}원문 · 한국어</div><div>English</div><div>상태</div></div>
        {trows}
      </div>
    </div>
  </section>
</div>"""

# ====================================================================
# 7. 번역 · 블록별 짝 (표 느낌을 덜어 낸 2안, translation-table-brand.html을 대신한다)
# ====================================================================
BK_CSS = """
.bw{flex:1;overflow:hidden;display:flex;flex-direction:column}
.btool{display:flex;align-items:center;gap:10px;padding:16px 28px;border-bottom:1px solid var(--divider)}
.prog{display:flex;align-items:center;gap:10px;margin-left:14px;font-size:13px;color:var(--label)}
.prog .bar{width:120px;height:6px;border-radius:3px;background:var(--field);overflow:hidden}
.prog .bar i{display:block;height:100%;width:71%;background:#22a35a;border-radius:3px}
.fchip{height:28px;border-radius:8px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;font-size:12.5px;font-weight:600}
.fchip.wn{color:#c2410c;background:#fff4ea}.fchip.no{color:var(--label);background:var(--field)}
.fchip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.bcol{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:0 36px;padding:14px 16px 10px;border-bottom:1px solid var(--border);font-size:12px;font-weight:600;color:var(--muted)}
.bcol span{display:flex;align-items:center;gap:6px}.bcol .i{width:13px;height:13px}
.blist{padding:4px 36px 0;display:flex;flex-direction:column;gap:1px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:28px;padding:10px 16px;border-radius:14px;position:relative;line-height:1.7;font-size:15px}
.pair>div{min-width:0}
.pair::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:1px;background:var(--divider)}
.pair.hv::after,.pair.ch::after{display:none}
.pair{padding:12px 16px}
.pair>div:first-child{color:var(--label)}
.pair h1,.pair h2,.pair p{margin:0}
.pair h1{font-size:22px;line-height:1.4;letter-spacing:-.03em;color:var(--ink)}
.pair h2{font-size:16.5px;color:var(--ink)}
.pair>div:first-child h1,.pair>div:first-child h2{color:#5a4b49}
.pair .ok{position:absolute;right:14px;top:14px;width:16px;height:16px;color:#22a35a}
.pair .ok .i{width:15px;height:15px;stroke-width:2.4}
.pair.hv{background:var(--hover)}
.pair.ch{background:#fff8f1}
.pair .note{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12.5px;color:#c2410c}
.pair .note .btn{height:28px}
.pair .edit{background:#fff;border-radius:10px;padding:4px 10px;margin:-4px -10px;box-shadow:0 0 0 1.5px var(--deep),0 0 0 4px rgba(228,34,38,.12)}
.pair .emp{border:1.5px dashed #e3d8d6;border-radius:10px;padding:8px 10px;margin:-8px -10px;color:var(--muted);display:flex;align-items:center;gap:8px}
.pair .emp .btn{margin-left:auto;height:30px;gap:6px}
.pair .same{font-size:12.5px;color:var(--muted);display:flex;align-items:center;height:100%}
.bc{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:13px;background:var(--field);border-radius:10px;padding:10px 14px;color:var(--ink)}
"""
OK = f'<span class="ok">{ic("check")}</span>'


def pair(src, tgt, cls="", done=True):
    return f'<div class="pair {cls}"><div>{src}</div><div>{tgt}</div>{OK if done else ""}</div>'


pairs = (
    pair("<h1>보기 모음 · 코드의 머리와 언어</h1>", "<h1>Examples · the code's head and languages</h1>")
    + pair("<h2>머리 줄</h2>", "<h2>The head line</h2>")
    + pair("<h2>파일 이름이 있는 코드</h2>", "<h2>Code with a file name</h2>", "hv")
    + pair('<p><span class="srcmark">머리 줄에 언어와 파일 이름을 보여 줍니다.</span></p>',
           '<p>The head line shows the language and file name.</p><div class="note">원문이 바뀌었어요<span class="btn sm" style="margin-left:auto">그대로 두기</span><span class="btn sm cta">다시 번역</span></div>', "ch", done=False)
    + pair('<div class="bc">export const name = "monti";</div>', '<div class="same">코드는 원문 그대로 써요</div>', done=False)
    + pair("<h2>파일 이름이 없는 코드</h2>", '<h2 class="edit">Code without a file name|</h2>', done=False)
    + pair("<p>머리 줄에 언어만.</p>", f'<div class="emp">번역 쓰기<span class="btn sm">{eyes(20, 14)}Monti에게 맡기기</span></div>', done=False)
)

blocks = f"""<style>{TR_CSS}{AL_CSS}{BK_CSS}</style>
<div style="flex:1;display:flex;padding:34px 12px 12px;position:relative">
  {peek(36)}
  <section class="card" style="flex:1;overflow:hidden">
    <div class="topbar">
      <span class="btn icon">{ic("back")}</span>
      <span class="crumb">보기 모음 /</span><span class="t">Examples · the code's head and languages</span>
      <div class="tools"><span class="saved">{ic("check")}저장됨</span><span class="btn icon">{ic("eye")}</span><span class="btn icon">{ic("panel")}</span><span class="split"><span>변경 발행</span><span>{ic("down")}</span></span></div>
    </div>
    <div class="bw">
      <div class="btool">
        <span class="ltabs"><span>한국어</span><span class="on">English<i class="od"></i></span><span>日本語</span></span>
        <span class="btn sm ghost">{ic("plus")}언어</span>
        <span class="prog"><span class="bar"><i></i></span>7개 중 5개 번역됨</span>
        <span class="fchip wn">원문 바뀜 1</span><span class="fchip no">비어 있음 1</span>
        <span style="margin-left:auto;display:flex;gap:8px;align-items:center">
          <span class="vt"><span class="on">블록별</span><span>문서</span></span>
          <span class="btn sm" style="gap:7px">{eyes(22, 15)}바뀐 곳 번역</span>
        </span>
      </div>
      <div class="bcol"><span>{ic("eye")}원문 · 한국어</span><span>English</span></div>
      <div class="blist">{pairs}</div>
    </div>
  </section>
</div>"""
(OUT / "translation-table-brand.html").write_text(page("Monti 번역 · 블록별 — 브랜드 시안", blocks))
print("ok blocks")
