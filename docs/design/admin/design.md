# Monti 디자인 시스템 — 토큰 레퍼런스

> UI 작업 전 이 문서를 먼저 읽는다. 부품은 [design-components.md](design-components.md), 원칙과 Do/Don't는 [design-guidelines.md](design-guidelines.md)를 본다.

Monti 관리자 UI는 따뜻한 회색 틀(frame) 위에 둥근 흰 판(block)을 그림자 없이 올리는 데스크톱 우선 디자인이다. 주 버튼은 먹색(ink)이고, 빨강(brand)은 화면의 최상위 핵심 CTA(`로그인` · `새 글` · `발행하기`), 마스코트, Monti의 제안에만 쓴다. 토큰의 단일 원본은 [theme.css](../../../packages/ui/styles/theme.css)다. 이 문서는 그 파일을 사람이 읽기 쉽게 옮긴 것이므로, 값이 다르면 `theme.css`가 맞다.

---

## 토큰 3층

1. **Base(원본 팔레트 · 치수 · 글꼴)**: 뜻이 없는 값의 줄(`--monti-sand-96`, `--monti-navy-26`, `--monti-font-size-14`). `theme.css` 안에서만 참조하며, 외부 코드에서 직접 쓰는 것은 `agent-guard/design-lint.mjs`가 차단한다.
2. **Semantic(범용 쓰임새 이름)**: `--monti-frame`, `--monti-ink`, `--monti-line`처럼 쓰임으로 부르는 이름. 원본 색 줄만 가리키고, 밝게 · 어둡게 · 놓인 바탕(`data-monti-surface`)마다 다른 값을 고른다. 뒤집힌 판(`data-monti-inverse`)은 반대 테마의 값을 그대로 쓴다.
3. **Component(부품 전용 예외 이름)**: Semantic으로 표현할 수 없는 소수의 예외만 `theme.css`의 3층 구역에 모아 둔다(`row-hover` · `row-selected`, `thumb`, `ai-text` · `ai-soft` · `ai-fill`).

부품은 Semantic 이름과 Component 예외 이름만 쓴다. `@theme inline`이 이 이름들을 Tailwind 유틸리티로 연다(`bg-frame`, `text-ink`, `rounded-control`, `shadow-float`, `text-type-body`). Tailwind 기본 색 · 모서리 · 그림자는 꺼 두었고, 간격 · 글자 굵기는 Tailwind 기본 단계를 쓴다.

`packages/ui/styles/theme.css`와 `packages/ui/scripts/check-colors.mjs`는 `agent-guard/check.mjs`의 보호 파일이다. 새 Base 색이나 새 Component 토큰이 필요하면 일반 작업에서 임의로 추가하지 말고 소유자 승인을 받는다.

사이트는 `:root`나 `.dark`에서 `--monti-*`를 덮어써 색을 바꿀 수 있다(기본값은 `:where()`라 명시도 0). 어두운 화면은 `.dark` 또는 `[data-theme="dark"]` 아래에서 켜진다.

---

## 색

### 밝기 규칙

원본 색 줄의 번호는 밝기(OKLCH L × 100)다. 어느 줄이든 같은 번호는 같은 밝기다.

- 바탕과 상태는 흰 판(block)에서 밝기 n단계 떨어진 자리에 놓인다. 한 단계는 밝게 4, 어둡게 5(밝기 × 100)이고, 밝게는 어두워지는 쪽, 어둡게는 밝아지는 쪽으로 센다.
- 틀(frame) 1단계 · 고른 것(selected) 틀 + 1단계 · 선(line) 2단계 · 흐린 선(line-soft) 1단계 · 표 마우스 올림(row-hover) 2단계다.
- 채운 면(fill)은 놓인 바탕 + 1단계, 그보다 짙은 면(fill-hover)은 놓인 바탕 + 2단계다. 떠 있는 판(popover)은 밝게 0단계(그림자로 뜬다), 어둡게 2단계다.
- 흐린 글자(ink-soft)는 가만히 있는 모든 바탕과 채운 면 위에서 대비 4.5 이상, 진한 선(line-strong)은 흰 판 위에서 대비 3 이상이다.

이 규칙은 `pnpm --filter @monti-cms/ui lint:colors`(`packages/ui/scripts/check-colors.mjs`)가 검사하고, 루트 `pnpm lint`에 들어 있다. 검사가 보는 것은 바탕 · 상태가 밝기 단계에 놓이는지, `state-layer`를 덮으면 바탕이 밝기 3 이상 바뀌고 글자가 대비 4.5 이상으로 읽히며 누름이 올림보다 2 이상 진한지, 흐린 글자와 진한 선의 대비다. 누르는 동안의 글자 대비는 보지 않는다(어두운 화면의 떠 있는 판 위 빨간 글자만 4.3으로 조금 못 미친다). 그리고 원본 색 줄의 번호가 밝기와 맞는지, 쓰임새 색이 원본 색 줄만 가리키는지(그림자 · 가림막 · 스크롤 막대 · `state-layer` 같은 반투명한 색은 예외), 뒤집힌 판이 제 색을 따로 정하지 않는지도 본다. 색 있는 줄(빨강 · 벽돌 · 상태색)과 고른 줄(`row-selected`)이 바탕 단계에 놓이는지, 부품이 알맞은 이름을 고르는지는 검사하지 못한다.

새 색이 필요하면 이 규칙으로 만든다. 그 전에 가장 가까운 기존 토큰으로 되는지 먼저 본다.

### 원본 색 줄

무채 계열 넷은 줄마다 색상과 채도가 고정이고, 흰색 · 검정 쪽 끝에서만 채도를 줄인다. 밝은 화면은 sand(넓은 바탕) + stone(진한 따뜻한 회색), 어두운 화면은 navy(바탕 + 본 글자) + slate(흐린 글자 · 진한 선)를 쓴다.

| 줄 | 색상 · 채도 | 단계 |
|---|---|---|
| `sand` | 85 · 0.008 | `100` · `98` · `96` · `92` · `88` |
| `stone` | 85 · 0.014 | `84` · `50` · `40` |
| `navy` | 286 · 0.03 | `94` · `50` · `44` · `39` · `34` · `29` · `26` · `24` |
| `slate` | 286 · 0.017 | `77` · `65` · `48` |
| `red` (브랜드 · AI 글자/면) | 하나씩 맞춤 | `96` · `92` · `76` · `65` · `64` · `53` · `37` · `32` |
| `brick` (위험) | 하나씩 맞춤 | `96` · `84` · `77` · `50` · `44` · `32` |
| `cream` (표 고른 줄 · 밝게) | 하나씩 맞춤 | `96` |
| `indigo` (표 고른 줄 · 어둡게) | 하나씩 맞춤 | `37` |
| `green` (발행됨) | 하나씩 맞춤 | `80` · `53` |
| `orange` (바뀜) | 하나씩 맞춤 | `76` · `70` · `55` |
| `ochre` (밝은 화면의 `state-layer`에 섞는 색) | 85 · 0.12 | `54` |

색 있는 줄은 하나하나 맞춘 값이라 번호만 밝기를 따른다(반올림). 어두운 화면의 위험 면과 선(`brick-32` · `brick-44`)은 남색 바탕에 어울리게 채도를 낮추고 분홍 쪽으로 조금 옮겼다.

### 쓰임새 이름 (2층 Semantic)

| 토큰 | 밝게 | 어둡게 | 쓰임 |
|---|---|---|---|
| `frame` | `sand-96` | `navy-29` | 앱 틀. 사이드바와 상태 줄이 놓인다 |
| `block` | `sand-100` | `navy-24` | 틀 위의 흰 판(본문, 글 설정 패널, Monti 창 안의 승인 상자 · 보내기 칸) |
| `popover` | `sand-100` | `navy-34` | 떠 있는 판(메뉴, 팝오버, 대화상자, 알림) |
| `ink` | `navy-26` | `navy-94` | 본 글자 |
| `ink-soft` | `slate-48` | `slate-77` | 흐린 글자, 아이콘 기본 색, placeholder |
| `line` | `sand-92` | `navy-34` | 선, 표 머리 밑줄, 패널 머리 밑줄 |
| `line-soft` | `sand-96` | `navy-29` | 메뉴 구분선, 흰 판인 승인 상자 안 줄 |
| `line-strong` | `slate-65` | `slate-65` | 체크칸 · 라디오 테두리처럼 글자 아닌 것과, 지우자고 해 취소선을 그은 글에만(소유자: "텍스트를 좀 더 연하게") |
| `selected` | `sand-92` | `navy-34` | 고른 것(사이드바 항목, 눌린 토글, Monti 버튼이 열렸을 때) |
| `fill` | `sand-92` | `navy-34` | 채운 면(입력칸, 보조 버튼, 칩)의 바탕. 아래 표처럼 놓인 바탕을 따른다 |
| `fill-hover` | `sand-88` | `navy-39` | 채운 면보다 한 단계 짙은 면(꺼진 스위치, 생각 깊이의 홈) |
| `primary` | `navy-26` | `navy-94` | 주 버튼, 켜진 체크칸 · 스위치 · 라디오 |
| `on-primary` | `sand-100` | `navy-26` | 주 버튼 위 글자 |
| `focus` | `navy-26` | `navy-94` | 키보드 초점 고리(ink와 같은 색) |
| `brand` | `red-64` | `red-65` | 화면의 최상위 핵심 CTA(`로그인` · `새 글` · `발행하기`) 버튼, 마스코트 몸, Monti 버튼 개수 배지, Monti의 제안(한 고리, 제안한 상태로 선 컨트롤). 밝은 화면은 Monti 그림 원본의 빨강이고, 어두운 화면은 짙은 바탕에 가라앉지 않게 더 밝고 연하다. 흰 글자의 대비가 4.5에 못 미치며(3 이상), 이 색에만 허용한다 |
| `on-brand` | `sand-100` | `sand-100` | 브랜드 버튼 위 글자 |
| `brand-tip` | `navy-26` | `sand-96` | 마스코트 연필 끝(어두운 화면은 짙은 바탕에 묻히지 않게 따뜻한 크림색) |
| `tonal` / `on-tonal` / `on-tonal-soft` | `stone-84` / `stone-40` / `stone-50` | `navy-50` / `navy-94` / `slate-77` | 바탕보다 한 단계 짙은 면(생각 깊이 막대의 찬 홈)과 그 위의 점 |
| `danger` | `brick-50` | `brick-77` | 위험 버튼 글자, 오류 글자 |
| `danger-soft` | `brick-96` | `brick-32` | 오류 상태의 면(밝게는 틀과 같은 밝기) |
| `danger-line` | `brick-84` | `brick-44` | 오류 상태의 테두리(밝게는 흰 판에서 4단계) |
| `status-published` | `green-53` | `green-80` | 발행됨 점(`StatusDot`), 코드 차이의 더한 줄 |
| `status-changed` | `orange-55` | `orange-76` | 바뀜 점(`StatusDot`) |
| `status-dot-changed` | `orange-70` | `orange-76` | 목록 시트 보기의 바뀜 작은 점 |
| `overlay` | `rgba(34,35,43,.3)` | `rgba(0,0,0,.5)` | 대화상자 뒤 막 |

### 부품 전용 이름 (3층 Component)

Semantic으로 표현할 수 없는 소수의 예외만 둔다. 새 항목을 추가하려면 소유자 승인을 받는다.

| 토큰 | 밝게 | 어둡게 | 쓰임 |
|---|---|---|---|
| `row-hover` | `sand-92` | `navy-34` | 표 줄 마우스 올림 |
| `row-selected` | `cream-96` | `indigo-37` | 표 고른 줄, 끌어 놓을 줄 |
| `thumb` | `sand-100` | `sand-100` | 스위치 손잡이(thumb) |
| `ai-text` | `red-53` | `red-76` | 더하자고 한 글, 지우자고 한 글의 취소선, 제안 번호 |
| `ai-soft` | `red-96` | `red-32` | 본문에 넣자고 한 AI 글의 면. 제안 창이 보고 있는 글은 `ai-fill` |
| `ai-fill` | `red-92` | `red-37` | 칸과 제안 카드에서 더하자고 한 값의 면 |

*(스크롤 막대는 별도 색 토큰을 두지 않고 `ink`의 20% / 38% 반투명(`color-mix`)으로 전 테마를 자동 추종한다.)*

### `state-layer`

마우스 올림 · 누름 · 열린 메뉴 · 키보드로 고른 항목은 바탕색을 바꾸지 않고 그 위에 반투명한 색을 한 겹 덮어 그린다. 누르거나 고르는 것에 `state-layer` 하나만 달면 되고, 쓰는 쪽에서 색을 고르지 않는다. 덮는 색이라서 어떤 바탕에서도 보이고 원래 바탕이 남는다.

| | 밝게 | 어둡게 |
|---|---|---|
| 덮는 색(`--monti-layer`) | 글자색에 `ochre-54`를 반 섞은 색 | 글자색 |
| 올림(`--monti-layer-hover`) | 10% | 8% |
| 입력칸 올림(`--monti-layer-hover-field`) | 10% | 5% |
| 누름 | 올림 + 6%(`--monti-layer-press-step`) | 올림 + 6% |

- 밝은 화면은 글자색(남색)만 쓰면 차가운 회색이 되므로 황토를 섞어 따뜻하게 한다. 빨간 글자는 섞어도 붉게 남는다.
- 어두운 화면은 같은 비율이 더 세게 보여 조금 낮춘다. 입력칸은 면이 넓어 더 밝아 보이므로 한 번 더 낮춘다. 어느 것이 입력칸인지는 `state-layer`가 스스로 가리므로 쓰는 쪽에서 고르지 않는다.
- `state-layer-dark`는 덮는 색을 검정으로 바꾼다. 빨간 채움 버튼(`새 글` · `발행하기`)에만 쓴다. 흰 글자와 빨강은 밝기 차이가 작아 글자색으로 덮으면 안 보이고 글자도 흐려진다.
- 올림과 누름은 0.15초에 걸쳐 서서히 바뀐다. `transition-*`을 따로 쓰는 부품은 그 목록에 `--state-layer`를 함께 적는다. 빠뜨리면 `state-layer`는 그대로 보이지만 서서히 바뀌지 않는다.
- 안에 놓인 것을 가리키면 그것만 반응한다. 버튼은 저절로 되고, 버튼이 아닌 입력칸 안 태그는 `theme.css`의 목록에 적는다.
- 글을 쓰는 칸은 읽기 전용이어도 올림만 있고 누름은 없다. 꺼진 것은 반응하지 않는다. 표 줄은 `state-layer` 대신 `row-hover`를 쓴다.
- 고른 것은 바탕색(`selected` · `fill`)이, 키보드 초점은 초점 고리가 맡는다.

### 놓인 바탕 (`data-monti-surface`)

채운 면 색(`fill` · `fill-hover`)은 놓인 바탕에서 1 · 2단계여야 하므로, 바탕을 그리는 부품은 `data-monti-surface`를 단다. 값이 없으면 틀 위 값이다.

| 바탕 | 밝게 fill / fill-hover | 어둡게 fill / fill-hover |
|---|---|---|
| 틀(기본) | `sand-92` / `sand-88` | `navy-34` / `navy-39` |
| `block` | `sand-96` / `sand-92` | `navy-29` / `navy-34` |
| `popover` | `sand-96` / `sand-92` | `navy-39` / `navy-44` |
| `frame` (흰 판 안에 다시 놓인 틀: Monti 창, 본문 제안 창) | `sand-92` / `sand-88` | `navy-34` / `navy-39` |

승인 상자와 보내기 칸은 두 바탕에 모두 놓이므로 놓인 바탕과 한 단계 다른 면으로 선다. 틀 위에서는 흰 판(`block`), 흰 판 위에서는 채운 면(`fill`)이다. 흰 판 위의 `fill`은 틀과 같은 밝기라, 그 안에는 `data-monti-surface="frame"`을 달아 칩 · 버튼이 한 단계 더 짙게 서고, 안의 줄도 `line-soft` 대신 `line`을 쓴다. CSS는 어느 바탕 위인지에 따라 속성을 바꿀 수 없어, 바탕을 그리는 판(`PageShell` · `EditorShell` · `FloatingPanel` · `SuggestionCard`)이 같은 값을 `SurfaceProvider`(`packages/ui/src/lib/surface.tsx`)로도 알린다.

### 뒤집힌 판 (`data-monti-inverse`)

내 말풍선 · 일괄 작업 막대 · 툴팁은 반대 테마의 한 조각인 뒤집힌 판이다. 밝게 · 어둡게의 쓰임새 색 묶음이 반대 테마 안의 `data-monti-inverse`에도 그대로 걸리므로, 판 안의 글자 · 선 · 칸 · 마우스 올림 · 빨강 · 초점 고리가 모두 반대 테마의 값이 되고 안의 부품에 따로 색을 주지 않는다. 바탕은 반대 테마의 틀(`frame`)이다(밝게는 `navy-29` 바탕, 어둡게는 `sand-96` 바탕). 그래서 판 안의 칸과 마우스 올림은 반대 테마의 틀 위와 똑같이 선다. 그림자(`shadow-float`)와 가림막(`overlay`)만은 판이 놓인 화면의 것이라 바뀌지 않는다. 뒤집힌 판에만 따로 색을 정하는 것은 `lint:colors`가 막는다.

### 오류 톤 (`tone-danger`)

`tone-danger` 유틸리티는 채운 면 색(`fill` · `fill-hover`)을 `danger-soft`로, 초점 색(`focus`)을 `danger`로 바꾼다. 테두리(`border-danger-line`)와 입력칸에 바로 쓴 글자의 빨강(`text-danger`)은 부품이 단다. 입력칸 위에 따로 놓인 것(태그 칸의 태그, 버튼)은 제 면을 가진 물건이라 색을 바꾸지 않는다. 입력칸에서 쓰는 조합은 `packages/ui/src/lib/utils.ts`의 `fieldInvalid` · `fieldGroupInvalid`다.

---

## 글자

- **Sans**: `"Monti Pretendard", "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`
- **Mono**: `"Monti Plex Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`
- 글자 크기는 4px 격자를 벗어나도 되고, 줄 높이는 4px 격자에 맞춘다(본문 22px만 예외).
- 화면 전체 자간은 `-0.01em`(`--monti-tracking-snug`)이고, `title` · `prose-h1`은 `-0.02em`(`--monti-tracking-tight`)이다.
- 굵기는 단계에 기본값으로 들어 있고, `font-medium` · `font-semibold` · `font-bold`를 덧붙이면 그쪽이 이긴다. 굵기는 400 · 500 · 600 · 700 넷뿐이다.

### 화면 단계 (`text-type-*`)

| 단계 | 크기 / 줄 높이 | 굵기 | 쓰임 |
|---|---|---|---|
| `title` | 20 / 28 | 700 | 화면 제목, 머리 브레드크럼 |
| `heading-lg` | 16 / 24 | 700 | 사이드바 사이트 이름, 빈 화면 제목 |
| `heading` | 14 / 20 | 700 | 패널 · 구역 · 대화상자 제목, 제목 옆 개수(500) |
| `body` | 14 / 22 | 400 | 여러 줄 문장, 대화 글, 여러 줄 입력칸 |
| `control` | 13 / 20 | 500 | 버튼(md), 탭, 알림 띠 |
| `menu` | 13 / 20 | 400 | 표 셀, 메뉴 항목, 입력칸 값 |
| `label` | 12 / 16 | 500 | 작은 버튼(sm), 칩, 입력칸 이름(600), 툴팁(600) |
| `caption` | 12 / 16 | 400 | 표 머리(600), 개수, 도움말 · 오류 문구, 버튼(2xs · xs) |

### 읽기 화면 단계

| 단계 | 크기 / 줄 높이 | 굵기 | 유틸리티 |
|---|---|---|---|
| `prose-h1` | 30 / 40 | 700 | `text-type-prose-h1`(본문 제목 입력칸) |
| `prose-h2` | 20 / 28 | 700 | 변수(`--monti-text-prose-h2-*`)만 |
| `prose-h3` | 18 / 28 | 700 | 변수만 |
| `prose` | 16 / 28 | 400 | 변수만 |

---

## 모서리

모든 둥근 모서리는 `corner-shape: superellipse(1.6)` 곡선이다. 손으로 정한 반지름은 셋뿐이고, `control`과 `block`에는 `--monti-corner-scale`을 곱한다. 지금 배율은 `1.8`이고, `corner-shape`를 못 그리는 브라우저는 같은 비율로 줄인 `1.3`을 쓴다(곡선은 같은 반지름의 둥근 모서리보다 작아 보이기 때문이다).

| 토큰 | 값 | 계산한 값(배율 1.8 / 1.3) | 쓰임 |
|---|---|---|---|
| `rounded-mark` | `5px` | 5px / 5px | 체크칸, 키캡, 칩 지우기 버튼, 작은 표시 |
| `rounded-control` | `8px × 배율` | 14.4px / 10.4px | 버튼, 입력칸, 메뉴 항목, 칩, 툴팁, 사이드바 항목 |
| `rounded-block` | `14px × 배율` | 25.2px / 18.2px | 틀 위의 흰 판, 대화상자, 글 설정 패널, 내 말풍선 |
| `rounded-full` | `9999px`, 곡선 없이 참 원 | — | 라디오, 스위치, 점, 숫자 배지 |

다른 부품을 감싸는 면은 반지름을 손으로 정하지 않고 **바깥 = 안쪽 + 여백**으로 계산한다.

- `rounded-around-N`: 안쪽이 `control`이고 여백이 간격 단계 N일 때의 바깥 모서리(`control + N × 4px`). 예: 메뉴 판은 안쪽 줄 + `p-1.5`라 `rounded-around-1.5`.
- `rounded-around-N/이름`: 안쪽이 그 이름의 모서리일 때. 예: 흰 판을 `p-2`로 감싸면 `rounded-around-2/block`.
- `rounded-around-N/수`: 안쪽이 지름 `수`(간격 단계)의 동그라미일 때. 예: 지름 6.5 동그라미 버튼과 `p-1.5`면 `rounded-around-1.5/6.5`.
- `rounded-inside-N`: 거꾸로, 바깥이 `control`로 남아야 하는 부품의 안쪽 모서리(`max(0, control − N × 4px)`). 예: 세그먼트 컨트롤의 고른 항목은 `rounded-inside-0.75`.

---

## 높이와 간격

- **컨트롤 높이 4단계**(버튼 · 입력칸 · 선택칸 공통): `2xs 20px`(16px 라벨 줄 안 보조 단추, 버튼만 — `after:absolute`로 24px 클릭 영역 유지) · `xs 24px`(표 줄 안 아이콘, 버튼만) · `sm 28px`(카드 · 막대 안) · `md 32px`(기본). 입력칸 · 선택칸은 `sm` · `md`만 있다.
- **간격**: 따로 토큰을 두지 않고 Tailwind 기본 단계(1 = 4px)를 쓴다.
- **글자와 아이콘이 한 줄에 서는 부품의 좌우 여백**: `px-label-N` 하나로 준다. N은 글자 쪽 여백이고, 바로 아래 아이콘(`svg`)이 좌우로 2px씩 덜 차지해서 아이콘이 앞 · 뒤 어디에 서도 그쪽은 2px 좁고 글자와는 6px 떨어진다. 사이를 넓힐 때만 `/수`를 붙인다(알림은 `px-label-4/2.5`로 8px). 아이콘을 `span`으로 감싸면 맞지 않으므로 바로 놓고, 흐린 색은 `Icon`의 `soft`로 준다.
  - 화면 배치는 4px 격자다.
  - ui 부품 안(`[data-slot]` 안)은 2px 격자이고, 4px 미만의 작은 동심원 여백은 검사하지 않는다.
  - 테두리가 있는 부품 안에서는 여백에 1px 테두리를 더한 값이 격자에 맞아도 된다. 예: 태그 칸은 테두리 1 + 여백 5 = 6px.
  - 이 규칙은 Storybook 스토리 검사(`packages/admin/.storybook/layout-lint.ts`)가 padding과 margin으로 검사한다. `gap`은 검사하지 않는다.
- **클릭 영역**: 누르는 것은 24px 이상이다. 그림을 키우지 말고 `after:absolute`로 누르는 자리만 넓힌다(같은 검사가 본다).
- **테두리 굵기**: 체크칸 · 라디오만 `--monti-stroke-control`(1.5px), 나머지는 1px.

---

## 그림자

그림자는 떠 있는 면 하나(`shadow-float`)뿐이다. 메뉴 · 팝오버 · 대화상자 · 알림 · 일괄 작업 막대 · Monti 창 · 본문 제안 창이 쓴다. 틀 위의 흰 판은 그림자 없이 선다.

| 토큰 | 밝게 | 어둡게 |
|---|---|---|
| `shadow-float` | `0 0 0 1px rgba(34,35,43,.08), 0 1px 2px rgba(34,35,43,.04), 0 8px 16px -4px rgba(34,35,43,.07), 0 24px 48px -12px rgba(34,35,43,.12)` | `0 0 0 1px rgba(255,255,255,.09), 0 1px 2px rgba(6,7,16,.3), 0 8px 16px -4px rgba(6,7,16,.4), 0 24px 48px -12px rgba(6,7,16,.55)` |

떠 있는 면끼리는 z-index를 쓰지 않는다. 나중에 열린 것이 DOM 뒤에 와서 위에 서고, 화면 안의 z-index는 `WorkspaceShell` · `PageShell` · `ScrollArea`가 스스로 가둔다.

---

## 흐림

내용이 더 있는 가로 끝과 늘 잘리는 미리보기를 흐리게 지운다. 바탕색을 덮지 않고 마스크로 지우므로 어느 바탕에서도 맞고, 곡선은 하나(`edge-fade-ramp`)라 흐림이 시작하는 줄이 선으로 보이지 않는다.

세로로 스크롤하는 칸(ScrollArea)은 흐리지 않는다. 끝은 판의 가장자리에서 그대로 잘리고, 더 있다는 것은 떠 있는 스크롤바가 알린다.

| 유틸리티 | 길이 | 쓰는 곳 |
|---|---|---|
| `scroll-fade-end` | 48px, 끝까지 밀면 0 | 코드 블록의 오른쪽 끝 |
| `fade-end-N` | N × 4px, 늘 흐림 | 코드 블록의 줄 번호 칸(`fade-end-2`) |
| `fade-bottom-N` | N × 4px, 늘 흐림 | 글 시트의 미리보기(`fade-bottom-8`) |

---

## 아이콘

- `lucide-react`만 쓰고 `<Icon icon={...} />`로 그린다. 선 굵기는 `1.75` 하나다.
- 크기: `sm 14px` · `md 16px`(기본) · `lg 20px`. 버튼 안 아이콘은 따로 정하지 않으면 16px이다.
- 직접 그린 SVG는 마스코트(`MontiLogo` · `MontiEyes` · `MontiMotion`)와 상태 점(`StatusDot`), 멈추기 버튼의 네모뿐이다.
