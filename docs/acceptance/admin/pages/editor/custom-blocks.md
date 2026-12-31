# `pages/editor/` 커스텀 블록 (에디터 ↔ 블로그 공유 컴포넌트 · 자동 속성 편집) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 4~5절, [`docs/refactor/render.md`](../../../../refactor/render.md) 2절, [`docs/refactor/blocks.md`](../../../../refactor/blocks.md), [`docs/acceptance/admin/README.md`](../../README.md)를 바탕으로 정한 편집기 커스텀 블록 공유 렌더링 · 삽입 · 편집 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 커스텀 블록 · 마크 삽입 · 공유 렌더링 · 에디터 오버라이드 (`[story]`) | `/` 슬래시 메뉴에서 등록된 커스텀 블록(`holds: "blocks"` · `"text"` · `"nothing"`)을 삽입하고, 사이트의 `RenderComponents` 또는 공개 `editorComponents`(`setAttrs`·`childAt`·`focusChild`·`setChildAttrs`·`removeChild`·`addChild`(내장 `codeBlock` 자식 포함)·`remove`·`selectOuter`·`readOnly`)로 본문에 그리며, Zod `attrs` 팝오버로 속성을 고쳐 저장하고, `children` 제한 컨테이너(`tabs`, `codeExplorer`)에서 자식 추가·편집·삭제를 수행한다. 등록된 커스텀 마크(`marks`)는 서식 툴바에서 토글하거나 Zod 팝오버로 적용·수정·해제하고 본문 안에서 사이트 `components[mark.type]`으로 그린다 | 자식 전용 블록 루트 `/` 숨김, 컴포넌트 미등록 기본 카드/평문 폴백, `components`·`editorComponents`·마크 컴포넌트 렌더 예외 및 비동기(Promise) `SiteFrame` 격리(스택 비노출 · 편집 유지), 안전한 `media`/`mediaList` 전달(위험 URL 제외), 초기값 무효 필수 속성 삽입 전 입력 게이트, 블록·마크 필수 속성 검증 실패 시 인라인 오류·첫 오류 필드 초점 및 커밋 차단, 내장 `codeBlock` 자식의 저장 불가 값·프로토타입 키·비문자열 `language`·최대 깊이 초과·무효 부모 패치 거절(`false`), 발행본 읽기 전용 시 쓰기 컨트롤 숨김 및 `editorComponents` 쓰기 무효화, 1회 `되돌리기` 복구 |
| Zod 추출 · 변환 왕복 · 번역 단위 · 방어 (`[unit]`) | Zod v4 객체 스키마에서 블록·마크 편집 필드·초기 기본 속성·삽입 가능 분류를 추출하고 속성 병합 시 예약·추가 속성을 보존하며, 등록된 커스텀 블록과 마크를 전용 TipTap 노드·마크로 왕복하고 복제·붙여넣기 시 고유 `blockId`를 발급한다. 번역 골격과 연결 가능 단위 계산(`buildTranslationSkeleton`·`linkableUnitIds`)에서 등록된 `holds: "blocks"` 커스텀 블록을 코어와 동일한 컨테이너로 다룬다 | 내장 블록 13종·마크 8종 덮어쓰기 차단, 중복 `type` 뒤 정의 우선, 프로토타입 키 격리, `children: []`·미등록 자식 전용 정의 및 허용되지 않은 자식·32단계 초과 중첩의 `montiRawBlock` 보존, `unsupported` 필수 중첩 마크 툴바 제외 및 기존 마크 보존, 삽입 깊이(`baseDepth`) 포함 32단계 초과 및 `def.attrs`·`mediaId`·`mediaIds` 위반 붙여넣기 거절 |

> **공통 계약**:
> - **범위 (1단계 + 2A단계 + 3B-1 코드 편집기 호스트 계약)**: 이 문서는 `<MontiAdmin blocks marks components editorComponents editorMarks codeEditor>`로 주입된 커스텀 블록·커스텀 마크·내장 `codeBlock` 호스트 확장(`BodyEditor` · `FormattingToolbar` · `doc-adapter` · `inline-adapter` · `zod-attrs` · `translation-skeleton`)을 다룬다. `@monti-cms/blocks` 기본 React 디자인 컴포넌트와 GUI 코드 편집기는 `docs/acceptance/blocks/`에서 다룬다.
> - **단일 컴포넌트 공유 · 공개 에디터 뷰 오버라이드 · 폴백**: 사이트가 `<MontiDoc components={components} />`에 넘기는 동일한 `RenderComponents`를 블록(`BlockRenderProps`)과 마크(`MarkRenderProps`)에 그대로 호출한다. 특수 블록은 공개 `editorComponents[type]`(`EditorBlockViewProps`: `attrs`, `setAttrs`, `children`, `block`, `media`, `mediaList`, `readOnly`, `selected`, `addChild`, `remove`, `selectOuter`)으로 에디터 화면만 투명하게 덮어쓸 수 있다. 비동기(Promise 반환) 또는 렌더 예외 컴포넌트는 `SiteFrame`으로 격리하며 블록은 `BlockFallbackCard` 안에서 `<NodeViewContent />`를, 마크는 평문 `<MarkViewContent />`를 유지한다.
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

<details>
<summary><strong><code>ADM-CBL-15</code></strong> <code>[story]</code> 공개 <code>editorComponents</code>를 넘긴 블록은 에디터 전용 뷰로 그려지고 <code>setAttrs</code>·<code>addChild</code>·<code>remove</code>·<code>selectOuter</code>로 직접 편집·저장·되돌리기된다</summary>

- **전제**: `tabs`(`holds: "blocks"`, `children: ["tab"]`, `attrs`: `defaultValue?`) · `tab`(`holds: "blocks"`, `attrs`: `label: z.string().min(1)`) 정의, 블로그 `components`, 그리고 `tabs`용(`setAttrs`·`addChild`·`remove` 버튼 표시)과 `tab`용(`setAttrs`·`selectOuter` 버튼 표시) `editorComponents`가 연결된 초안 편집기가 열려 있고 본문의 `tabs` 블록에 예약 속성 `mediaId`와 추가 속성 `meta: "keep"`이 들어 있다
- **행동**: ① `tabs`에서 `setAttrs`로 `defaultValue`를 유효한 값으로 바꾸고, ② 중첩 `tab`에서 잘못된 빈 `label` 패치로 `setAttrs`를 호출해 반환값 `false`를 확인하며, ③ `tabs`의 `addChild`로 자식 추가, `tab`의 `selectOuter`로 바깥 `tabs` 선택을 확인하고 저장한다. 이어서 ④ `tabs`의 `remove`로 삭제하고 `되돌리기`로 복구한다
- **결과**:
  - `ADM-CBL-15.1` 초안에서 `tabs`·`tab`이 블로그 `components` 대신 `editorComponents`로 그려지고, 유효한 `setAttrs`는 기존 예약 `mediaId`와 추가 `meta`를 보존한 채 저장 요청(`entries.update`)에 반영되며 잘못된 `setAttrs`는 `false`를 반환하고 문서를 바꾸지 않는다
  - `ADM-CBL-15.2` `addChild`로 자식이 추가되고 `selectOuter`로 바깥 `tabs`가 선택된다
  - `ADM-CBL-15.3` `remove` 호출로 `tabs`가 삭제되고 `되돌리기` 1회로 복구된다

</details>

<details>
<summary><strong><code>ADM-CBL-16</code></strong> <code>[story]</code> 발행본 읽기 전용 보기에서는 <code>editorComponents</code>가 <code>readOnly: true</code>로 그려지고 쓰기 동작이 모두 무효화된다</summary>

- **전제**: 발행본 본문에 `tabs`+`tab`이 들어 있는 `바뀜` 상태 글과 `tabs`·`tab`용 `editorComponents`가 연결된 편집기가 열려 있다
- **행동**: `발행본 보기`로 전환해 `editorComponents`가 받은 `readOnly`·`addChild` 상태와 `setAttrs`·`remove` 호출 결과를 확인한다
- **결과**:
  - `ADM-CBL-16.1` `editorComponents`가 `readOnly: true`와 `addChild: undefined`를 받는다
  - `ADM-CBL-16.2` `setAttrs`는 `false`를 반환하고 `remove` 호출 후에도 발행본 본문이 바뀌지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-17</code></strong> <code>[story]</code> <code>editorComponents</code>가 렌더 예외를 던지거나 비동기 Promise를 반환해도 폴백 카드로 격리되어 본문 편집과 속성 편집·지우기가 유지된다</summary>

- **전제**: 렌더 예외를 던지는 `brokenEditor`(`holds: "blocks"`, `attrs`: `title?`)와 Promise를 반환하는 `asyncEditor`(`holds: "blocks"`)가 `editorComponents`에 등록되고, 두 블록이 본문에 들어 있는 초안 편집기가 열려 있다
- **행동**: 두 블록의 폴백 표시를 확인하고 각 안쪽 문단에 글을 입력하며 `brokenEditor`의 속성을 수정해 저장한 뒤, `brokenEditor`를 `지우기`로 삭제한다
- **결과**:
  - `ADM-CBL-17.1` 두 블록 모두 `BlockFallbackCard` 안에 한국어 대체 안내만 표시하고 스택 트레이스를 노출하지 않으며 `asyncEditor`에서 Promise 관련 콘솔 오류가 발생하지 않는다
  - `ADM-CBL-17.2` 두 블록 안쪽 본문 편집과 `brokenEditor` 속성 수정이 정상 저장된다
  - `ADM-CBL-17.3` `brokenEditor`를 `지우기`로 삭제하면 본문에서 제거된다

</details>

<details>
<summary><strong><code>ADM-CBL-18</code></strong> <code>[story]</code> 등록된 커스텀 마크를 서식 툴바에서 토글하거나 Zod 속성 팝오버로 적용·수정·해제하면 본문에 사이트 컴포넌트로 그려지고 저장·되돌리기·서식 지우기가 동작한다</summary>

- **전제**: 속성 없는 `highlight` 마크, `color` 마크(`color`·`background` 열거형 + 둘 중 하나 필수 `.refine()`), `tooltip` 마크(`text: z.string().min(1)`) 정의와 각 사이트 `components`가 연결된 `바뀜` 상태 글(초안에 일반 링크 문단 포함, 발행본에 `color` 마크 포함)이 편집기에 열려 있다
- **행동**: 초안에서 ① 글자를 선택해 `highlight` 토글, `color`(`color: "red"` 적용 → 같은 위치에서 `background: "yellow"` 추가 수정 — 중복 마크 없이 교체), `tooltip`(`text` 적용)을 적용해 저장하고, ② `tooltip` 제거 후 `되돌리기` 1회 복구를 확인하며, ③ 커스텀 마크(`color`)와 링크만 붙은 글자를 선택해 `서식 지우기` 활성화와 실행 결과를 확인하고, ④ `발행본 보기`로 전환한다
- **결과**:
  - `ADM-CBL-18.1` 적용된 `highlight`·`color`·`tooltip`이 편집기 본문 안에서 각각 사이트 `components`로 그려지고, `color` 수정 후 중복 마크 없이 단일 `{ type: "color", color: "red", background: "yellow" }`로 저장된다
  - `ADM-CBL-18.2` `tooltip` 제거 후 `되돌리기` 1회로 복구된다
  - `ADM-CBL-18.3` 커스텀 마크만 붙은 글자 선택 시 `서식 지우기` 버튼이 활성화되며, 실행하면 커스텀 마크는 제거되고 링크(`link`)는 그대로 유지된다
  - `ADM-CBL-18.4` `발행본 보기`에서는 `color` 마크가 사이트 `components.color`로 그려지고 텍스트 선택 시 서식 툴바가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-19</code></strong> <code>[story]</code> 커스텀 마크 속성 검증 실패 시 오류를 알리고 커밋을 막으며, 컴포넌트 미등록·예외·비동기 마크에서도 글자 편집이 유지된다</summary>

- **전제**: ① `tooltip`(`text: z.string().min(1)`) 마크, ② `components`에 없는 `plainMark`, ③ 렌더 예외를 던지는 `brokenMark`와 Promise를 반환하는 `asyncMark`가 본문 텍스트에 적용된 초안 편집기가 열려 있다
- **행동**: ① 글자를 선택해 `tooltip` 팝오버에서 빈 값으로 제출을 시도한 뒤 유효한 값으로 적용하고, ② `plainMark`·`brokenMark`·`asyncMark`가 붙은 텍스트를 본문에서 직접 이어 입력한다
- **결과**:
  - `ADM-CBL-19.1` `tooltip`에 빈 값을 제출하면 `role="alert"` 검증 오류가 표시되고 첫 오류 필드로 초점이 이동하며 마크가 적용되지 않는다
  - `ADM-CBL-19.2` `plainMark`·`brokenMark`·`asyncMark`가 붙은 텍스트가 평문으로 안전하게 표시(스택 비노출, `asyncMark` 콘솔 오류 0건)되고 본문 안에서 그대로 편집할 수 있다

</details>

<details>
<summary><strong><code>ADM-CBL-20</code></strong> <code>[story]</code> 컨테이너 커스텀 블록이 포함된 원문 글로 번역을 시작하면 컨테이너가 아니라 안쪽 리프 블록이 번역 단위로 연결된다</summary>

- **전제**: `callout`(`holds: "blocks"`) 안에 문단 1개가 들어 있는 한국어 원문 글과 `callout` 정의가 연결된 번역 편집 화면이 준비되어 있다
- **행동**: 영어 번역을 시작하고 번역 본문의 `callout` 안쪽 문단에 번역 글을 입력해 저장한 뒤 원문 대조 연결 상태를 확인한다
- **결과**:
  - `ADM-CBL-20.1` 번역 시작 직후 생성된 본문에 `callout` 구조가 유지되고 안쪽 문단에 원문 자리 표시가 놓인다
  - `ADM-CBL-20.2` 번역 글을 입력해 저장하면 `translationStatus`의 연결 대상이 `callout` 컨테이너가 아니라 안쪽 문단 `id`로 갱신되어 확인됨 상태로 전환된다

</details>

<details>
<summary><strong><code>ADM-CBL-23</code></strong> <code>[story]</code> 컨테이너 에디터의 원자적 자식 제어(`childAt`·`focusChild`·`setChildAttrs`·`removeChild`·`addChild`)와 혼합 마크 조각 정리(`apply(..., { removeEmpty: true })`)가 단일 트랜잭션과 1회 되돌리기로 동작한다</summary>

- **전제**: ① 엄격 스키마 `tabs`(`defaultValue: z.string().min(1).optional()`, `children: ["tab"]`)와 `tab`(`label: z.string().min(1)`) 2개(`defaultValue: "첫 탭"`) 및 `childAt`·`focusChild`·`setChildAttrs`·`removeChild`·`addChild`를 호출하는 `editorComponents.tabs`, ② 앞 조각에 `{ color: "red" }`만·뒤 조각에 `{ color: "red", background: "yellow", extra: "keep" }`이 붙은 문단과 `color` 전용 `Editor`, ③ `a?: string`·`b?: string` + `.refine(v => Boolean(v.b))` 스키마의 `pairMark`가 앞 조각 `{ b: "only" }`·뒤 조각 `{ a: "keep", b: "only" }`로 붙은 문단과 `pairMark` 전용 `Editor`가 연결된 초안 편집기가 열려 있다
- **행동**: ① `focusChild(1)`로 둘째 `tab`에 초점을 옮겨 `childAt === 1`을 확인한 뒤, `setChildAttrs(0, { label: "바뀐 탭" }, { defaultValue: "바뀐 탭" })`, 자식 무효 `setChildAttrs(0, { label: "" }, { defaultValue: "바뀐 탭" })`(`false`), 부모 무효 `setChildAttrs(0, { label: "유효 탭" }, { defaultValue: "" })`(`false`), 인자 없는 `addChild()`(입력 팝오버 열림·`true`), 명시적 무효 `addChild("tab", { label: "" })`(`false`·팝오버 미표시), 유효 `addChild("tab", { label: "셋째 탭" }, { defaultValue: "셋째 탭" })`, `removeChild(0, { defaultValue: undefined })`와 각각 1회 `되돌리기`를 확인하고, ② `color` 혼합 선택에서 `apply({ color: undefined }, { removeEmpty: true })`와 1회 `되돌리기`를 확인한 뒤 `pairMark` 두 조각을 함께 선택해 `apply({ b: undefined }, { removeEmpty: true })`를 실행하고, ③ `발행본 보기`(`readOnly`)에서 `childAt === null`과 `focusChild`/`setChildAttrs`/`removeChild`/`addChild` 생략을 확인한다
- **결과**:
  - `ADM-CBL-23.1` `focusChild(1)` 호출 시 둘째 `tab`에 초점이 들어가 `childAt === 1`이 되고, `addChild()`는 `needs-input` 팝오버를 열며 `true`를 반환하고, 명시적 무효 `addChild("tab", { label: "" })`와 자식·부모 어느 한쪽이라도 무효한 `setChildAttrs`는 `false`를 반환하며 팝오버를 열거나 문서를 바꾸지 않고, 유효한 `setChildAttrs`·`addChild(type, attrs, ownPatch)`·`removeChild`는 자식과 부모 속성을 단일 변경·1회 `되돌리기`로 원자 갱신한다
  - `ADM-CBL-23.2` `color` 혼합 선택에서 `apply({ color: undefined }, { removeEmpty: true })` 실행 시 선언 속성이 모두 비워진 앞 조각의 `color` 마크만 제거되고 뒤 조각은 `{ background: "yellow", extra: "keep" }`이 유지되며 1회 `되돌리기`로 양쪽이 복구되고, `pairMark` 혼합 선택에서 `apply({ b: undefined }, { removeEmpty: true })` 실행 시 뒤 조각의 검증 실패로 전체가 롤백(`false`)되어 앞·뒤 두 조각의 마크가 모두 호출 전과 동일하게 남는다
  - `ADM-CBL-23.3` `발행본 보기`에서는 `childAt`이 `null`이고 `focusChild`·`setChildAttrs`·`removeChild`·`addChild`가 모두 `undefined`다

</details>

<details>
<summary><strong><code>ADM-CBL-24</code></strong> <code>[story]</code> 내장 <code>codeBlock</code>을 자식으로 허용하는 컨테이너에서 <code>addChild</code>와 <code>setChildAttrs</code>가 코드 블록 속성과 부모 속성을 단일 트랜잭션으로 갱신하고 저장 불가 입력과 최대 깊이 초과를 거절한다</summary>

- **전제**: `codeExplorer`(`holds: "blocks"`, `children: ["codeBlock"]`, `attrs`: `open?: z.string().optional()`)와 `codeBlock` 1개(`attrs: { language: "ts", title: "src/app.ts", extra: "keep" }`) 및 `addChild`·`setChildAttrs`를 호출하는 `editorComponents.codeExplorer`가 연결된 초안 편집기(그리고 최대 깊이 32에 놓인 `codeExplorer` 1건)가 열려 있다
- **행동**: ① `setChildAttrs(0, { title: "src/main.ts", language: undefined }, { open: "src/main.ts" })`를 호출해 저장과 1회 `되돌리기`를 확인한 뒤, ② `addChild("codeBlock", { title: "src/util.ts", language: "ts" }, { open: "src/util.ts" })`로 새 `codeBlock`을 추가해 저장과 1회 `되돌리기`를 확인하고, ③ `addChild("codeBlock", ...)`와 `setChildAttrs(0, ...)` 각각에 일반 객체가 아닌 값(`[]`), 함수 값(`{ title: () => {} }`), 프로토타입 키(`JSON.parse('{"__proto__":{"x":1}}')`), 비문자열 `language`(`{ language: 123 }`), 잘못된 예약 `mediaId`·`mediaIds`, 무효한 부모 패치(`{ open: 123 }`)를 호출하고, 최대 깊이 32 컨테이너에서 `addChild("codeBlock", { title: "deep.ts" })`를 호출한다
- **결과**:
  - `ADM-CBL-24.1` `setChildAttrs`가 기존 `extra: "keep"`을 보존한 채 `title: "src/main.ts"`·`language` 제거와 부모 `open: "src/main.ts"`를 단일 변경으로 저장하고 1회 `되돌리기`로 `language: "ts"`, `title: "src/app.ts"`, 이전 `open`을 함께 복구한다
  - `ADM-CBL-24.2` `addChild("codeBlock", { title: "src/util.ts", language: "ts" }, { open: "src/util.ts" })`가 지정 속성을 가진 새 `codeBlock` 추가와 부모 `open: "src/util.ts"` 갱신을 단일 변경으로 저장하고 1회 `되돌리기`로 함께 되돌린다
  - `ADM-CBL-24.3` `addChild`와 `setChildAttrs` 양쪽의 모든 거절 사례(비객체·함수·프로토타입 키·비문자열 `language`·잘못된 `mediaId`/`mediaIds`·무효 부모 패치)와 최대 깊이 32 초과의 `addChild`는 모두 `false`를 반환하고 자식과 부모 문서를 변경하지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-25</code></strong> <code>[story]</code> 코드 블록 안 허용 마크가 왕복·편집되고 문단과 코드의 서식 툴바·커서 카드 소유권이 분리된다</summary>

- **전제**: `bold`·`codeTip`(`scope: "code"`)·`codeFold`(`scope: "code"`) 마크가 들어 있는 `codeBlock`과 문단 1개가 담긴 초안 문서, 그리고 `tooltip`(`scope` 생략)·`codeTip`(`scope: "code"`)·`codeFold`(`scope: "code"`)와 `codeEditor`가 등록된 `<MontiAdmin />`이 열려 있다
- **행동**: 문단 글자 선택 시 `FormattingToolbar`를 확인한 뒤, `codeBlock` 안 `codeTip` 위에 빈 커서를 두어 `BodyMarkCard` 여부를 확인하고, `codeBlock` 안 글자를 선택해 코드 `FormattingToolbar`와 `setCodeMark`(유효 `bold`·`codeTip`·`codeFold` 및 제거 `null`, 무효·허용 외 `tooltip`·`link`·빈 `codeTip.text`·선택 밖 호출)를 실행해 저장한다
- **결과**:
  - `ADM-CBL-25.1` 문단의 `FormattingToolbar`에는 `tooltip`만 보이고 `scope: "code"`인 `codeTip`·`codeFold`는 표시되지 않으며, 코드 블록 안 빈 커서에서는 `BodyMarkCard`가 열리지 않고 코드 안 텍스트 선택 시 `FormattingToolbar`에는 `bold`·`italic`·`underline`·`strike`·지우개만 표시된다
  - `ADM-CBL-25.2` 기존 `codeBlock`의 `bold`·`codeTip`·`codeFold` 마크와 `setCodeMark`로 추가·제거한 결과가 저장 문서에 손실 없이 반영된다
  - `ADM-CBL-25.3` 허용 외·스키마 위반·선택 밖 `setCodeMark`(`tooltip`, `link`, 빈 `codeTip.text`)는 `false`를 반환하고 문서를 바꾸지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-26</code></strong> <code>[story]</code> 코드와 문단 사이의 붙여넣기가 마크 범위를 격리하고 전체 코드 블록 붙여넣기와 마크 범위 변경 시 초안을 보존한다</summary>

- **전제**: `tooltip`·일반 `link`·추가 속성 `link`(`{ type: "link", href: "https://example.com", extra: "keep" }`)가 걸린 문단과 `bold`·`codeTip`(`scope: "code"`)·`codeFold`(`scope: "code"`) 및 `language`·`title`·`lineNumbers`·`lines`·`rules`가 들어 있는 `codeBlock`이 담긴 초안 편집기가 열려 있다
- **행동**: `codeBlock`의 마크가 걸린 글자를 문단에 붙여넣고, 문단의 `tooltip`·일반 `link`·추가 속성 `link` 글자를 `codeBlock`에 붙여넣으며, 전체 `codeBlock`을 복사·붙여넣은 뒤 등록된 `editorMarks`의 한 마크 `scope`를 `"prose"`에서 `"both"`로 바꾼다
- **결과**:
  - `ADM-CBL-26.1` 코드→문단 붙여넣기에서는 `codeTip`·`codeFold`가 제거된 텍스트만 들어가고, 문단→코드 붙여넣기에서는 `tooltip`·일반 `link`·추가 속성 `link`(`montiRawMark` 포함)가 모두 제거된 평문만 들어간다
  - `ADM-CBL-26.2` 전체 `codeBlock` 붙여넣기는 새 `blockId`로 `language`·`title`·`lineNumbers`·`lines`·`rules`와 허용 코드 마크(`bold`·`codeTip`·`codeFold`)를 모두 보존한다
  - `ADM-CBL-26.3` 마크의 `scope`가 바뀌어도 미저장 초안 문서를 잃지 않고 툴바와 스키마가 새 범위를 즉시 일치시킨다

</details>

<details>
<summary><strong><code>ADM-CBL-27</code></strong> <code>[story]</code> <code>codeEditor</code>의 <code>onTextEdit</code>·<code>setAttrs</code>·<code>materialize</code>가 단계별 편집 추적·1회 되돌리기·입력 검증과 예외 격리를 보장한다</summary>

- **전제**: `onTextEdit`·`setAttrs`·`materialize`를 연결한 `codeEditor`가 최상위 및 `codeExplorer` 중첩 `codeBlock`에 적용된 초안 편집기와, 예외 또는 무효 패치를 반환하는 `onTextEdit` 테스트 케이스가 준비되어 있다
- **행동**: `codeBlock`에서 여러 줄 붙여넣기·삭제, 떨어진 두 구간 동시 편집, 한글 IME 조합 입력 뒤 각각 1회 `되돌리기`·`다시 실행`을 실행하고, 원시 펜스 블록에 유효 `materialize`와 1회 `되돌리기`를 실행하며, 초안 `setAttrs`와 `materialize`에 무효 입력(비객체·프로토타입 키·비문자열 `language`·비유한 숫자·잘못된 `mediaId`·비텍스트 `content`·허용 외/미등록 마크 `content`·등록된 `codeTip`의 빈 `text` 속성 `content`)을 호출하고 예외·무효 패치 `onTextEdit`에서 텍스트를 입력한다
- **결과**:
  - `ADM-CBL-27.1` 각 텍스트 변경 단계와 한글 조합 입력이 순서대로 `onTextEdit`에 전달되어 손대지 않은 중간 줄 효과가 유지되고, 1회 `되돌리기`와 `다시 실행`에서 `onTextEdit`가 중복 실행되지 않으며 텍스트와 속성이 함께 복구된다
  - `ADM-CBL-27.2` 유효 `materialize`가 코드 `content`와 `attrs`를 단일 트랜잭션으로 교체하고 1회 `되돌리기`로 원문 텍스트와 이전 속성을 함께 복구한다
  - `ADM-CBL-27.3` 초안 `setAttrs`와 `materialize`의 모든 무효 입력(비텍스트 `content`·허용 외/미등록 마크·등록 마크의 Zod 스키마 위반 포함)은 `false`를 반환하고 문서를 바꾸지 않으며, `onTextEdit`가 예외를 던지거나 무효 패치를 반환해도 텍스트 편집은 정상 완료되고 기존 속성이 훼손되지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-28</code></strong> <code>[story]</code> <code>setDecorations</code>의 엄격 화이트리스트·오프셋 보정·수명 폐기·오류 폴백 장식 정리와 읽기 전용 쓰기 차단을 보장한다</summary>

- **전제**: `setDecorations`를 호출하는 `codeEditor`가 연결된 `<MontiAdmin />` 초안·`발행본 보기`·`SourceBlockPreview`와 렌더링 예외를 던지는 `codeEditor`가 준비되어 있다
- **행동**: 허용 데코레이션(`data-token` + `--shiki-light`), 범위 밖 정수 오프셋(`from: -5, to: 9999`), 비정수 오프셋(`from: 1.5, to: 3` 및 `NaN`), 위험 데코레이션(`data-block-id`, `onclick`, `style: "background:url(javascript:alert(1))"`), 그리고 코드/언어가 바뀐 뒤 이전 `{ code, language }`로 도착한 오래된 `setDecorations`를 호출하고, `codeEditor` 오류 폴백과 `발행본 보기`·`SourceBlockPreview`에서 `setAttrs`·`setCodeMark`·`materialize`를 확인한다
- **결과**:
  - `ADM-CBL-28.1` DOM에 허용된 `data-token`·`data-effect`·`data-code-hidden`·`data-code-wavy`와 안전한 Shiki CSS만 적용되고, 범위 밖 정수 오프셋은 `[0, codeLength]`로 보정되며, 비정수 오프셋·`data-block-id`·`onclick`·`url(`/`javascript:` 및 오래된 `{ code, language }` 응답은 모두 차단·폐기된다
  - `ADM-CBL-28.2` `codeEditor.Editor`가 예외를 던지면 기본 `CodeView`로 폴백하고 남아 있던 해당 블록의 데코레이션이 정리된다
  - `ADM-CBL-28.3` `발행본 보기`와 `SourceBlockPreview`에서는 `setAttrs`·`setCodeMark`·`materialize`가 모두 `false`를 반환하고 `onTextEdit`가 실행되지 않는다

</details>

<details>
<summary><strong><code>ADM-CBL-29</code></strong> <code>[story]</code> <code>EditorMarkConfig</code>의 <code>available</code>·<code>onAction</code>·<code>Card</code>·<code>DraftView</code>·<code>ReadView</code>와 <code>EditorBodySession</code>의 원자적 <code>applyEdit</code>·<code>bodyMode</code>·<code>revealBlock</code>이 1회 되돌리기와 오류·입력 격리를 보장한다</summary>

- **전제**: `available`, `onAction`, `Card`, `DraftView`, `ReadView`를 등록한 커스텀 마크(`refMark`)와 `codeEditor`가 연결된 `<MontiAdmin />` 초안(본문 앞 원시 펜스 `codeBlock` + 중첩 `codeBlock` + 문단)·`발행본 보기`, 그리고 동기 예외·거절 Promise를 내는 `onAction`과 렌더 예외·비동기 Promise를 내는 `Card`·`DraftView`·`ReadView` 시험 구성이 준비되어 있다
- **행동**: 문단 글자를 선택해 `FormattingToolbar`와 `더 보기`(`MoreMarks`)에서 `refMark` `onAction` 실행과 `startMode("pick-target")`·`ModeBar` 표시·`tr.docChanged` 자동 취소·`Escape` 취소 후 초점 복귀를 확인하고, `startMode("pick-prose")`에서 코드 블록 교차 선택·IME 조합 `Enter` 무시 및 마우스 드래그/더블클릭과 키보드 `Shift+Arrow`+`ModeBar` `연결` 버튼 확정을 확인하며, 본문 앞 원시 펜스 `materialize`와 두 번째 중첩 `codeBlock`과 문단 `mark`를 한 번의 `applyEdit`으로 커밋한 뒤 직전 타이핑과 분리된 1회 `되돌리기`를 실행하고, 커서 `Card`(닫힘 후 늦은 쓰기 콜백 포함)·`DraftView`·`ReadView`(`scope`·`blockLinks` 전달)·`revealBlock`(현재 편집기 DOM 한정)을 확인한 뒤, `applyEdit`에 `readOnly`·없는/중복 ID·프로토타입 키·무효 `codeBlocks`·코드 블록 교차/스키마 위반 `mark`를 호출하고 예외·비동기 `onAction`·`Card`·`DraftView`·`ReadView`를 실행한다
- **결과**:
  - `ADM-CBL-29.1` `onAction`은 자동 폼/`Editor` 없이도 `FormattingToolbar`와 `더 보기` 양쪽에서 같은 선택으로 실행되고 `available: () => false`이면 두 곳에서 숨겨지며, `startMode` 중에는 `ModeBar`가 뜨고 편집 도구가 숨겨지며 `Escape`·`취소`·번역 연결 전환·`발행본 보기` 전환 시 문서 변경 없이, `tr.docChanged` 시에는 원인 편집만 유지한 채 추가 링크 변경 없이 종료된다
  - `ADM-CBL-29.2` `pick-prose`는 코드 블록 안/교차 선택·IME 조합 `Enter`를 무시하고 마우스 드래그/더블클릭 및 키보드+`ModeBar` 버튼(선택 유지)으로 확정하며, `applyEdit`은 앞쪽 원시 펜스 `materialize`·뒤쪽 중첩 `codeBlock`·문단 `mark`를 독립된 1개 이력으로 커밋해 1회 `되돌리기`로 세 변경만 함께 복구하고, `marksOf`·`revealBlock`·`ReadView`(`scope`·`blockLinks`)가 정확히 동작한다
  - `ADM-CBL-29.3` `applyEdit`의 모든 무효 입력(`readOnly`, 없는/중복 ID, 프로토타입 키, 무효 `codeBlocks`, 범위 밖·코드 블록 교차·스키마 위반 `mark`)과 닫힌 `Card`의 늦은 쓰기 콜백은 모두 `false`/무변경으로 거절되며, 예외·비동기 `onAction`·`Card`·`DraftView`·`ReadView`는 미처리 거절 없이 기본 `MarkCard`·평문·`<SiteMark>` 폴백으로 안전하게 격리된다

</details>

<details>
<summary><strong><code>ADM-CBL-30</code></strong> <code>[story]</code> <code>EditorMarkConfig.diagnose</code>가 <code>확인할 일</code> 경고와 <code>warnOnPublish</code> 발행 전 확인 대화창을 제공하고 초안 변경 재진단·번역 <code>blockLinks</code>·예외 격리를 보장한다</summary>

- **전제**: `diagnose`가 `warnOnPublish: true` 경고(HTML 특수문자 포함 문구)를 돌려주는 마크가 연결된 `<MontiAdmin />` 초안(필수 필드 누락 글, 필수 필드 충족 글, 번역 `blockLinks` 로딩 중·완료 글, 본문 없는 `EntrySideEditor` 컬렉션)과 예외·비배열·잘못된 항목을 반환하는 `diagnose` 시험 구성이 준비되어 있다
- **행동**: 초안에서 `확인할 일` 목록의 평문 표시와 블록 이동을 확인하고, 필수 필드 누락 상태의 `발행`, 필수 필드 충족 상태의 `발행`·`지금 시각으로 다시 발행` 확인 대화창(`돌아가서 확인` → 블록 이동, 대화창 열린 사이 초안 변경 후 `그대로 발행` → 재진단, 변경 없는 상태에서 `그대로 발행` → 발행 완료), 번역 글의 `blockLinksLoaded`·`blockLinks` 전달, 본문 없는 `EntrySideEditor` 발행, 그리고 예외·비정상 반환 `diagnose`에서의 `발행`을 각각 확인한다
- **결과**:
  - `ADM-CBL-30.1` `diagnose` 경고 문구가 HTML 실행 없이 평문으로 `확인할 일`에 표시되어 클릭 시 해당 `blockId` 블록으로 이동하고, 필수 필드 누락·업로드 대기 상태에서는 발행 전 확인 대화창보다 기존 검사가 우선하며 본문 없는 `EntrySideEditor`는 진단 없이 즉시 발행된다
  - `ADM-CBL-30.2` 필수 필드 충족 상태에서 `warnOnPublish: true` 경고가 있으면 `발행`·`지금 시각으로 다시 발행`이 확인 대화창을 열어 `돌아가서 확인`은 발행을 막고 첫 문제 블록으로 이동하며, 확인 전이나 발행 큐 대기 중 `ensureSaved()` 직전에 초안·`blockLinks`가 바뀌면 재진단해 미확인 경고를 차단하고 변경이 없으면 `그대로 발행`으로 발행을 완료한다
  - `ADM-CBL-30.3` 번역 글에서는 상태 로딩 완료 전 `blockLinksLoaded: false`가 전달되고 로딩 중 발행 요청은 상태 조회 완료를 기다린 뒤 진단하며, 완료 후 `blockLinksLoaded: true`와 `blockLinks`가 전달되고, `diagnose`가 예외나 비배열·잘못된 항목을 반환해도 편집기·`확인할 일`·발행이 깨지지 않고 정상 동작한다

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

<details>
<summary><strong><code>ADM-CBL-21</code></strong> <code>[unit]</code> 커스텀 마크 정의를 정규화하고 속성 병합·인라인 JSON 및 HTML 복사·붙여넣기 왕복에서 등록 마크와 추가 속성을 손실 없이 보존한다</summary>

- **전제**: 내장 마크(`bold`, `link`), 중복 `color` 정의 2건, 프로토타입 키(`__proto__`, `constructor`, `toString`)·빈 문자열·공백 포함 `type`, 필수 중첩 객체 속성을 가진 `complexMark`, 정상 `highlight`·`color`·`tooltip` 정의와, 추가 속성 `extra: "keep"`이 붙은 `color` 마크 · 미등록 `legacyMark`가 섞인 인라인 배열, 그리고 잘못된 속성(`text: ""`)이 든 붙여넣기 `tooltip` HTML 조각이 있다
- **행동**: 커스텀 마크 정규화, 속성 수정 병합 검증, 마크 레지스트리를 넘긴 `inlinesToTiptap` → `tiptapToInlines` JSON 왕복, 그리고 전용 커스텀 마크 확장의 `renderHTML` → `parseHTML` 붙여넣기 왕복·거절을 실행한다
- **결과**:
  - `ADM-CBL-21.1` 내장 8종·빈 문자열·공백 포함·프로토타입 키는 등록에서 제외되고 중복 `type`은 뒤 정의가 채택되며, 필수 중첩 필드를 가진 `complexMark`는 툴바 삽입 불가(`unsupported`)로 분류된다
  - `ADM-CBL-21.2` `color` 마크 속성 수정 병합 시 기존 추가 속성 `extra: "keep"`이 보존되고, `color`·`background`를 모두 비우면 `.refine()` 오류를 반환한다
  - `ADM-CBL-21.3` `inlinesToTiptap`이 등록된 `highlight`·`color`·`tooltip`을 전용 커스텀 마크로, 미등록 `legacyMark`를 `montiRawMark`로 변환해 `tiptapToInlines` 왕복 후 원래와 일치하며, 정상 커스텀 마크 HTML은 복사·붙여넣기 왕복에서 속성이 보존되고 `attrs`를 위반한 붙여넣기 마크는 거절된다

</details>

<details>
<summary><strong><code>ADM-CBL-22</code></strong> <code>[unit]</code> 번역 골격 생성과 연결 가능 블록 계산이 등록된 커스텀 블록의 <code>holds</code> 규칙과 빈 컨테이너 보존을 코어와 동일하게 따른다</summary>

- **전제**: `callout`(`holds: "blocks"` · 안에 문단 1개), `tabs`+`tab`(`holds: "blocks"` · 안에 문단 1개), 빈 `tabs`(`holds: "blocks"`, `children: []`, `attrs: { defaultValue: "a" }`), `banner`(`holds: "text"`), `math`(`holds: "nothing"`)이 담긴 원문 `Doc`과 블록 정의 목록이 있다
- **행동**: 블록 정의 목록을 넘겨 `buildTranslationSkeleton(doc, { blocks, makeId })`와 `linkableUnitIds(doc, blocks)`를 실행한다
- **결과**:
  - `ADM-CBL-22.1` `callout`·`tabs`·`tab` 컨테이너는 구조·속성(빈 `tabs` 포함)이 유지되되 자체 `id`가 `immediateLinks`, `pendingLinks`, `linkableUnitIds` 어디에도 포함되지 않고 안쪽 문단들만 번역 단위로 포함된다
  - `ADM-CBL-22.2` `banner`(`holds: "text"`)는 내용이 비워져 `pendingLinks`에 원문 자리 표시와 함께 매핑되고 `linkableUnitIds`에 포함된다
  - `ADM-CBL-22.3` `math`(`holds: "nothing"`)는 그대로 복제되어 `immediateLinks`와 `linkableUnitIds`에 포함된다

</details>
