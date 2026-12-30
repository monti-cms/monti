# `pages/editor/` 커스텀 블록 (에디터 ↔ 블로그 공유 컴포넌트 · 자동 속성 편집) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 4~5절, [`docs/refactor/render.md`](../../../../refactor/render.md) 2절, [`docs/refactor/blocks.md`](../../../../refactor/blocks.md), [`docs/acceptance/admin/README.md`](../../README.md)를 바탕으로 정한 편집기 커스텀 블록 공유 렌더링 · 삽입 · 편집 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 커스텀 블록 삽입 · 공유 렌더링 · 편집 (`[story]`) | `/` 슬래시 메뉴에서 등록된 커스텀 블록(`holds: "blocks"` · `"text"` · `"nothing"`)을 삽입하고, 사이트의 `RenderComponents`를 그대로 써서 본문에 그리며(`holds: "blocks"`·`"text"`는 컴포넌트 안에서 직접 글 편집, `holds: "nothing"`은 실시간 미리보기), Zod `attrs` 스키마로 자동 생성된 팝오버에서 열거형·문자열·여러 줄 문자열·숫자·불리언 속성을 고쳐 저장하고, `children` 제한 컨테이너(`tabs`, `codeExplorer`)에서는 기본 자식 생성·자식 추가·개별 자식 삭제·전체 삭제를 수행한다 | 자식 전용 블록(`tab` 등)은 루트 `/` 메뉴 숨김, 컴포넌트 미등록 블록 기본 카드 폴백, 사용자 컴포넌트 렌더 예외(`holds: "blocks"`·`"text"`·`"nothing"`)와 비동기(Promise 반환) 컴포넌트 `ErrorBoundary`/폴백 격리(스택 비노출 · `blocks`/`text` 본문 편집 및 속성 편집/지우기 유지), 미등록 블록의 `components` 읽기 전용 렌더링 및 안전한 `media`/`mediaList` 전달(위험 URL 제외), 초기값 무효 필수 속성 블록의 삽입 전 입력 게이트, 필수 속성 검증 실패 시 인라인 오류 및 커밋 차단, `ready` 자식이 없는 제한 컨테이너의 빈 삽입·`+ 추가` 입력 팝오버, 발행본 읽기 전용 시 편집/추가/지우기 컨트롤 숨김, 1회 `되돌리기` 복구 |
| Zod 속성 추출 · 변환 왕복 · 방어 (`[unit]`) | Zod v4 객체 스키마(래퍼 포함)에서 편집 필드 목록·초기 기본 속성·삽입 가능 분류를 추출하고 속성 병합 시 예약·추가 속성을 보존하며, 등록된 커스텀 블록(`holds` 3종 · `children` 제한 · 빈 `children: []`)을 전용 편집 TipTap 노드로 왕복하고 복제·붙여넣기 시 고유 `blockId`를 발급한다 | 내장 13종 블록 덮어쓰기 차단, 중복 커스텀 `type` 뒤 정의 우선, 프로토타입 키(`__proto__`·`constructor`·`toString`) 격리, `children: []` 및 미등록 자식 전용 정의의 `montiRawBlock` 무손실 폴백, 허용되지 않은 자식과 32단계 초과 중첩의 `montiRawBlock` 보존, 삽입 위치 깊이(`baseDepth`) 포함 32단계 초과 및 `def.attrs`·`mediaId`·`mediaIds` 위반 붙여넣기 거절, 정상 붙여넣기/복제 시 원본 ID 보존 및 신규 ID 발급 |

> **공통 계약**:
> - **범위 (1단계)**: 이 문서는 `<MontiAdmin blocks marks components>`로 주입된 커스텀 블록의 편집기 지원(`BodyEditor` · `doc-adapter` · `zod-attrs`)을 다룬다. 커스텀 마크의 서식 툴바 적용/편집과 `monti.blocks.tsx` `withMonti` 자동 연결, `@monti-cms/blocks` 기본 디자인 컴포넌트는 2단계 후속 PR에서 다룬다.
> - **단일 컴포넌트 공유와 폴백**: 사이트가 `<MontiDoc components={components} />`에 넘기는 동일한 `RenderComponents`를 `BlockRenderProps`(`kind: "block"`, `type`, `attrs`, `children`, `block`, 안전한 `isSafeUrl` 통과 `media`/`mediaList`)로 호출한다. `holds: "blocks"` · `"text"`는 단일 `<NodeViewContent />`를 `children`으로 전달하므로 `{children}`을 직접 렌더링하는 동기 React 컴포넌트가 그대로 동작한다. 비동기(Promise 반환) 또는 렌더 예외 컴포넌트는 오류 경계/폴백으로 격리하며, `holds: "blocks"` · `"text"`는 폴백 안에서도 `<NodeViewContent />` 편집 영역을 유지한다.
> - **자식 전용 블록과 제한 컨테이너**: 다른 등록 블록의 `children` 목록에 포함되는 등록 블록(`tabs.children = ["tab"]`의 `tab` 등)은 루트 `/` 슬래시 메뉴에서 숨긴다. 제한 컨테이너는 기존 문서의 빈 `children: []`를 손실 없이 연다. `/`로 새로 삽입할 때는 허용 자식 중 즉시 유효(`ready`)한 첫 자식 타입으로 기본 자식 1건을 함께 생성하고, `ready`인 허용 자식이 없으면 빈 `children: []`로 삽입한다. 컨테이너의 `+ 추가`는 추가할 자식이 `needs-input`이면 입력 팝오버를 먼저 열어 유효한 값으로 삽입하고, `unsupported`이면 `+ 추가`를 숨긴다.
> - **유효 초기값 및 속성 보존**: `/` 선택 시 초기 기본 속성이 `def.attrs.safeParse`를 통과하면 즉시 삽입하고, 자동 편집 가능한 필수 필드가 비어 무효하면 삽입 전 입력 팝오버를 먼저 열어 유효한 값이 갖춰진 뒤에만 본문에 삽입한다(자동 편집 불가능한 필수 중첩 필드가 있는 블록은 `/`에서 제외). 속성을 수정할 때는 `parsed.data` 대신 기존 `attrs`에 변경 키만 병합해 검증·커밋하므로 예약 속성(`mediaId`, `mediaIds`)과 미지원/추가 속성이 유지된다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-CBL-1</code></strong> <code>[story]</code> 슬래시 메뉴에서 블록·텍스트 컨테이너 커스텀 블록을 넣으면 블로그 컴포넌트로 그려지고 안쪽 글과 열거형·문자열·불리언 속성을 편집해 저장한다</summary>

- **전제**: `callout`(`holds: "blocks"`, `attrs`: `tone` 열거형 + `title` 문자열), `collapsible`(`holds: "blocks"`, `attrs`: `title` 문자열 + `defaultOpen` 불리언), `banner`(`holds: "text"`, `attrs`: `badge?` 문자열) 블록 정의 및 각 사이트 `components`가 연결된 초안 편집기가 열려 있다
- **행동**: `/callout`을 넣어 컴포넌트 안쪽 본문에 글을 적고 속성 편집 팝오버에서 `tone`을 `"warning"`, `title`을 입력한다. 이어서 `/banner`를 넣어 인라인 텍스트를 입력하고, `/collapsible`을 넣어 `defaultOpen` 스위치를 켠 뒤 저장하고 `되돌리기`를 확인한다
- **결과**:
  - `ADM-CBL-1.1` `/` 메뉴의 맞춤 블록 묶음에 `callout`, `collapsible`, `banner`가 표시되고 삽입 직후 각 사이트 `components`로 그려진다
  - `ADM-CBL-1.2` `callout` 속성 변경(`tone: "warning"`, `title`), `banner` 인라인 텍스트 입력, `collapsible`의 `defaultOpen: true` 토글이 공유 컴포넌트에 즉시 반영된다
  - `ADM-CBL-1.3` 저장 시 `entries.update` 본문에 `callout`(`attrs: { tone: "warning", title }`, 자식 문단), `banner`(입력한 `content` 텍스트), `collapsible`(`attrs: { defaultOpen: true }`)이 전달된다
  - `ADM-CBL-1.4` 상단 `되돌리기`로 직전 `defaultOpen` 변경이 이전 값으로 돌아간다

</details>

<details>
<summary><strong><code>ADM-CBL-2</code></strong> <code>[story]</code> 자식이 없는 커스텀 블록을 넣으면 블로그 컴포넌트로 실시간 미리보기가 그려지고 속성 편집으로 즉시 갱신된다</summary>

- **전제**: `math`(`holds: "nothing"`, `attrs`: `source` 필수 문자열)와 `metric`(`holds: "nothing"`, `attrs`: `value` 숫자 + `label` 문자열) 블록 정의 및 사이트 `components`가 연결된 초안 편집기가 열려 있다
- **행동**: `/math`와 `/metric`을 각각 삽입하고 속성 편집 팝오버에서 `source`에 여러 줄 수식 문자열, `value`에 숫자 `42`와 `label` 문자열을 입력한 뒤 저장한다
- **결과**:
  - `ADM-CBL-2.1` `math`와 `metric`이 사이트 `components`로 본문에 실시간 미리보기로 그려진다
  - `ADM-CBL-2.2` 속성 입력 즉시 미리보기 출력이 새 `source`와 숫자 `42`로 갱신된다
  - `ADM-CBL-2.3` 저장 시 `entries.update` 본문에 `math`(`attrs.source`)와 `metric`(`attrs.value === 42` 숫자 타입)이 전달된다

</details>

<details>
<summary><strong><code>ADM-CBL-3</code></strong> <code>[story]</code> 허용 자식이 정해진 컨테이너 커스텀 블록은 자식 전용 블록을 루트 슬래시 메뉴에서 숨기고, 기본 자식과 함께 삽입되어 자식을 추가·편집·개별 삭제·전체 삭제한다</summary>

- **전제**: `tabs`(`holds: "blocks"`, `children: ["tab"]`, `attrs`: `defaultValue?`) · `tab`(`holds: "blocks"`, `attrs`: `label`)과 `codeExplorer`(`holds: "blocks"`, `children: ["codeBlock"]`, `attrs`: `open?`) 정의 및 사이트 `components`가 연결된 초안 편집기가 열려 있다
- **행동**: 루트 빈 줄에서 `/` 메뉴를 확인한 뒤 `tabs`를 삽입해 `+ 추가`로 `tab`을 2개로 늘려 각각의 `label`과 안쪽 문단을 편집하고 첫 `tab`을 개별 삭제한다. 이어서 `/codeExplorer`를 삽입해 기본 `codeBlock` 자식에 코드를 입력해 저장한 뒤, `tabs` 전체를 `지우기`로 삭제하고 `되돌리기`로 복구한다
- **결과**:
  - `ADM-CBL-3.1` 루트 `/` 메뉴에 `tabs`와 `codeExplorer`는 표시되지만 자식 전용 블록 `tab`은 표시되지 않는다
  - `ADM-CBL-3.2` `tabs` 삽입 직후 기본 `tab` 1개가 생성되고 `+ 추가`로 2개가 되며, 첫 `tab`을 개별 삭제하면 두 번째 `tab`만 남는다
  - `ADM-CBL-3.3` `/codeExplorer` 삽입 직후 기본 `codeBlock` 자식이 생성되고, 저장 시 `entries.update` 본문에 남은 `tab`을 가진 `tabs`와 입력한 코드가 담긴 `codeExplorer`가 전달된다
  - `ADM-CBL-3.4` `tabs` 전체 `지우기` 후 `되돌리기` 1회로 `tabs`와 그 자식 내용이 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-CBL-4</code></strong> <code>[story]</code> 컴포넌트 미등록 블록, 렌더 예외·비동기 컴포넌트, 미등록 원형 블록과 미디어 참조 블록이 안전하게 격리·폴백되어 본문 편집을 유지한다</summary>

- **전제**: ① `components`에 등록되지 않은 `callout`(`holds: "blocks"`), ② 렌더 예외를 던지는 컨테이너 `brokenBox`(`holds: "blocks"`), 텍스트 `brokenLine`(`holds: "text"`), 원자 `brokenLeaf`(`holds: "nothing"`), ③ Promise를 반환하는 비동기 컴포넌트 `asyncBox`(`holds: "blocks"`), ④ 안전한 이미지 `mediaId`와 `[안전 미디어, 위험 URL(javascript:alert(1)) 미디어]` `mediaIds`를 함께 가진 `mediaCard`(`holds: "nothing"`), ⑤ `blocks`에는 없지만 `components`에만 등록된 미등록 블록 `legacyBanner`가 본문에 들어 있는 초안 편집기가 열려 있다
- **행동**: 각 블록의 렌더링을 확인한 뒤, `callout`·`brokenBox`·`brokenLine`·`asyncBox` 안쪽 글을 수정하고 `brokenLeaf`의 속성 편집·`지우기`가 동작하는지 확인한다
- **결과**:
  - `ADM-CBL-4.1` `components`에 없는 `callout`은 블록 타입과 편집 영역이 담긴 기본 폴백 카드로 그려지고 안쪽 글과 속성을 편집할 수 있다
  - `ADM-CBL-4.2` 렌더 예외를 던지는 `brokenBox`·`brokenLine`·`brokenLeaf`와 비동기 `asyncBox`는 오류 경계/폴백 안에 한국어 대체 안내만 표시하고(스택 트레이스 비노출), `brokenBox`·`brokenLine`·`asyncBox` 안쪽 본문 편집과 `brokenLeaf`의 속성 편집·`지우기`가 정상 동작한다
  - `ADM-CBL-4.3` `mediaCard`에는 안전한 `media`와 안전 항목만 걸러진 `mediaList`가 전달되어 위험 URL은 노출되지 않으며, 미등록 `legacyBanner`는 `components.legacyBanner`로 읽기 전용 표시된다

</details>

<details>
<summary><strong><code>ADM-CBL-5</code></strong> <code>[story]</code> 초기값이 유효하지 않은 필수 속성 블록은 슬래시 메뉴에서 선택할 때 유효한 값을 입력한 뒤에만 본문에 삽입된다</summary>

- **전제**: `title: z.string().min(1)` 필수 속성을 가진 `badge`(`holds: "nothing"`) 정의와 사이트 `components.badge`가 연결된 초안 편집기가 열려 있다
- **행동**: 빈 줄에 `/badge`를 선택해 초기 입력 팝오버에서 빈 값으로 제출을 시도한 뒤, 유효한 제목을 입력해 확정한다
- **결과**:
  - `ADM-CBL-5.1` 유효한 값을 입력해 확정하기 전까지는 본문에 `badge` 블록이 삽입되지 않고, 빈 값 제출 시 검증 오류가 표시된다
  - `ADM-CBL-5.2` 유효한 제목을 입력해 확정하면 `badge` 블록이 사이트 `components.badge`로 본문에 삽입된다

</details>

<details>
<summary><strong><code>ADM-CBL-6</code></strong> <code>[story]</code> 이미 삽입된 커스텀 블록의 필수 속성을 잘못된 값으로 바꾸면 인라인 검증 오류를 표시하고 기존 유효 값을 유지한다</summary>

- **전제**: `title: "유효 제목"`이 채워진 `badge`(`holds: "nothing"`, `attrs: { title: z.string().min(1) }`) 블록이 본문에 들어 있는 초안 편집기가 열려 있다
- **행동**: `badge`의 속성 편집 팝오버를 열어 `title`을 빈 문자열로 지우고 적용을 시도한다
- **결과**:
  - `ADM-CBL-6.1` 팝오버 안에 인라인 검증 오류가 표시된다
  - `ADM-CBL-6.2` 본문의 `badge`는 기존 `"유효 제목"`을 그대로 유지하고 잘못된 빈 문자열이 커밋되지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-7</code></strong> <code>[story]</code> 즉시 유효한 자식이 없는 제한 컨테이너는 빈 컨테이너로 삽입되고 추가 버튼에서 입력 팝오버를 거쳐 자식을 추가한다</summary>

- **전제**: `strictGroup`(`holds: "blocks"`, `children: ["strictItem"]`)과 `strictItem`(`holds: "blocks"`, `attrs: { label: z.string().min(1) }`) 정의 및 사이트 `components`가 연결된 초안 편집기가 열려 있다
- **행동**: `/strictGroup`을 삽입한 뒤 컨테이너의 `+ 추가`를 눌러 `strictItem` 입력 팝오버에서 빈 값 거절을 확인하고 유효한 `label`을 입력해 확정한다
- **결과**:
  - `ADM-CBL-7.1` `/strictGroup`은 `ready` 자식이 없으므로 빈 컨테이너로 삽입된다
  - `ADM-CBL-7.2` `+ 추가`의 입력 팝오버에서 유효한 `label`을 입력해 확정하면 해당 `strictItem` 자식이 컨테이너 안에 추가된다

</details>

<details>
<summary><strong><code>ADM-CBL-8</code></strong> <code>[story]</code> 발행본 읽기 전용 보기에서는 발행본의 커스텀 블록이 사이트 공유 컴포넌트로 그려지고 쓰기 컨트롤이 모두 숨겨진다</summary>

- **전제**: 발행본 본문에 `callout`(`holds: "blocks"`)과 `tabs`+`tab`(`children` 제한 컨테이너)이 들어 있는 `바뀜` 상태의 글과 `callout`·`tabs`·`tab` 사이트 `components`가 연결된 편집기가 열려 있다
- **행동**: 상단 메뉴에서 `발행본 보기`로 전환해 커스텀 블록 표시와 컨트롤 노출 여부를 확인한다
- **결과**:
  - `ADM-CBL-8.1` 발행본 보기의 `callout`과 `tabs`·`tab`이 전달한 사이트 `components`로 그려진다
  - `ADM-CBL-8.2` 커스텀 블록의 속성 편집·`+ 추가`·`지우기` 버튼이 모두 표시되지 않는다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-CBL-9</code></strong> <code>[unit]</code> Zod 속성 스키마에서 편집 폼 필드·초기 기본 속성·삽입 가능 여부를 추출한다</summary>

- **전제**: ① `z.object` 안에 `enum`, `boolean`, `number`, `string`, `optional`, `default`, `nullable`, `readonly`, `.refine()` 래퍼, 미지원 선택 중첩 `z.object` 필드가 섞인 스키마, ② `holds: "nothing"`의 단일 `source` 문자열 스키마(`math`), ③ `title: z.string().min(1)` 필수 스키마(`badge`), ④ 필수 중첩 객체 필드를 가진 스키마(`complex`)가 있다
- **행동**: 각 스키마에 속성 필드 추출·초기 삽입 분류 함수를 호출한다
- **결과**:
  - `ADM-CBL-9.1` `enum`·`boolean`·`number`·`string` 필드가 각각의 종류·선택지·필수 여부로 추출되고, `math.source`는 `multiline: true`로 표시되며, `.refine()` 래퍼 내부 필드 추출과 미지원 중첩 필드 건너뛰기가 예외 없이 동작한다
  - `ADM-CBL-9.2` 초기 삽입 분류가 `math`는 즉시 삽입 가능(`ready`), `badge`는 삽입 전 입력 필요(`needs-input`), 필수 중첩 객체를 가진 `complex`는 자동 삽입 불가(`unsupported`)로 구분되고 선택 필드는 초기 속성에서 생략된다

</details>

<details>
<summary><strong><code>ADM-CBL-10</code></strong> <code>[unit]</code> 커스텀 블록 속성을 수정·병합해 검증할 때 예약 속성과 미지원·추가 속성을 손실 없이 보존한다</summary>

- **전제**: `callout` 정의와 예약 속성 `mediaId`·`mediaIds` 및 미지원 추가 속성 `meta`가 이미 들어 있는 `callout` 속성 객체가 있다
- **행동**: `title`을 새 값으로 수정해 병합·검증 함수를 호출한다
- **결과**:
  - `ADM-CBL-10.1` 검증에 성공하고 변경된 `title`이 반영된다
  - `ADM-CBL-10.2` 기존 `mediaId`, `mediaIds`, 추가 속성 `meta`가 결과 객체에 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-CBL-11</code></strong> <code>[unit]</code> 등록된 커스텀 블록이 전용 편집 노드로 <code>docToTiptap</code>과 <code>tiptapToDoc</code>을 손실 없이 왕복한다</summary>

- **전제**: `holds: "blocks"`(`callout` — 예약 `mediaId`·추가 속성 포함, `collapsible` `defaultOpen: false`, `tabs`+`tab`, 빈 `children: []`의 `tabs`, `codeExplorer`+`codeBlock`), `holds: "text"`(`banner`), `holds: "nothing"`(`math`)이 모두 담긴 `Doc`과 블록 정의 목록이 있다
- **행동**: 블록 정의 목록을 넘겨 `docToTiptap` → `tiptapToDoc`을 실행한다
- **결과**:
  - `ADM-CBL-11.1` `docToTiptap`이 등록된 모든 커스텀 블록을 `montiRawBlock`이 아닌 전용 커스텀 편집 노드로 변환하고, 빈 `children: []`의 `tabs`에 가짜 자식을 덧붙이지 않는다
  - `ADM-CBL-11.2` `tiptapToDoc` 왕복 후 모든 커스텀 블록의 `id`, `type`, `attrs`(`defaultOpen: false`, 예약 `mediaId`, 추가 속성 포함), `content`, `children`이 원래 문서와 일치한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-CBL-12</code></strong> <code>[unit]</code> 내장 블록 충돌, 중복 정의, 프로토타입 키, 빈·미등록 자식 제한 정의, 허용되지 않은 자식과 32단계 초과 중첩을 안전하게 걸러 원형을 보존한다</summary>

- **전제**: ① 내장 블록(`paragraph`, `image`)과 같은 이름의 정의, 중복 커스텀 `type` 2건, 프로토타입 키(`__proto__`, `constructor`, `toString`)·빈 문자열·공백 포함 `type` 정의, `children: []` 정의와 미등록 자식만 허용하는 정의(`children: ["unknownChild"]`), ② `children: []` 정의 블록, `children: ["unknownChild"]` 정의 블록, 허용되지 않은 `paragraph` 자식이 든 `tabs` 블록, 33단계 중첩 커스텀 블록이 담긴 문서가 있다
- **행동**: 커스텀 블록 정규화 함수와 `docToTiptap` → `tiptapToDoc` 왕복을 실행한다
- **결과**:
  - `ADM-CBL-12.1` 내장 13종·빈 문자열·공백 포함·프로토타입 키·`children: []`·미등록 자식 전용 정의는 커스텀 편집 노드로 등록되지 않고, 중복 커스텀 `type`은 뒤 정의가 채택된다
  - `ADM-CBL-12.2` `children: []` 정의 블록, `children: ["unknownChild"]` 정의 블록, 허용되지 않은 자식이 든 `tabs`, 32단계를 넘는 중첩 블록은 모두 `montiRawBlock`으로 안전하게 폴백해 왕복 후 원래 데이터가 유실되지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-13</code></strong> <code>[unit]</code> 커스텀 블록 붙여넣기 검증은 삽입 위치 깊이를 합산한 32단계 초과와 속성·예약 미디어 위반을 거절한다</summary>

- **전제**: ① 20단계 깊이 커스텀 블록 조각과 현재 삽입 깊이 `baseDepth = 15`, ② `def.attrs` 위반, 잘못된 `mediaId`, 잘못된 `mediaIds`를 각각 가진 붙여넣기 커스텀 블록 3건, ③ 깊이·속성·예약 미디어가 모두 유효한 커스텀 블록 1건이 있다
- **행동**: 등록 블록 정의와 `baseDepth`를 넘겨 각 조각에 붙여넣기 검증 함수를 실행한다
- **결과**:
  - `ADM-CBL-13.1` 삽입 위치 깊이(`15`)와 합산해 32단계를 넘는 조각(`20`단계)과 `def.attrs`·`mediaId`·`mediaIds` 위반 3건은 모두 거절된다
  - `ADM-CBL-13.2` 유효한 커스텀 블록 1건은 통과한다

</details>

<details>
<summary><strong><code>ADM-CBL-14</code></strong> <code>[unit]</code> 정상 커스텀 블록 붙여넣기·복제 시 원본 id를 유지하고 새 커스텀 블록과 중첩 자식에 겹치지 않는 고유 id를 부여한다</summary>

- **전제**: 중첩 커스텀 자식(`tabs` 안 `tab`)을 가진 커스텀 블록이 이미 들어 있는 편집기 문서 상태가 있다
- **행동**: 해당 커스텀 블록과 중첩 자식을 문서 안에 복제·붙여넣기한 뒤 고유 ID 부여 확장을 실행한다
- **결과**:
  - `ADM-CBL-14.1` 원본 커스텀 블록과 원본 중첩 자식의 `id`가 원래 값 그대로 유지된다
  - `ADM-CBL-14.2` 새로 삽입된 커스텀 블록과 그 중첩 자식에는 원본 및 서로와 겹치지 않는 비어 있지 않은 새 문자열 `id`가 부여된다

</details>
