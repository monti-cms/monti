# Monti 디자인 가이드라인 — 접근성 · Do's / Don'ts

> 토큰 값은 [design.md](design.md), 개별 컴포넌트 스펙은 [design-components.md](design-components.md)를 본다.

---

## Accessibility

### 대비 요구사항 (`check-contrast.ts` 자동 검증 기준)

| 대상 | 최소 대비비 | 검증 범위 |
|---|---|---|
| 본문·라벨·AI 글자·오류 글자 (`ink`, `label`, `ai-text`, `error`) | **4.5:1** (WCAG AA) | 라이트 및 다크 L0·L1·L2의 바탕 + `field`·`button`·`chip` 위 전체 조합 |
| 입력칸 placeholder (`muted` on `field`) | **3.0:1** | 라이트 및 다크 L0·L1·L2 |
| 주요 버튼 위 글자·아이콘 (`on-primary` on `primary`) | **4.0:1** | 라이트 및 다크 |
| 다크 채움 컨트롤 vs 표면 (`field`/`button`/`chip` vs `surface-0/1/2`) | **1.35:1** | 다크 L0·L1·L2 (테두리 없는 채운 면 식별 최소선) |

### 클릭 · 터치 영역

- 모든 박스형 컨트롤은 지정된 4단계 높이(`24`, `28`, `32`, `36px`)만 사용한다.
- 아이콘 단독 버튼(`iconOnly`)은 높이·너비가 같은 정사각형(`24/28/32/36px`)으로 만든다.
- 텍스트 버튼·탭·칩 닫기 버튼 등 보조 인터랙션 요소도 최소 `24px` 이상의 클릭 영역을 확보한다.

### 키보드 내비게이션

| 키 | 동작 |
|---|---|
| `Tab` / `Shift + Tab` | 포커스 가능한 컨트롤 순차 이동 (`:focus-visible` 고리 표시) |
| `Enter` / `Space` | 버튼 실행, 체크박스·스위치 토글, 메뉴·선택칸 열기 |
| `ArrowUp` / `ArrowDown` | 메뉴·선택 목록·라디오 그룹 항목 이동, 제안 카드 `1/3` 순회 |
| `ArrowLeft` / `ArrowRight` | 탭 목록, 세그먼트 컨트롤 항목 이동 |
| `Escape` | 열린 메뉴·선택 목록·팝오버·대화상자·제안 카드 닫기 |
| `⌘K` / `Ctrl+K` | 빠른 검색/명령 열기 *(inferred)* |

### 보조 기술 (Screen Reader & Semantic HTML)

- 모든 인터랙티브 프리미티브는 `@base-ui/react`를 직접 래핑해 ARIA 역할·상태(`aria-checked`, `aria-expanded`, `aria-selected`, `aria-invalid`, `role="switch"`)를 위임한다.
- 아이콘만 있는 버튼(`iconOnly`)과 칩 닫기 버튼은 반드시 `aria-label`을 제공한다. 장식용 Lucide 아이콘과 `AiMark`는 `aria-hidden="true"`를 단다.
- 오류 알림(`Banner tone="error"`, `Field error`)은 `role="alert"`, 일반 상태 안내(`Banner tone="info"`, 토스트)는 `role="status"`로 알린다.
- **색만으로 상태를 알리지 않는다**:
  - AI가 바꾼 칩·체크박스·스위치는 반드시 `AiMark`(말랑별)를 동반한다.
  - 오류 입력칸은 붉은 테두리뿐 아니라 오류 문구(`Field error`)를 함께 표시한다.
  - 로딩 버튼은 텍스트·스피너와 함께 `aria-busy="true"` 및 `disabled`를 건다.

---

## Gestures & Pointer

| 입력 | 용도 |
|---|---|
| Click / Tap | 버튼 실행, 메뉴·팝오버 열기, 목록 행 열기, 본문 제안 번호 클릭으로 제안 카드 열기 |
| Hover | 모든 클릭 요소의 배경/색상 변화, 목록 행 슬러그·더보기(`…`) 노출 |
| Keyboard Focus | `:focus-visible` 고리로 포커스 위치 표시 (마우스 클릭 시 불필요한 고리 억제) |
| Scroll | 사이드바·채팅 스레드·제안 카드 스레드·글 설정 패널 내부 독립 스크롤 |
| Drag | 에디터 블록 순서 변경, 파일/이미지 업로드 드롭 *(inferred)* |

---

## Content Design

- **한국어 기본 문체**: 짧고 자연스러운 한국어를 쓴다. 불필요한 외래어·개발자 용어를 피한다.
  - 예: `버리기` / `받기` (Reject / Accept 대신), `글 설정` (Metadata 대신), `주소` (Slug 대신), `고르기 풀기` (Clear selection 대신), `저장하고 적용`, `이 본으로 되돌리기`.
- **레이블 길이**: 버튼은 1~3어절(예: `발행하기`, `새 글`, `휴지통으로`), 탭은 1어절(`사이트`, `언어`, `컬렉션`, `관리자`). 마침표를 찍지 않는다.
- **오류·도움말 문구**: 한 문장으로 이유와 허용 규칙을 바로 말한다(예: `주소는 영문 소문자와 숫자, 하이픈만 쓸 수 있어요`, `저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.`).
- **빈 상태 문구**: 제목(`글이 없어요`) + 짧은 안내(`새 글을 쓰면 여기에 모여요.`) + 바로 행동할 CTA(`새 글`).

---

## Do's and Don'ts

### Color
- **Do** 한 화면에서 가장 중요한 단일 행동에만 `primary`(#E42226) 채움 버튼을 쓴다.
- **Do** 다크 모드에서 카드(L1)나 떠 있는 면(L2)을 만들 때 반드시 `data-monti-level`을 선언해 내부 입력칸·버튼 명도가 자동 승격되게 한다.
- **Don't** CSS에 hex 색상을 직접 하드코딩하지 않는다. 항상 `--monti-*` 시맨틱 토큰을 쓴다.
- **Don't** `danger` 버튼에 `primary` 채움을 쓰지 않는다. `danger`는 `error` 테두리 + 투명 바탕 + 옅은 `error` hover 틴트로 구분한다.
- **Don't** 배경 흐림(`backdrop-filter: blur`)이나 반투명 유리 효과를 쓰지 않는다.

### Shape
- **Do** 버튼·입력칸·메뉴·카드는 높이에 맞는 둥근 사각형 토큰과 동심원 중첩 규칙(`안쪽 반지름 = 바깥 - 여백`)을 지킨다.
- **Do** `Radio`는 원형(`50%`), `Switch`는 둥근 트랙(`9999px`)과 원형 썸을 사용해 `Checkbox`(둥근 사각형)와 즉시 구분되게 한다.
- **Don't** 일반 버튼이나 입력칸을 알약(pill) 모양으로 만들지 않는다.

### Elevation
- **Do** 깊이 3단계(0 페이지, 1 카드·사이드바, 2 떠 있는 면)만 사용한다.
- **Don't** L1 패널 안에 또 다른 그림자 달린 L1 카드를 겹치지 않는다. 내부 구획은 채움(`field`)이나 구분선(`divider`)으로 나눈다.

### Interaction
- **Do** 모든 클릭 가능한 요소(특히 `danger` 버튼, 아이콘 버튼, 목록 행, 칩 닫기)에 명확한 `:hover` 피드백을 둔다.
- **Do** `iconOnly` 버튼은 크기·패딩만 조정하고, 색과 hover는 해당 `variant`(`primary`/`secondary`/`quiet`/`danger`) 규칙을 그대로 따르게 한다.
- **Do** Base UI의 `Select.Icon`, `Checkbox.Indicator` 등 아이콘 래퍼는 반드시 `display: inline-flex; align-items: center; justify-content: center`로 수직·수평 정중앙을 맞춘다.
- **Don't** 클릭할 수 없는 텍스트나 장식 요소에 `cursor: pointer`를 주지 않는다.

### Layout
- **Do** 목록 하단에 일괄 작업 막대(`BulkActionBar`)가 뜰 때 마지막 행이 가리지 않도록 충분한 하단 스크롤 여백을 둔다.
- **Do** 에디터 본문 영역은 글쓰기 가독성을 최우선으로 충분한 좌우 여백과 줄간격을 유지한다.
- **Don't** 좁은 패널 안에 입력칸 라벨과 값을 한 줄로 억지로 구겨 넣지 않는다.

### Typography
- **Do** 긴 사이트 이름이나 제목도 입력칸 안에서 임의로 말줄임(`ellipsis`)하지 않고 자연스럽게 이어지거나 스크롤되게 둔다.
- **Do** 코드·슬러그·단축키는 `font-mono`, 숫자 카운트·날짜는 정렬이 흔들리지 않게 `tabular-nums`를 적용한다.
- **Don't** 한국어 본문·라벨 크기를 `12px` 미만으로 줄이지 않는다.

### Motion
- **Do** `prefers-reduced-motion: reduce`에서 전환 애니메이션을 끄거나(스위치) 속도를 늦춘다(스피너).
- **Don't** 페이지 전환이나 모달에 과한 바운스·스프링 애니메이션을 넣지 않는다.

### Components & Implementation
- **Do** `@base-ui/react` 프리미티브를 래핑하고 `packages/ui` 안에서 `src/components/ui`(원자 부품) → `src/primitives`(Monti 기초) → `src/patterns`(조합 부품)로 계층 분리한다.
- **Do** Tailwind v4 유틸리티는 반드시 `monti:` 접두사와 `theme.css`에 노출된 Monti 토큰만 쓴다(`monti:bg-surface-1`, `monti:rounded-card`, `monti:gap-8`).
- **Do** 외부 테마 커스텀은 `:root` / `[data-theme="dark"]`의 `--monti-*` CSS 변수 덮어쓰기로만 허용한다.
- **Do** 새 컴포넌트를 만들거나 수정할 때마다 Storybook 스토리를 함께 작성하고, `storybook-addon-pseudo-states`로 `hover`·`focus` 상태를 육안 검수한다.
- **Don't** 어떤 공개 컴포넌트에도 `className`이나 `style` prop을 노출하지 않는다(외부에서 컴포넌트 스타일을 임의 수정하는 경로 원천 차단).
- **Don't** Tailwind 임의값(`monti:bg-[#fff]`, `monti:p-[13px]`)이나 기본 팔레트(`bg-red-500`)를 쓰지 않는다.
- **Don't** shadcn/ui나 외부 스타일 프레임워크를 섞어 `--monti-*` 토큰 체계를 우회하지 않는다.
- **Don't** 아이콘은 `lucide-react` 외의 다른 아이콘 패키지나 임의 SVG를 섞지 않는다(Monti 마스코트·말랑별 제외).
