# Monti 디자인 시스템 — 토큰 레퍼런스

> 모든 UI 작업 전 이 문서를 먼저 읽는다. 컴포넌트 스펙은 [design-components.md](design-components.md), 접근성과 Do's/Don'ts는 [design-guidelines.md](design-guidelines.md)를 본다.

Monti 관리자 UI는 따뜻한 오프화이트/웜 다크 표면 위에 버밀리온(다홍) 단일 포인트를 얹은 데스크톱 우선 디자인 시스템이다. `Pretendard`와 `IBM Plex Mono`를 기본 글꼴로 쓰며, `@base-ui/react` 프리미티브와 `lucide-react` 아이콘 위에 Tailwind v4(`prefix(monti)` + `@theme inline`)와 `--monti-*` CSS 변수로 구성한다(shadcn 미사용). 기준 토큰 원본은 [base.json](../../../packages/shared-ui/tokens/base.json)과 [semantic.json](../../../packages/shared-ui/tokens/semantic.json)이다.

---

## Colors

### 브랜드 · 강조 (Primary & AI)

| 역할 (`--monti-*`) | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `primary` | `#E42226` | `#E42226` | 주요 CTA(`발행하기`, `+ 새 글`, `저장하고 적용`, `받기`), 선택 컨트롤 켜짐 |
| `primary-hover` | `color-mix(in srgb, #E42226 88%, #000000)` | `color-mix(in srgb, #E42226 88%, #000000)` | 주요 버튼 hover |
| `on-primary` | `#FFFFFF` | `#FFFFFF` | `primary` 위 글자·아이콘 (대비 4:1 이상) |
| `brand-eye` | `#F53836` | `#F53836` | Monti 마스코트·런처·생각하는 중 바탕 |
| `ai-text` (L0 / L1 / L2) | `#C8231F` | `#FC7266` / `#FF8477` / `#FF9A8C` | AI가 채운 값 글자색, 말랑별(`AiMark`), 본문 diff 밑줄·번호 |
| `status-dot-changed` | `#E42226` | `#E42226` | 발행 후 수정됨(`바뀜`) 상태 점 |

### 표면 · 중립 (Surface & Neutral)

| 역할 (`--monti-*`) | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `surface-0` | `#FFFFFF` | `#191515` | 0단계 페이지 바탕 (그림자 없음) |
| `surface-1` | `#FBF7F6` | `#221E1D` | 1단계 카드·사이드바·고정 패널 |
| `surface-2` | `#FBF7F6` | `#2D2727` | 2단계 떠 있는 면(메뉴·팝오버·대화상자·일괄 막대·제안 카드) |
| `ink` | `#2D1B19` | `#EBE7E6` | 본문·제목·기본 컨트롤 텍스트 |
| `label` | `#695D5C` | `#BCB5B5` | 필드 라벨·보조 텍스트·아이콘 기본 색 |
| `muted` | `#8B8281` | `#ABA2A1` | placeholder·날짜·카운트·힌트 |
| `border` | `#E3DEDE` | `#3A3433` | 카드·패널·메뉴 외곽선 |
| `divider` | `#F5F1F1` | `#332E2D` | 행 구분선·메뉴 구분선 |
| `hover` | `#F9F6F5` | `#282322` | 행·quiet 버튼·비활성 탭 hover |
| `selected` | `#F1EBEB` | `#35302F` | 목록 선택 행 바탕 |
| `control-ring` | `#B9B3B2` | `#6E6665` | 체크박스·라디오 미선택 테두리 |
| `status-dot` | `#A39A99` | `#A39A99` | `발행됨` 채운 점, `초안` 빈 원 테두리 |
| `thumb` | `#FFFFFF` | `#EBE7E6` | 스위치 썸 |
| `tooltip-bg` / `tooltip-ink` | `#2D1B19` / `#FFFFFF` | `#EBE7E6` / `#191515` | 툴팁 반전 표면 |

### 채움 컨트롤 (다크 모드 깊이별 승격)

라이트는 모든 깊이에서 같은 채움을 쓰고, 다크는 컨트롤이 놓인 `data-monti-level="0 | 1 | 2"`에 따라 바탕보다 1.35:1 이상 밝아지도록 채움 명도를 올린다.

| 역할 (`--monti-*`) | 라이트 | 다크 L0 | 다크 L1 | 다크 L2 | 용도 |
|---|---|---|---|---|---|
| `field` | `#F1EDEC` | `#35302F` | `#3D3736` | `#474241` | 입력칸·선택칸·텍스트 영역 바탕 |
| `field-hover` | `#EDE8E7` | `#3E3838` | `#46403F` | `#504B4A` | 입력칸·선택칸 hover |
| `button` | `#F1EDEC` | `#393433` | `#413C3B` | `#4C4645` | 보조 버튼·활성 탭·메뉴 하이라이트 |
| `button-hover` | `#EDE8E7` | `#3E3838` | `#46403F` | `#504B4A` | 보조 버튼 hover |
| `chip` | `#EDE8E7` | `#393433` | `#413C3B` | `#4C4645` | 칩·태그·꺼진 스위치 트랙 |
| `chip-hover` | `#E7E1E0` | `#3E3838` | `#46403F` | `#504B4A` | 칩 내부 지우기 hover |
| `segment-active` | `#FFFFFF` | `#3E3838` | `#46403F` | `#504B4A` | 세그먼트 컨트롤 활성 칸 |

### 의미 · 상태 (Semantic / Status)

| 역할 (`--monti-*`) | 라이트 | 다크 L0/L1 | 다크 L2 | 용도 |
|---|---|---|---|---|
| `error` | `#8F1B39` | `#E69399` | `#F39FA5` | 입력 오류 테두리·문구, `danger` 버튼, 오류 배너 |
| `focus-ring` | `0 0 0 1.5px #E42226, 0 0 0 4px rgba(228, 34, 38, 0.14)` | `0 0 0 1.5px #EF675C, 0 0 0 4px rgba(239, 103, 92, 0.28)` | 동일 | 키보드 포커스 고리(`:focus-visible`) |

---

## Typography

- **Sans**: `"Monti Pretendard", "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`
- **Mono**: `"Monti Plex Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`

| 스타일 토큰 | 크기 | 굵기 | 행간 | 자간 | 용도 |
|---|---|---|---|---|---|
| `text-title` | `24px` | `600` | `32px` | `-0.02em` *(inferred)* | 페이지 제목(`글`, `설정`), 에디터 H1(본문 제목은 `28px/36px 700` *(inferred)*) |
| `text-heading` | `16px` | `600` | `24px` | `0` | 섹션 제목, 대화상자 제목, 빈 상태 제목 |
| `text-body` | `14px` | `400` | `20px` | `0` | 기본 UI 텍스트, 입력칸 값, 목록 행 제목(600), 에디터 본문(`15px/26px` *(inferred)*) |
| `text-control` | `13px` | `600` | `20px` | `0` | 버튼(`md`), 탭 라벨, 배너 텍스트 |
| `text-menu` | `13px` | `400` | `20px` | `0` | 메뉴·선택 목록 항목, 채팅 메시지 본문 |
| `text-chip` | `12.5px` | `400` | `18px` | `0` | 칩·태그, `sm` 버튼 |
| `text-label` | `12px` | `500` | `18px` | `0` | 필드 라벨, `xs` 버튼, 툴팁(600), 탭 개수 |
| `text-caption` | `12px` | `400` | `18px` | `0` | 도움말·오류 문구, 날짜·카운트, 주소 미리보기 |

---

## Shape

**원칙**: 버튼·입력칸·컨테이너는 높이에 비례하는 둥근 사각형 한 가족을 쓰며, 알약(pill) 버튼은 쓰지 않는다. 중첩된 요소는 동심원 규칙(`안쪽 반지름 = 바깥 반지름 - 안쪽 여백`)을 따른다.

### 기본 반지름 스케일

| 토큰 (`--monti-radius-*` / `monti:rounded-*`) | 값 | 대응 높이 / 컴포넌트 |
|---|---|---|
| `xs` | `5px` | 체크박스 `18px`, 칩 닫기, 검색칸 내부 칩 |
| `sm` | `7px` | `24px` 칩·`xs` 컨트롤, 메뉴 항목, 키캡(`⌘ K`) |
| `control-sm` | `8px` | `28px` 컨트롤(`sm`), 툴팁, 세그먼트 활성 칸 |
| `md` | `9px` | `32px` 기본 컨트롤(`md`: 버튼·입력칸·선택칸·탭) |
| `lg` | `11px` | `36px` 큰 컨트롤(`lg`: 여유 폼 버튼·입력칸, 세그먼트 외곽, 배너, 텍스트 영역) |
| `xl` | `14px` | 드롭다운 메뉴, 선택 목록, 토스트, 채팅 입력 |
| `2xl` | `16px` | 팝오버, 떠 있는 막대(`44–52px`: 일괄 작업 막대, 제안 카드 머리) |
| `3xl` | `20px` | 카드, 사이드바, 채팅/설정 패널, 대화상자 |
| `full` | `9999px` | **원형 허용 예외 전용** |

### 동심원 중첩표 (`radius-scale.png` 기준)

| 바깥 요소 | 안쪽 여백 | 안쪽 요소 | 안쪽 반지름 |
|---|---|---|---|
| 일괄 작업 막대 (`r16`) | `8px` | 막대 안 버튼 | `8px` |
| 제안 카드 머리 (`r16`) | `6px` / `9px` | 컨트롤 `32px` / `버리기·받기 26px` | `10px` / `7px` |
| 테마 전환 (`r11`) | `3px` | 선택된 칸 | `8px` |
| 검색·태그 입력 (`r11`) | `6px` | 안의 칩 `24px` | `5px` |
| 채팅 입력 (`r15`) | `6px` | 보내기·중지 버튼 `30px` | `9px` |
| 메뉴 (`r14` 또는 `r20`) | `6px` / `9px` | 메뉴 항목 | `7–8px` / `11–12px` |

### 원형(`full`) 허용 예외
- **Radio** (`18px` 원 + 내부 `8px` 점 — 체크박스와 형태 구분 필수)
- **Switch** (`36×20px` 둥근 트랙 `9999px` + `16px` 원형 썸)
- 상태 점(`초안`, `바뀜`, `발행됨`), 언어 변경 점, 런처 숫자 배지, Monti 원형 런처, `생각하는 중` 다홍 눈 바탕

---

## Elevation

흐림(`backdrop-filter`)과 반투명 표면은 쓰지 않는다. 모든 면은 3단계 중 하나에 속하며, 컨테이너는 `data-monti-level="0 | 1 | 2"`를 선언해 다크 모드 하위 채움 색을 자동 승격시킨다.

| 단계 | 용도 | 테두리 | 반지름 | 라이트 그림자 | 다크 그림자 |
|---|---|---|---|---|---|
| **0 페이지** | 앱 기본 바탕, 평면 카드 | `0` (평면 카드는 `inset 1px border`) | `16px` | `none` | `none` |
| **1 카드 · 사이드바** | 좌측 사이드바, 채팅 패널, 글 설정 패널, 빈 상태 카드 | `1px solid border` | `20px` | `0 1px 2px rgba(80, 30, 30, 0.04)` | `none` |
| **2 떠 있는 면** | 메뉴, 선택 목록, 팝오버, 대화상자, 일괄 작업 막대, 제안 카드 | `1px solid border` | `14–20px` | `0 2px 6px rgba(80, 30, 30, 0.06), 0 12px 32px rgba(80, 30, 30, 0.14)` | `0 2px 6px rgba(0, 0, 0, 0.32), 0 14px 36px rgba(0, 0, 0, 0.46)` |

---

## Interaction States

| 상태 | 표현 방식 | 비고 |
|---|---|---|
| Enabled (Rest) | 기본 토큰 | 입력칸은 밑줄·테두리 없는 채운 면(`field`) |
| Hover | `primary-hover` / `button-hover` / `field-hover` / `hover` / `error 8% tint` | 모든 클릭 가능한 요소는 hover 변화 필수 |
| Focus | `focus-ring` (`:focus-visible`에만 표시, 입력칸은 `:focus`) | 키보드 탐색 시 잘리지 않도록 여백 확보 |
| Selected / Active | 행은 `selected`, 탭은 `button` 바탕 + `600`, 체크/스위치/라디오는 `primary` | 선택 상태가 미선택과 즉시 구분되어야 함 |
| Disabled | `opacity: 0.4`, `pointer-events: none` | `data-disabled` 또는 `:disabled` |
| Invalid (Error) | `inset 0 0 0 1.5px var(--monti-error)` + 오류 문구(`error`) | `aria-invalid="true"` |
| AI-changed | 값 글자 `ai-text` + 말랑별(`AiMark`) | 사람이 직접 고치거나 저장하면 `data-ai` 해제 |

---

## Layout

- **기준 해상도**: 데스크톱 `1440×900` 기준 설계 (반응형 좁은 폭에서는 패널을 오버레이/단일 패널로 전환 *(inferred)*)
- **간격 단위**: `2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56px` (`--monti-space-*`)
- **컨트롤 높이 4단계 (버튼 · 입력칸 · 선택칸 공통)**: `xs: 24px`, `sm: 28px`, **`md: 32px` (공통 기본값)**, `lg: 36px` (여유 폼 · 페이지 대표 CTA)

| 화면 구조 | 폭 / 배치 | 구성 |
|---|---|---|
| 목록 · 설정 (2단) | 사이드바 `228–240px` *(inferred)* + 유동 본문 (`padding: 24–32px`) | 좌측 L1 사이드바(접기 가능) + 우측 L0 작업 영역 |
| 에디터 (1~3단) | 상단 바 `52–56px` + 본문 중앙(`max-width: 680–720px`) + 좌/우 L1 패널(`300–320px`) *(inferred)* | 채팅 패널(L1), 본문(L0), 글 설정 패널(L1) 독립 토글 |

---

## Motion

| 대상 | 지속 시간 | 이징 | 비고 |
|---|---|---|---|
| 스위치 썸 이동 | `120ms` | `ease` | `translate`만 사용 |
| 로딩 스피너 | `0.8s` (감소 모드 `2.4s`) | `linear` infinite | `prefers-reduced-motion` 존중 |
| 메뉴·팝오버·패널 전환 | `120–160ms` *(inferred)* | `cubic-bezier(0.2, 0, 0, 1)` | 감소 모드에서는 `transition: none` |

---

## Icons

- **라이브러리**: `lucide-react` 단독 사용 (`<Icon icon={...} />`, `strokeWidth={1.75}`, 직접 그린 범용 UI 아이콘 금지)
- **크기 토큰**: `sm: 14px`, `md: 16px`, `lg: 20px` (칩 닫기·작은 보조는 `12–14px`)
- **시안 전체 사용 아이콘**:
  - 방향·조작: `ChevronDown`, `ChevronUp`, `ChevronLeft`, `ChevronRight`, `ArrowRight`, `ArrowUp`(채팅 전송), `ArrowDown`(정렬), `X`(닫기), `Check`, `Minus`(일부 선택), `Plus`, `Ellipsis`(더보기), `Undo2`
  - 탐색·도구: `Search`, `PanelLeft`(사이드바 접기), `Settings`(글 설정), `SlidersHorizontal`(관리자 설정), `Wrench`(도구), `Eye`(미리보기), `EyeOff`(열 숨기기), `Trash2`, `Folder`, `FileText`(글), `Tag`, `User`, `Image`, `Paperclip`(첨부), `Square`(채팅 중지 — 채움)
  - 브랜드·AI 전용: `Sparkle`(말랑별 `AiMark`, 채움), Monti 두 눈 마크(브랜드 로고·런처·`생각하는 중` 전용 SVG)

---

## Design Tokens

- **3계층 구조**:
  1. **Primitive (`tokens/base.json`)**: 테마·의미 없는 원시 스케일 (`color.warm.0`~`975`, `color.vermilion.200`~`700`, `color.crimson.250`~`800`, `radius`, `space`, `size`, `font`). 컴포넌트에서 직접 쓰지 않는다.
  2. **Semantic (`tokens/semantic.json`)**: 목적별 별칭과 라이트/다크/다크 깊이(0·1·2) 매핑 (`--monti-surface-*`, `--monti-field`, `--monti-primary`, `--monti-radius-xs`~`3xl`, `--monti-height-control-*`).
  3. **Tailwind v4 Theme (`styles/theme.css`)**: `@theme inline` + `prefix(monti)` + 기본 네임스페이스 `--*: initial` 차단으로 Semantic 토큰만 유틸리티(`monti:bg-surface-1`, `monti:rounded-md`, `monti:h-control-md`)로 노출한다.
- **생성 파이프라인**:
  - 빌드: `pnpm --filter @monti-cms/shared-ui tokens:build` → `styles/base.css`, `styles/semantic.css`, `styles/theme.css`, `tokens/tokens.json` 생성
  - 검증: `pnpm --filter @monti-cms/shared-ui tokens:check` (생성물 동기화 + 라이트/다크 L0·L1·L2 전수 WCAG 대비 검증)
