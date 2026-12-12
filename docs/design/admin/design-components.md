# Monti 컴포넌트 스펙

> 승인 시안 18장(`monti-시안-백업`)에서 도출한 전체 33종 컴포넌트 명세다. 워크플로별로 묶었으며 현재 코드 구현 상태(`[구현됨]` / `[미구현]`)를 함께 표기한다.
> 토큰 값은 [design.md](design.md), 접근성과 원칙은 [design-guidelines.md](design-guidelines.md)를 본다.

---

## Actions

### Button `[구현됨 · shared-ui]`

**종류**: `primary`(다홍 채움) · `secondary`(중립 채움) · `quiet`(투명) · `danger`(오류 테두리).
**크기**: `lg`(36px · r11 · 14px), `md`(32px · r9 · 13px, 기본), `sm`(28px · r8 · 12.5px), `xs`(24px · r7 · 12px).

| 속성 | 값 |
|---|---|
| 대비 | `on-primary` on `primary` ≥ 4:1, 나머지 ≥ 4.5:1 |
| 상태 | Rest, Hover (`danger`는 `error` 8% 틴트), Focus-visible, Disabled (`opacity 0.4`), Loading (`spinner` + `aria-busy`) |
| 아이콘 | 텍스트 앞/뒤 `16px` (`gap: 6px`), `iconOnly` 시 정사각형 + variant 색·hover 유지 |

**Do**: 한 버튼 그룹에 `primary`는 1개만 쓴다.
**Don't**: `iconOnly`에서 `primary` 아이콘 색이나 hover를 중립 색으로 덮어쓰지 않는다.

---

### SplitButton `[미구현 · shared-ui]`

목록 상단의 `+ 새 글 | ∨`처럼 기본 실행과 드롭다운 선택(예: 템플릿으로 시작하기)을 한 덩어리로 묶는다.

| 속성 | 값 |
|---|---|
| 높이 · 모서리 | `36px` (`lg`) · 외곽 `r11`, 내부 경계 `1px` 반투명 흰선 |
| 상태 | 좌측 실행 영역과 우측 `ChevronDown` 영역이 독립 Hover·Focus |
| 접근성 | 좌측은 일반 button, 우측은 `Menu` trigger (`aria-label="더 많은 만들기 방법"`) |

**Do**: 기본 동작은 클릭 한 번으로 즉시 실행되게 둔다.
**Don't**: 좌·우 두 영역 모두 메뉴만 열리게 만들지 않는다.

---

### MontiLauncher `[미구현 · ui]`

에디터 우측 하단(또는 채팅이 왼쪽에 열릴 때 좌측 하단)에 떠 있는 원형 Monti 눈 버튼.

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | `44–48px` 원형 (`50%`), 그림자 L2 *(inferred)* |
| 상태 | 닫힘(흰/어두운 면 + 눈), 열림/생각중(다홍 `#F53836` 원 + 흰 눈), 제안 배지(우상단 원형 숫자 배지 `3`) |
| 접근성 | `aria-label="monti 열기/닫기"`, 대기 제안 수 함께 고지 |

**Do**: 읽기 전용(발행본 보기) 등에서는 제안 배지 동작을 명확히 정의한다.
**Don't**: 화면 본문 주요 액션 버튼 위에 겹쳐 클릭을 막지 않는다.

---

## Input

### Field `[구현됨 · shared-ui]`

라벨(`12px/500 label`), 컨트롤, 도움말(`12px label`) 또는 오류 문구(`12px error`)를 세로 `gap: 6px`로 묶는다.

| 속성 | 값 |
|---|---|
| 구성 | `@base-ui/react/field` (`Root`, `Label`, `Description`, `Error`) |
| 상태 | 기본, 오류(`invalid={Boolean(error)}` → 하위 컨트롤 `aria-invalid` 연동) |

**Do**: 오류가 있으면 도움말 대신 오류 문구만 노출한다.
**Don't**: 라벨 없이 placeholder만으로 필드 의미를 대신하지 않는다.

---

### Input & SecretInput `[Input 구현됨 · SecretInput 미구현 · shared-ui]`

테두리·밑줄 없이 채운 면(`field`)을 쓰는 한 줄 입력칸. `SecretInput`은 비밀번호·API 키용 마스킹 + 보기(`Eye`/`EyeOff`) 토글을 포함한다.

| 속성 | 값 |
|---|---|
| 높이 · 모서리 · 패딩 | 기본 `md` (`32px · r9 · 좌우 10px`, `Button`과 동일) / `lg` (`36px · r11 · 좌우 12px`) / `sm` (`28px · r8 · 좌우 10px`) |
| 상태 | Rest, Hover (`field-hover`), Focus (`focus-ring`), Invalid (`inset 1.5px error`), Disabled, AI-changed (`data-ai` → `ai-text`) |

**Do**: AI가 채운 값을 사람이 수정하거나 저장하면 `data-ai`를 즉시 해제한다.
**Don't**: 포커스 시 채운 면 배경을 임의로 뚫거나 밑줄 스타일을 섞지 않는다.

---

### SearchInput `[미구현 · ui]`

목록 상단 검색 입력칸(`글 찾기`) + 내부 우측 범위/폴더 필터 선택 칩(`전체 ∨`, `모든 폴더 ∨`).

| 속성 | 값 |
|---|---|
| 높이 · 모서리 | `36px` · 외곽 `r11`, 내부 패딩 `6px` → 안쪽 칩 `24px` · `r5` (동심원) |
| 상태 | 접힘(아이콘+`검색` 버튼) ↔ 펼침(입력 포커스 + 범위 선택), 지우기 `×` |

**Do**: 검색칸 내부 칩은 동심원 규칙(`r5`)을 지킨다.
**Don't**: 검색 범위 드롭다운을 입력칸 바깥으로 따로 흩어놓지 않는다.

---

### Textarea `[구현됨 · shared-ui]`

여러 줄 입력칸(`말투와 규칙`, `긴 이름`).

| 속성 | 값 |
|---|---|
| 크기 · 모서리 · 패딩 | 최소 높이 `84px` · `r11` · `8px 12px` · `resize: vertical` |
| 상태 | Rest, Hover, Focus, Invalid, Disabled, AI-changed (`data-ai`) |

**Do**: 긴 내용도 잘리지 않고 칸 안에서 자연스럽게 줄바꿈되게 한다.
**Don't**: `resize: both`로 레이아웃 가로폭을 깨뜨리지 않는다.

---

### Select `[구현됨 · shared-ui]`

`@base-ui/react/select` 기반 단일 선택 드롭다운(`주소에 언어 표시`, `카테고리`, `연재`).

| 속성 | 값 |
|---|---|
| 트리거 | 기본 `md` (`32px · r9 · 좌우 10px`) / `lg` (`36px · r11 · 좌우 12px`) / `sm` (`28px · r8`), 우측 `ChevronDown` (`inline-flex` 정중앙 정렬) |
| 팝업 | L2 `monti-menu` (`r14`, `padding: 6px`), 선택 항목 우측 `Check` `14px` |
| 상태 | Rest, Hover, Focus, Open, Invalid, Disabled, AI-changed (`data-ai`) |

**Do**: 트리거 아이콘 래퍼에 `inline-flex` 정렬을 적용해 세로 정중앙을 유지한다.
**Don't**: 항목이 2~3개인 단순 설정에 불필요하게 검색형 콤보박스를 강요하지 않는다.

---

### Checkbox `[구현됨 · shared-ui]`

복수 선택 및 목록 행 선택용 체크박스.

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | `18px × 18px` · `r5`, 라벨 간격 `8px` |
| 상태 | Unchecked (`field` + `1.5px control-ring`), Checked (`primary` + 흰 `Check` `14px`), Indeterminate (`primary` + 흰 `Minus` `14px`), Disabled, AI-changed (라벨 뒤 `AiMark`) |
| 정렬 | `BaseCheckbox.Indicator`에 `inline-flex` 중앙 정렬 필수 |

**Do**: 라이트·다크 모두 선택 시 `primary` 채움 + 흰 아이콘으로 통일한다.
**Don't**: `Indicator`를 기본 `inline`으로 두어 체크 아이콘이 아래로 쳐지게 만들지 않는다.

---

### Radio & RadioGroup `[구현됨 · shared-ui]`

배타적 단일 선택(`번역만` / `항상`).

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | `18px × 18px` 원형 (`50%`), 선택 시 `1.5px primary` 테두리 + 내부 `8px` `primary` 원점 |
| 상태 | Unchecked, Checked, Focus-visible, Disabled |

**Do**: `Checkbox`(둥근 사각형)와 즉시 구분되도록 항상 원형을 유지한다.
**Don't**: 네모난 라디오 버튼으로 체크박스와 혼동시키지 않는다.

---

### Switch `[구현됨 · shared-ui]`

즉시 켜고 끄는 불리언 토글(`꺼짐` / `켜짐`, `검색에 노출`).

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | 트랙 `36px × 20px` (`9999px`), 썸 `16px` 원형 (`50%`), `padding: 2px` |
| 상태 | Off (`chip` 트랙), On (`primary` 트랙 + 썸 `translate` 120ms), Disabled, AI-changed (라벨 뒤 `AiMark`) |

**Do**: 상태 변경이 즉시 의미를 갖는 on/off 설정에 쓴다.
**Don't**: 체크박스처럼 다중 항목 선택 목록에 스위치를 쓰지 않는다.

---

### SegmentedControl `[미구현 · shared-ui]`

사이드바 하단 테마 전환(`시스템 | 밝게 | 어둡게`) 등 2~4개 상호 배타 보기 전환.

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | 외곽 `32–36px` · `r11` · `padding: 3px` · `field` 바탕 / 활성 칸 `r8` (동심원) · `segment-active` 바탕 + 옅은 그림자 |
| 상태 | Rest, Hover, Selected, Focus-visible |

**Do**: 3개 내외 짧은 단어에만 사용한다.
**Don't**: 탭 콘텐츠 영역을 바꾸는 상위 내비게이션 대신 쓰지 않는다(그건 `Tabs`).

---

### ChatInput `[미구현 · ui]`

채팅 패널 하단 메시지 입력창. 현재 열려 있는 글 컨텍스트, 첨부 파일 칩, 첨부 메뉴(`사진`/`파일`/`글`), 전송(`ArrowUp`)·중지(`Square` 채움) 버튼을 포함한다.

| 속성 | 값 |
|---|---|
| 모서리 · 패딩 | 외곽 `r15` · 내부 패딩 `6–10px` → 우하단 전송/중지 버튼 `30px` · `r9` (동심원) |
| 상태 | 빈 상태(전송 비활성 옅은 다홍), 입력 중(전송 활성 `primary` + 흰 `ArrowUp`), 첨부 메뉴 열림(L2 `Menu` 위로 펼침), 생성 중(진한 `ink` 바탕 + 흰 채움 `Square` 중지 버튼) |

**Do**: 전송은 `ArrowUp`, 중지는 채워진 `Square`로 통일한다(`stop-send@2x.png` 기준).
**Don't**: `icons@2x.png`의 종이비행기나 빈 네모와 섞어 쓰지 않는다.

---

## Navigation

### Sidebar `[미구현 · ui]`

목록·설정 등 관리 화면 좌측 고정 L1 패널.

| 속성 | 값 |
|---|---|
| 구조 | 상단 브랜드(Monti 눈 + 사이트명 + `PanelLeft` 접기) · `콘텐츠` 그룹(컬렉션 + 중첩 폴더 트리 + 항목 수) · `관리` 그룹(`휴지통`, `도구`, `설정`) · 하단 `SegmentedControl`(테마) |
| 표면 | L1 (`surface-1`, `border`, `r20`, `shadow-1`), 선택 항목은 `surface-0` + `600` |
| 상태 | 펼침, 접힘(레일 또는 숨김), 항목 Hover, Active |

**Do**: 사이드바 접기 아이콘은 모든 화면에서 `PanelLeft`로 통일한다.
**Don't**: 사이드바 안에 2단계 이상의 복잡한 폼이나 검색창을 넣지 않는다.

---

### Tabs `[구현됨 · shared-ui]`

설정 하위 탭(`사이트`, `언어`, `컬렉션`, `관리자`)과 에디터 언어 전환 탭(`한국어`, `English 번역 전`, `+ 언어`).

| 속성 | 값 |
|---|---|
| 높이 · 모서리 | `32px` · `r9` · `padding: 0 11px` · 항목 간 `gap: 2px` |
| 상태 | Rest (`label` 500), Hover (`hover`), Active (`button` 바탕 + `ink` 600), 보조 메타(`번역 전` 또는 개수 `tab-count`) |

**Do**: 밑줄 대신 채운 면(`button`)으로 활성 탭을 표시한다.
**Don't**: 탭이 한 줄을 넘어 3줄 이상 쌓이게 두지 않는다.

---

### Menu `[구현됨 · shared-ui]`

`@base-ui/react/menu` 기반 드롭다운 메뉴(정렬·열 숨기기·태그 필터, 에디터 버전 전환 `초안`/`발행본`, 채팅 첨부 메뉴).

| 속성 | 값 |
|---|---|
| 표면 · 패딩 | L2 (`surface-2`, `border`, `r14`, `shadow-2`), `padding: 6px`, `min-width: 180px` |
| 항목 | 높이 `32px`, `r7`, 좌우 `8px`, `gap: 8px`, 하이라이트 `button`, `danger`는 `error`, 우측 `trail`(단축키·날짜·체크) |

**Do**: 파괴적 항목(`지우기`, `휴지통으로`) 위에는 `MenuSeparator`로 구분한다.
**Don't**: 메뉴 안에 긴 문장이나 복잡한 다중 폼을 넣지 않는다.

---

### EditorTopbar `[미구현 · ui]`

에디터 최상단 1줄 바.

| 속성 | 값 |
|---|---|
| 좌측 | `< 글 목록` (`ChevronLeft` quiet 버튼) · 글 제목(`14px 600`) · 상태/버전 전환(`초안` / `발행됨` / `초안 ∨`·`발행본 ∨` 드롭다운) |
| 우측 | 저장 시각(`2분 전에 저장함` `muted`) · `저장`(quiet) · `미리보기`(`Eye`) · `발행하기`(`primary`, 발행본 보기 시 `이 본으로 되돌리기`) · 구분선 · `글 설정`(`Settings` 토글 버튼) |

**Do**: 발행 전 글(`초안`)과 발행 후 변경 없는 글(`발행됨`)은 드롭다운 화살표를 숨기고, 초안·발행본 둘 다 있을 때만 버전 전환 메뉴를 연다.
**Don't**: 상단 바에 서식 툴바나 필터를 섞어 높이를 키우지 않는다.

---

## Containment

### Card `[구현됨 · shared-ui]`

깊이 단계 `0 | 1 | 2`를 선언하는 기본 컨테이너. `data-monti-level`을 함께 설정해 다크 하위 채움을 자동 조절한다.

| 속성 | 값 |
|---|---|
| 패딩 · 반지름 | `padding: 16px` · L0 `r16` (`inset border`), L1 `r20`, L2 `r16` |
| 상태 | 정적 컨테이너 (클릭 카드 시 hover/focus 규칙 추가) |

**Do**: L1/L2 컨테이너는 항상 `Card` 또는 `data-monti-level`을 통해 다크 채움 컨텍스트를 제공한다.
**Don't**: `level` 없이 임의 `div`에 배경색만 칠해 다크 채움 대비가 깨지게 하지 않는다.

---

### ConfirmDialog `[구현됨 · ui]`

`@base-ui/react/alert-dialog` 기반 확인 대화상자(`이 글을 휴지통으로 옮길까요?`).

| 속성 | 값 |
|---|---|
| 표면 · 폭 | L2 (`r20`, `padding: 20px`, `width: min(360px, calc(100vw - 32px))`), 백드롭 `surface-0 60%` |
| 구성 | 제목(`heading`), 설명(`control` 크기 `label`), 우하단 액션(`취소` quiet + `confirm` danger/primary) |

**Do**: 되돌리기 어렵거나 영향 범위가 큰 파괴적 작업 확인에만 쓴다.
**Don't**: 단순 정보 안내나 저장 완료 알림에 대화상자를 띄우지 않는다(`Toast` 사용).

---

### FloatingPanel `[미구현 · ui]`

에디터 양옆에 열리는 `monti` 채팅 패널과 `글 설정` 패널.

| 속성 | 값 |
|---|---|
| 표면 · 폭 | L1 (`surface-1`, `border`, `r20`, `shadow-1`), 폭 `300–320px` *(inferred)* |
| 헤더 | 좌측 아이콘/제목(`monti` 또는 `글 설정`) + 우측 액션(`+` 새 대화, `×` 닫기) |

**Do**: 패널을 열고 닫아도 에디터 본문의 읽는 흐름이 최대한 안정적으로 유지되게 한다.
**Don't**: 패널 내부 스크롤이 페이지 전체 스크롤과 꼬이지 않게 `min-height: 0`을 빠뜨리지 않는다.

---

### BulkActionBar `[미구현 · ui]`

목록에서 1개 이상 선택했을 때 화면 하단 중앙에 떠 있는 일괄 작업 막대.

| 속성 | 값 |
|---|---|
| 표면 · 모서리 | L2 (`r16`, `padding: 8px`, `shadow-2`), 내부 버튼 `r8` (동심원) |
| 구성 | `N개 선택` · `폴더로 옮기기 ∨` · `발행` · `발행 취소` · `휴지통으로`(danger) · `고르기 풀기`(quiet) |

**Do**: 선택 개수가 0이 되면 즉시 숨긴다.
**Don't**: 목록 마지막 행을 영구적으로 가려 클릭할 수 없게 만들지 않는다.

---

### Popover `[미구현 · shared-ui]`

링크 입력(`https://`) 등 입력칸이 들어가는 소형 L2 팝오버.

| 속성 | 값 |
|---|---|
| 표면 · 모서리 | L2 (`surface-2`, `border`, `r16`, `shadow-2`, `padding: 12–16px`) |
| 상태 | Open, Close (`Escape` / 바깥 클릭) |

**Do**: 1~2개 입력칸으로 끝나는 짧은 인라인 편집에만 쓴다.
**Don't**: 단순 액션 목록에 Popover를 쓰지 않는다(`Menu` 사용).

---

### SuggestionCard `[미구현 · ui]`

본문 인라인 제안 번호(`1`, `2`, `3`)를 클릭하면 열리는 스레드형 AI 제안 카드.

| 속성 | 값 |
|---|---|
| 표면 · 모서리 | L2 (`r16–20`, `shadow-2`), 폭 `380–420px` *(inferred)* |
| 헤더 | `^ 1 / 3 v` (제안 순회, `r10`) + `1 · 더 짧게` + `버리기`(quiet) + `받기`(`primary`, `26px r7`) |
| 본문 | Monti 아바타 + 전/후 비교 박스(`field` 바탕, `전` 취소선 `ai-text` / `후` `ink`) + 이유 설명 + 이어진 대화(`나` / `monti`, `바뀐 뒤` 갱신 박스, `생각하는 중` 상태) |
| 하단 | `이어서 요청` 입력칸 + `ArrowUp` 전송 버튼 |

**Do**: 이유가 길거나 대화가 여러 턴 쌓이면 카드 내부 스레드만 스크롤되고 헤더(`버리기`/`받기`)와 하단 입력칸은 고정한다.
**Don't**: `받기`를 누르기 전에 본문 원본을 영구 덮어쓰지 않는다.

---

## Data Display

### Icon `[구현됨 · shared-ui]`

`lucide-react` 래퍼. `strokeWidth={1.75}`, 크기 `sm(14px)` · `md(16px)` · `lg(20px)`, `aria-hidden="true"`.

**Do**: 모든 일반 아이콘은 `<Icon icon={...} />`로 통일한다.
**Don't**: 아이콘마다 제각각 `strokeWidth`를 바꾸지 않는다.

---

### AiMark & AiText `[구현됨 · shared-ui]`

AI가 채우거나 바꾼 값을 알리는 말랑별(`Sparkle` 채움, `14px`, `ai-text`)과 글자 감싸개(`AiText`).

| 배치 규칙 (`ai-changed-field@2x.png`) | 위치 |
|---|---|
| 입력칸 · 텍스트 영역 · 선택칸 | 값 글자 `ai-text` *(필요 시 `AiMark` 보조)* |
| 칩 (`Chip ai`) | 텍스트 **앞** `AiMark` + `ai-text` |
| 체크박스 · 스위치 (`ai`) | 라벨 **뒤** `AiMark` |
| 제안 카드 · 채팅 제안 목록 | 제목 **앞** `AiMark` |

**Do**: 사람이 값을 수정하거나 저장하면 AI 표시를 즉시 제거한다.
**Don't**: 색(`ai-text`) 외에 불필요한 배경 박스나 밑줄을 덧붙이지 않는다.

---

### Chip `[구현됨 · shared-ui]`

태그(`CMS`, `블로그`), 적용된 필터(`상태 초안 ×`, `기술 ×`), AI 추천 태그(`✦ 블로그`).

| 속성 | 값 |
|---|---|
| 높이 · 모서리 · 패딩 | `24px` · `r7` · 좌우 `8px` · `gap: 4px` · `12.5px` |
| 상태 | 기본(`chip` 바탕), AI(`ai-text` + 앞 `AiMark`), 지우기 가능(`onRemove` → `X` `12–14px` 버튼, hover `chip-hover`) |

**Do**: 제거 가능한 칩의 `×` 버튼은 독립 `aria-label="지우기"`와 키보드 포커스를 갖는다.
**Don't**: 일반 액션 버튼 대신 칩을 쓰지 않는다.

---

### StatusDot `[미구현 · shared-ui]`

글의 발행 상태를 점과 짧은 단어로 표시한다.

| 상태 | 점 모양 | 텍스트 |
|---|---|---|
| 초안 (`draft`) | `6–7px` 빈 원 (`1.5px solid status-dot`) | `초안` |
| 바뀜 (`changed`) | `6–7px` 채운 원 (`primary` `#E42226`) | `바뀜` |
| 발행됨 (`published`) | `6–7px` 채운 원 (`status-dot` `#A39A99`) | `발행됨` |

**Do**: 점만으로 두지 않고 상태 단어를 함께 쓴다(목록 언어 칸의 보조 점 제외).
**Don't**: 발행됨에 초록색 등 팔레트 밖 임의 색을 섞지 않는다.

---

### LocaleBadge `[미구현 · ui]`

목록의 `언어` 열에 글의 번역 언어 코드와 변경 여부를 압축 표시(`KO● · JA`, `KO · EN +1`).

| 속성 | 값 |
|---|---|
| 타이포 | `12px` 대문자 코드, 구분자 ` · `, 초과 개수는 `+N`, 발행 후 수정된 언어는 뒤에 작은 점 표시 |

**Do**: 3개 초과 언어는 `+N`으로 줄여 열 폭을 안정적으로 유지한다.
**Don't**: 각 언어를 칩으로 감싸 표를 복잡하게 만들지 않는다.

---

### Kbd `[미구현 · shared-ui]`

단축키 키캡(`⌘`, `K`).

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | 높이 `20–22px`, 최소 폭 `20px`, `r6`, `chip` 바탕, `11–12px` |

**Do**: 키 하나당 하나의 `Kbd`로 분리해 나란히 둔다.
**Don't**: `⌘+K`처럼 `+` 기호를 넣어 길게 쓰지 않는다.

---

### DataTable `[미구현 · ui]`

목록 화면의 글·폴더 표.

| 속성 | 값 |
|---|---|
| 행 구성 | 체크박스 · 상태 · 제목(hover/선택 시 우측에 슬러그 `post-12` `muted` 노출) · 태그 · 글쓴이 · 언어 · 수정한 날 · hover 시 우끝 더보기(`…`) |
| 폴더 행 | 체크박스 비움, 제목 열에 `Folder` 아이콘 + 폴더명(굵게) |
| 행 상태 | Rest, Hover (`hover` 바탕 + 슬러그·`…` 표시), Selected (`selected` 바탕 + 체크박스 켜짐) |
| 하단 | `1–16 / 16편` + `25개씩 ∨` 페이지 크기 선택, 필터 적용 시 우측 `필터 N개 · 모두 지우기` |

**Do**: 열 헤더 클릭으로 정렬·필터·열 숨기기 메뉴를 바로 연다.
**Don't**: 모든 행에 슬러그와 `…` 버튼을 상시 노출해 표를 어지럽히지 않는다.

---

### InlineDiff `[미구현 · ui]`

에디터 본문 안에 투영된 AI 수정 제안.

| 속성 | 값 |
|---|---|
| 삭제 텍스트 | `ai-text` 옅은 톤 + 취소선(`line-through`) |
| 제안 텍스트 | 기본 `ink` + 하단 `ai-text` 실선 밑줄 + 끝에 `ai-text` 위첨자 번호(`1`, `2`, `3`) |
| 상태 | 대기, 선택됨(해당 `SuggestionCard` 열림), 수락됨(일반 본문 반영), 버려짐(원문 복원) |

**Do**: 본문 가독성을 해치지 않도록 배경 박스 없이 밑줄·취소선·번호만 사용한다.
**Don't**: 제안 번호 외에 별도 말랑별을 본문 문장 중간에 끼워 넣지 않는다(`radius-scale.png` 규칙).

---

### SummarySuggestionBox `[미구현 · ui]`

우측 `글 설정` 패널의 `요약` 필드 등에 표시되는 인라인 AI 제안 카드.

| 속성 | 값 |
|---|---|
| 구성 | `field` 바탕 `r11`, 상단 `✦ 제안` + 우측 `버리기`(quiet) · `받기`(bold), 하단 제안 요약 문장 |

**Do**: `받기` 클릭 시 즉시 일반 `Textarea` 값으로 반영한다.
**Don't**: 본문 `SuggestionCard`처럼 복잡한 채팅 스레드를 글 설정 안에 중첩하지 않는다.

---

### MediaSlot `[미구현 · ui]`

`글 설정`의 `대표 이미지` 영역.

| 속성 | 값 |
|---|---|
| 구성 | 좌측 16:10 썸네일 미리보기(`r9`) + 우측 세로 버튼(`바꾸기`, `빼기` `secondary` `sm`) |

**Do**: 이미지가 없을 때는 같은 위치에 업로드/선택 빈 슬롯을 보여준다.
**Don't**: 썸네일 비율이 원본 이미지 비율에 따라 패널 레이아웃을 흔들지 않게 고정 비율(`object-fit: cover`)을 쓴다.

---

### Tooltip `[구현됨 · ui]`

`@base-ui/react/tooltip` 기반 짧은 레이블 툴팁(`글 설정`).

| 속성 | 값 |
|---|---|
| 크기 · 모서리 · 색 | 높이 `26px`, `padding: 0 10px`, `r8`, `tooltip-bg` / `tooltip-ink`, `12px 600` |

**Do**: 아이콘 버튼의 이름이나 단축키 안내에만 짧게 쓴다.
**Don't**: 툴팁 안에 링크나 버튼을 넣지 않는다.

---

## Feedback

### Banner `[구현됨 · ui]`

인라인 안내(`저장하지 않은 변경이 있어요`) 및 오류(`저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.`) 배너.

| 속성 | 값 |
|---|---|
| 크기 · 모서리 | 최소 높이 `36px`, `padding: 8px 12px`, `r11`, `13px` |
| 종류 | `info` (`field` 바탕, `role="status"`), `error` (`error` 글자 + `inset 1px error`, `role="alert"`) |

**Do**: 문구는 1~2문장 이내로 유지한다.
**Don't**: 오류가 아닌 일반 안내에 `role="alert"`를 쓰지 않는다.

---

### Toast `[미구현 · ui]`

일시적 완료 피드백(`저장했어요`).

| 속성 | 값 |
|---|---|
| 표면 · 모서리 | L2 (`surface-2`, `border`, `r12`, `shadow-2`), 높이 `40px` *(inferred)*, `13px` |
| 접근성 | `role="status"`, `aria-live="polite"` |

**Do**: 성공 확인처럼 행동이 필요 없는 짧은 피드백에만 쓰고 몇 초 뒤 자동으로 닫는다.
**Don't**: 사용자가 반드시 읽고 고쳐야 하는 저장 실패 오류를 자동 사라지는 토스트로만 알리지 않는다.

---

### EmptyState `[구현됨 · ui]`

항목이 없을 때(`글이 없어요`) 또는 채팅이 비었을 때(`안녕하세요, monti예요` + 빠른 요청 4종).

| 속성 | 값 |
|---|---|
| 목록 빈 상태 | L1 `Card`, 폭 `280px`, 제목(`heading`) + 설명(`label`) + `primary` CTA(`새 글`) |
| 채팅 빈 상태 | 중앙 Monti 마스코트 + 인사 + 하단 빠른 요청 버튼 목록(`✦ 더 짧고 담백하게 다듬기` 등, `surface-0`, `border`, `r11`) |

**Do**: 다음 행동(새 글 쓰기, 빠른 요청)을 바로 누를 수 있게 제공한다.
**Don't**: 빈 화면에 "데이터 없음" 텍스트 한 줄만 덩그러니 두지 않는다.

---

### ProgressBar `[미구현 · shared-ui]`

파일 업로드·일괄 작업 진행률 막대.

| 속성 | 값 |
|---|---|
| 크기 · 색 | 높이 `4px` *(inferred)*, 트랙 `chip` (`r4`), 채움 `primary` |
| 접근성 | `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"` |

**Do**: 확정 진행률을 알 수 있을 때만 쓰고, 알 수 없으면 `Spinner`를 쓴다.
**Don't**: 진행 막대 자체에 장식용 그라데이션이나 줄무늬 애니메이션을 넣지 않는다.

---

### Spinner & ThinkingIndicator `[Spinner 구현됨 · ThinkingIndicator 미구현 · shared-ui/ui]`

- **Spinner**: `14px` 원형 테두리(`1.5px`), `0.8s linear` 회전(버튼 `loading` 및 `불러오는 중` 칩에 사용).
- **ThinkingIndicator**: Monti 다홍 원형 눈 아이콘(`#F53836`) + `생각하는 중`(`13px 600`) — 채팅 패널과 제안 카드 스레드에서 AI 응답 생성 중에 표시.

**Do**: `ThinkingIndicator`가 떠 있는 동안 채팅 입력창의 전송 버튼은 중지(`Square`) 버튼으로 전환한다.
**Don't**: 로딩 중 버튼이 중복 클릭되게 두지 않는다(`disabled` + `aria-busy="true"`).
