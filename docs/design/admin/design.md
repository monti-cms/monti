# Monti 디자인 시스템 — 토큰 레퍼런스

> UI 작업 전 이 문서를 먼저 읽는다. 부품 스펙은 [design-components.md](design-components.md), 원칙과 Do's/Don'ts는 [design-guidelines.md](design-guidelines.md)를 본다.

Monti 관리자 UI는 따뜻한 회색 바탕 위에 흰 카드를 올리고, 주 동작 하나에만 주홍을 쓰는 데스크톱 우선 디자인이다. 시안은 `docs/design/admin/mockups/*-brand.html`(브랜드 시안)이고, 토큰의 단일 원본은 [theme.css](../../../packages/ui/styles/theme.css)다. 이 문서는 그 파일을 사람이 읽기 쉽게 옮긴 것이므로, 값이 다르면 `theme.css`가 맞다.

---

## 토큰 3층

1. **원본 단계**: 뜻이 없는 값의 줄. 색(`--monti-gray-50`), 글자 크기(`--monti-font-size-14`), 줄 높이(`--monti-font-line-20`), 모서리(`--monti-radius-10`). 부품은 이 이름을 직접 쓰지 않는다.
2. **의미 토큰**: 쓰임새 이름(`--monti-surface-1`, `--monti-primary`, `--monti-text-body-*`, `--monti-radius-lg`). 원본 단계 이름만 가리키고, 밝게·어둡게·층(`data-monti-level`)·뒤집힌 판(`data-monti-inverse`)마다 다른 원본 칸을 고른다.
3. **Tailwind 유틸리티**: `@theme inline`이 의미 토큰만 유틸리티로 연다(`bg-surface-1`, `text-type-body`, `rounded-lg`, `shadow-card`). Tailwind 기본 색·모서리·그림자는 꺼 두었다.

사이트는 `:root`나 `.dark`에서 `--monti-*`를 덮어써 색을 바꿀 수 있다(기본값은 `:where()`라 명시도 0).

---

## 색

### 원본 단계

시안에서 실제로 쓴 색을 모아 단계로 묶었다. 숫자가 클수록 어둡다. 밝게와 어둡게가 같은 줄을 나눠 쓴다.

- **따뜻한 회색 `gray`**: `0 #ffffff` · `25 #fbf8f7` · `50 #f6f2f1` · `75 #f3eeed` · `100 #ede8e7` · `150 #ece3e2` · `200 #e6e0df` · `300 #cdc4c3` · `400 #bcb5b5` · `500 #958c8b` · `550 #8b8281` · `600 #695d5c` · `700 #4a4341` · `750 #413c3b` · `775 #3a3433` · `800 #35302f` · `825 #2d2727` · `850 #282322` · `900 #221e1d` · `950 #191515`
- **분홍 회색 `rose`** (선택한 줄, 글자 잉크): `50 #fff1f1` · `100 #fbe1e0` · `800 #433736` · `850 #342a29` · `950 #2d1b19`
- **주홍 `red`** (브랜드, 주 동작): `300 #ff8a7f` · `400 #f53836` · `450 #d94b48` · `500 #e42226` · `550 #c93d3b` · `600 #cc1d21`
- **벽돌색 `brick`** (위험): `50 #fdecea` · `100 #f9dcd8` · `200 #ffb4b2` · `300 #f4978c` · `600 #b42318` · `900 #4a221d` · `950 #3d1d19`
- **초록 `green`** (발행됨): `50 #ecfdf3` · `400 #4ade80` · `700 #15803d` · `950 #153324`
- **주황 `orange`** (바뀜): `50 #fff4ea` · `400 #fb923c` · `500 #f97316` · `700 #c2410c` · `950 #3a2314`
- **남색 `slate`** (마스코트 연필 끝): `900 #22232b`

### 의미 토큰

| 토큰 | 밝게 | 어둡게 | 쓰임 |
|---|---|---|---|
| `surface-0` | `gray-50` | `gray-950` | 앱 바탕(사이드바가 놓이는 면) |
| `surface-1` | `gray-0` | `gray-900` | 본문 흰 카드 |
| `surface-2` | `gray-0` | `gray-825` | 떠 있는 판(메뉴·팝오버·대화창) |
| `border` | `gray-150` | `gray-775` | 카드·판 외곽선, 표 머리 밑줄 |
| `divider` | `gray-75` | `gray-825` (L2 `gray-775`) | 표 행 사이, 메뉴 구분선 |
| `ink` | `rose-950` | `gray-100` | 본문·제목 |
| `label` | `gray-600` | `gray-400` | 보조 글자, 아이콘 기본 색 |
| `muted` | `gray-550` | `gray-500` | placeholder, 날짜, 개수, 초안 점 |
| `hover` | `gray-100` (L1·L2 `gray-25`) | `gray-900` (L1 `gray-850`, L2 `gray-800`) | 행·투명 버튼 hover |
| `fill` | `gray-100` (L1·L2 `gray-75`) | `gray-825` (L1 `gray-800`, L2 `gray-775`) | 입력칸·보조 버튼·칩 바탕 |
| `fill-hover` | `gray-200` (L1·L2 `gray-100`) | `gray-800` (L1 `gray-750`, L2 `gray-700`) | 위 채움의 hover |
| `segment-active` | `gray-0` | `gray-750` (L2 `gray-700`) | 세그먼트 컨트롤의 켜진 칸 |
| `control-ring` | `gray-300` | `gray-600` | 체크칸·라디오 테두리 |
| `thumb` | `gray-0` | `gray-0` | 스위치 손잡이 |
| `primary` | `red-500` | `red-550` | 주 동작 버튼, 켜진 체크칸 |
| `primary-hover` | `red-600` | `red-450` | 주 동작 hover |
| `on-primary` | `gray-0` | `gray-0` | 주홍 위 글자 |
| `primary-soft` | `rose-50` | `rose-850` | 선택한 줄, 사용자 말풍선, 드롭 대상 |
| `primary-soft-line` | `rose-100` | `rose-800` | 이어진 선택 줄 사이 선, 말풍선 테두리 |
| `primary-soft-ink` | `red-500` | `red-300` | 옅은 주홍 바탕 위 강조 글자 |
| `focus` | `red-500` | `red-450` | 키보드 초점 고리 |
| `ai-text` | `red-600` | `red-300` | AI가 채운 값 |
| `danger` | `brick-600` | `brick-300` | 위험 버튼 글자, 오류 문구 |
| `danger-soft` | `brick-50` | `brick-950` | 위험 버튼·오류 띠·잘못된 입력칸 바탕 |
| `danger-hover` | `brick-100` | `brick-900` | 위험 버튼 hover |
| `status-published` / `-bg` | `green-700` / `green-50` | `green-400` / `green-950` | `발행됨` 배지 |
| `status-changed` / `-bg` | `orange-700` / `orange-50` | `orange-400` / `orange-950` | `바뀜` 배지 |
| `status-dot-changed` | `orange-500` | `orange-400` | 바뀜 점 |
| `brand-eye` / `-hover` | `red-400` / `red-500` | `red-450` / `red-550` | 마스코트 몸 · 사이드바 활성 아이콘 |
| `brand-tip` | `slate-900` | `slate-900` | 마스코트 연필 끝 |
| `overlay` | `rgba(45,27,25,.3)` | `rgba(0,0,0,.5)` | 대화창 뒤 막 |

### 층과 뒤집힌 판

- **`data-monti-level="1"`**(흰 카드)과 **`"2"`**(떠 있는 판)은 안쪽 `hover`·`fill`·`fill-hover`를 바꾼다. 밝게는 흰 면 위라 한 단계 옅게, 어둡게는 바탕이 밝아지는 만큼 한 단계씩 밝게. 카드나 판을 새로 만들면 이 속성을 꼭 단다.
- **`data-monti-inverse`**(일괄 작업 막대·알림·말풍선)는 판 자체를 뒤집는다. 밝게는 `gray-850` 바탕에 흰 글자, 어둡게는 `gray-25` 바탕에 짙은 글자. 안의 버튼은 `ink`·`label`·`fill`·`danger`가 판에 맞게 바뀌므로 따로 색을 주지 않는다.

---

## 글자

- **Sans**: `"Monti Pretendard", "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`
- **Mono**: `"Monti Plex Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`
- 글자 크기는 4px 격자를 벗어나도 되고, **줄 높이는 모두 4px 배수**다. 모든 단계가 자간 `-0.01em`(제목은 `-0.02em`)을 갖는다.
- 굵기는 단계에 기본값으로 들어 있고, `font-medium`·`font-semibold`·`font-bold`를 덧붙이면 그쪽이 이긴다.

### 화면 단계 (`text-type-*`)

| 단계 | 크기 / 줄 높이 | 굵기 | 쓰임 |
|---|---|---|---|
| `title` | 24 / 32 | 700 | 화면 제목(`글`, `설정`) |
| `heading-lg` | 18 / 24 | 700 | 대화창 제목, 빈 화면 제목, 사이드바 사이트 이름 |
| `heading` | 16 / 24 | 700 | 패널·구획 제목, 제목 옆 개수(500) |
| `body` | 14 / 22 | 400 | 여러 줄 설명 문장 |
| `control` | 14 / 20 | 500 | 버튼, 세그먼트 |
| `menu` | 14 / 20 | 400 | 표 칸, 메뉴 항목, 입력칸 값 |
| `label` | 13 / 20 | 500 | 작은 버튼, 칩, 입력칸 제목(600), 툴팁(600) |
| `caption` | 12 / 16 | 400 | 표 머리(600), 날짜, 도움말·오류 문구 |

### 읽기 화면 단계 (`--monti-text-prose-*`)

| 단계 | 크기 / 줄 높이 | 굵기 |
|---|---|---|
| `prose-h1` | 30 / 40 | 700 |
| `prose-h2` | 20 / 28 | 700 |
| `prose-h3` | 18 / 28 | 700 |
| `prose` | 16 / 28 | 400 |

한 화면의 글자 크기는 6종 이하로 둔다(story 배치 검사가 막는다).

---

## 모서리

원칙은 **안쪽 모서리 + 둘 사이 여백 = 바깥 모서리**다. 컨트롤 높이 24 · 28 · 32 · 40px에는 6 · 8 · 10 · 12px을 쓴다.

| 토큰 | 값 | 쓰임 |
|---|---|---|
| `rounded-xs` | 4px | 키캡, 아주 작은 표시 |
| `rounded-sm` | 6px | `xs`(24px) 컨트롤, 체크칸, 세그먼트 안 칸(`sm`·`md`) |
| `rounded-md` | 8px | `sm`(28px) 컨트롤, 상태 배지, 칩, 툴팁 |
| `rounded-lg` | 10px | `md`(32px) 컨트롤, 메뉴 항목 |
| `rounded-xl` | 12px | `lg`(40px) 컨트롤, 사이드바 항목, 표 선택 줄 끝 |
| `rounded-2xl` | 16px | 메뉴·팝오버 판, 일괄 작업 막대, 알림, 알림 띠 |
| `rounded-3xl` | 20px | 큰 패널 |
| `rounded-4xl` | 24px | 본문 카드, 대화창 |
| `rounded-full` | 원 | 라디오, 스위치, 점, 숫자 배지에만 |

예: 일괄 작업 막대는 높이 44px에 안쪽 여백 6px, 안의 버튼은 32px·10px이므로 막대는 10 + 6 = 16px.

---

## 높이와 간격

- **컨트롤 높이 4단계**(버튼·입력칸·선택칸 공통): `xs 24` · `sm 28` · `md 32`(기본) · `lg 40`(화면 머리 도구, 주 동작).
- **간격**: 따로 토큰을 두지 않고 Tailwind 기본 단계(1 = 4px)를 쓴다. **화면 배치는 4px 배수**, **부품 안쪽은 2px 배수와 3px 이하**까지 허용한다. story 배치 검사가 같은 규칙으로 검사한다.
- **테두리 굵기**: 체크칸·라디오만 `--monti-stroke-control`(1.5px), 나머지는 1px.

---

## 그림자

| 토큰 | 밝게 | 어둡게 | 쓰임 |
|---|---|---|---|
| `shadow-1` | `0 1px 2px rgba(80,30,30,.06)` | 없음 | 사이드바 켜진 항목, 세그먼트 켜진 칸 |
| `shadow-card` | `0 2px 6px …, 0 18px 40px -12px …` | 검정 계열 | 본문 카드 |
| `shadow-2` | `0 4px 10px …, 0 24px 48px -12px …` | 검정 계열 | 메뉴·팝오버·대화창 |
| `shadow-float` | `0 12px 32px -8px rgba(30,25,24,.4)` | `rgba(0,0,0,.6)` | 일괄 작업 막대, 알림 |
| `shadow-cta` | `0 6px 14px -6px rgba(228,34,38,.55)` | 없음 | 주홍 주 동작 버튼 |

---

## 아이콘

- `lucide-react`만 쓴다(`<Icon icon={...} />`). 마스코트(`MontiLogo`·`MontiEyes`)와 AI 별(`AiMark`)만 직접 그린 SVG다.
- 크기: `sm 14px` · `md 16px` · `lg 20px`.
