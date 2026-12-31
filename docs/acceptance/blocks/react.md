# 확장 블록 · 마크 React 기본 디자인 · 에디터 UI 인수 조건 (2B-1)

[`docs/refactor/blocks.md`](../../refactor/blocks.md)의 2B-1단계(`@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/blocks/styles.css`) 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 순수 계산 (`parseColumnWidths`, `columnsGridTemplate`) | 쉼표 구분 열 너비 비율(`"60,40"` 등)을 숫자 배열과 CSS 그리드 템플릿(`minmax(0, Nfr)`)으로 변환한다 | 빈 문자열, 개수 불일치, 0·음수·`NaN`·`Infinity`, CSS 주입 문자열, `count <= 0`과 직접 넘긴 잘못된 배열은 안전 폴백(`null`, `""`, 균등 `repeat`) |
| 진입점 · 타입 계약 (`@monti-cms/blocks/react` · `@monti-cms/blocks/admin`) | `./react`는 순수 블로그 `blocks`·`marks`(5종)·`components`(16키: 10종 블록 + 5종 마크 + 내장 `codeBlock`)·개별 컴포넌트·팩토리·헬퍼를, `./admin`은 이에 더해 `@monti-cms/ui` 기반 `editorComponents`·`editorMarks`를 내보낸다 | 루트 `@monti-cms/blocks`와 `./react`의 순수성 유지(`@monti-cms/ui` 비의존), 공개 export 실존 및 `RenderComponentsFor`·`EditorBlockComponentsFor`·`EditorMarkConfigsFor` 타입 충족 |
| 블로그 렌더링 (`<MontiDoc />` + `styles.css`, 브라우저) | 확정 디자인(`callout` D안 6% 톤 면+1px 선+기본 이름표 없음, `collapsible` 위아래 선만, `tabs` 글자 밑줄 탭+내용 상자 없음, `columns` 다단 그리드, `tooltip`, `color` 라이트·다크 토큰)을 렌더링한다 | 허용 밖 `tone`·`color`·`background`·프로토타입 키 무시/폴백, 빈 `tabs`·빈 `columns` 크래시 없음, HTML 문자열 주입 실행 없음 |
| 에디터 UI (`@monti-cms/blocks/admin` + `<MontiAdmin />`, 브라우저) | `@monti-cms/ui` 디자인 시스템으로 만든 `callout`·`collapsible`·`tabs`+`tab`·`columns`+`column`의 인플레이스 편집과 `TooltipEditor`(2줄 `<Textarea>` + `<Button>`)·`ColorEditor`(2줄 동심원 스와치)가 실제 편집기에서 동작한다 | `발행본 보기`(`readOnly`) 쓰기 차단, 제목·툴팁 IME 조합 중 `Enter` 차단, 공백·빈 툴팁 `role="alert"` 거절, `setAttrs`/`apply` 실패(`false`) 무예외 유지, 혼합 선택 색 비우기 시 남은 조각 보존 + 1회 되돌리기 |

---

## 1. 순수 계산 · 진입점 계약 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-RCT-1</code></strong> 열 너비 문자열과 배열을 안전한 그리드 템플릿으로 변환하고, 0열·잘못된 입력·CSS 주입 문자열은 안전하게 폴백한다</summary>

- **전제**: 유효한 `widths` 문자열(`"60,40"`, `" 1.5 , 2.5 , 1 "`), 잘못된 문자열(`""`, `undefined`, 개수 불일치 `"60,40"` with `count = 3`, 음수 `"-10,50"`, 0 `"0,100"`, `"NaN,50"`, `"Infinity,50"`, CSS 주입 `"60,40; background:url(x)"`), 그리고 `columnsGridTemplate` 직접 호출용 잘못된 배열(`[0, 50]`, `[-1, 50]`, `[Number.NaN, 50]`, 길이 불일치 `[60]`)과 `count = 0`·`-1`이 있다
- **행동**: 각 입력에 `parseColumnWidths(value, count)`와 `columnsGridTemplate(widths, count)`를 호출한다
- **결과**:
  - `BLK-RCT-1.1` `"60,40"`(`count = 2`)는 `[60, 40]`과 `"minmax(0, 60fr) minmax(0, 40fr)"`, `" 1.5 , 2.5 , 1 "`(`count = 3`)은 `[1.5, 2.5, 1]`과 `"minmax(0, 1.5fr) minmax(0, 2.5fr) minmax(0, 1fr)"`을 반환한다
  - `BLK-RCT-1.2` 잘못된 문자열·CSS 주입 문자열은 `parseColumnWidths`가 `null`을 반환하고, `columnsGridTemplate`에 `null`이나 유효하지 않은 배열을 직접 넘겨도 `"repeat(N, minmax(0, 1fr))"`을 반환하며, `count <= 0`이면 `parseColumnWidths`는 `null`·`columnsGridTemplate`은 `""`을 반환한다

</details>

<details>
<summary><strong><code>BLK-RCT-2</code></strong> `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`이 `blocks`·`marks`·`components`(16키)·2B-1 기본 `editorComponents`·`editorMarks`와 모든 개별 공개 export를 계약에 맞게 내보낸다</summary>

- **전제**: `@monti-cms/blocks`, `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/render`의 `RenderComponentsFor`, `@monti-cms/admin`의 `EditorBlockComponentsFor`·`EditorMarkConfigsFor`가 준비되어 있다
- **행동**: `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`의 런타임 export 값과 타입 호환성(`satisfies`)을 확인한다
- **결과**:
  - `BLK-RCT-2.1` `@monti-cms/blocks/react`의 `blocks`·`marks`·`CALLOUT_TONES`·`COLOR_NAMES`와 개별 정의 15종(`callout`..`codeFold`)이 `@monti-cms/blocks`와 동일한 참조이고, `components`가 `RenderComponentsFor<typeof blocks, typeof marks>`를 충족하며 15개 필수 커스텀 키와 내장 `codeBlock` 오버라이드(총 16키), 개별 컴포넌트(`Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `CodeBlock`, `CodeRef`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`), 팩토리(`createCodeBlock`, `createComponents`), 순수 헬퍼(`parseColumnWidths`, `columnsGridTemplate`)가 모두 런타임에 존재한다
  - `BLK-RCT-2.2` `@monti-cms/blocks/admin`이 `blocks`·`marks`·`components`를 동일 참조로 re-export하고, `editorComponents`가 `EditorBlockComponentsFor<typeof blocks>`를 충족하며 2B-1 6종(`callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`)이 모두 함수로 존재하고(전체 10키 완결은 `BLK-VIS-3`이 검증), `editorMarks`가 `EditorMarkConfigsFor<typeof marks>`를 충족하며 `tooltip`·`color` 각각에 `icon`·`label`·`Editor`가 존재한다

</details>

---

## 2. 블로그 렌더링 · 상호작용 (`browser`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-RCT-3</code></strong> `<MontiDoc />`에 `components`와 `styles.css`를 연결하면 `callout`·`collapsible`·`columns`·`tooltip`·`color`가 확정 스타일과 경계 규칙을 지켜 렌더링된다</summary>

- **전제**: ① `callout`(제목 있는 `tip`, 제목 없이 본문만 있는 `info`, 제목·자식 없는 `note`, 허용 밖 `tone: "__proto__"`), ② `collapsible`(`defaultOpen: true`와 `defaultOpen: false`), ③ `columns`+`column`(`widths: "60,40"` 1건, 잘못된 `widths: "1fr; color:red"` 1건, 빈 `children: []` 1건), ④ `tooltip`에 HTML 태그 문자열 `"<img src=x onerror=alert(1)>"` 포함, ⑤ `color`(유효한 `color: "blue", background: "yellow"` 1건, 허용 밖 `color: "__proto__"`·`background: "constructor"` 1건)를 담은 `Doc`을 `<MontiDoc doc={doc} components={components} />`로 브라우저에 렌더링한다
- **행동**: 각 블록·마크의 DOM 구조·계산 스타일(라이트/다크 토큰 전환, 넓은 폭 vs 좁은 폭 `columns` 배치)을 확인하고, `collapsible`의 `<summary>`를 클릭하며, `tooltip` 트리거에 포커스한 뒤 `Escape`를 누른다
- **결과**:
  - `BLK-RCT-3.1` `callout`은 `role="note"`·`data-tone`·1px 테두리·10px 둥근 모서리(두꺼운 왼쪽 바 없음)를 갖고 허용 밖 `tone`은 `"note"`로 폴백하며, 제목이 없을 때 기본 이름표(`NOTE`/`TIP`/`참고` 등)를 붙이지 않고 아이콘 옆에 본문을 바로 놓으며 자식이 없는 `callout`에는 `.monti-block-callout-body`가 생성되지 않는다
  - `BLK-RCT-3.2` `collapsible`은 바깥 좌우 테두리 없는 위아래 구분선(`border-top`/`border-bottom`) 네이티브 `<details>`로 `defaultOpen` 초기 상태를 반영하고 `<summary>` 클릭으로 열림·닫힘이 전환된다
  - `BLK-RCT-3.3` `columns`는 넓은 폭에서 `"60,40"`이 `minmax(0, 60fr) minmax(0, 40fr)` 비율의 나란한 2열 그리드로, 잘못된 `widths`는 균등 2열로, 좁은 폭에서는 1열로 배치되며 빈 `columns`(`children: []`)는 예외 없이 렌더링된다
  - `BLK-RCT-3.4` `tooltip`은 `aria-describedby`로 `role="tooltip"`을 가리키고 포커스 시 열려 `Escape`로 닫히며 HTML 문자열은 평문으로만 표시된다. `color`는 유효한 `data-color`/`data-background`만 적용(라이트·다크 토큰 값이 테마에 따라 전환)하고 허용 밖 `color`·`background` 프로토타입 키를 모두 무시한다

</details>

<details>
<summary><strong><code>BLK-RCT-4</code></strong> `Tabs`와 `Tab`이 상자 없는 글자 밑줄 탭으로 렌더링되어 `defaultValue`·클릭·키보드 탐색과 빈 탭 목록을 처리한다</summary>

- **전제**: ① `defaultValue: "npm"`과 3개 탭(`pnpm`, `npm`, `bun`)을 가진 `tabs`, ② `children: []`인 빈 `tabs`를 `<MontiDoc doc={doc} components={components} />`와 `styles.css`로 브라우저에 렌더링한다
- **행동**: 초기 선택 탭의 밑줄 탭 구조(탭 막대 하단 1px 구분선, 본문 패널에 바깥 테두리 상자 없음)와 숨겨진 패널 DOM 존재를 확인한 뒤, `ArrowRight`·`Home`·`End` 키와 탭 클릭으로 활성 탭을 전환한다
- **결과**:
  - `BLK-RCT-4.1` 초기에는 `"npm"` 탭만 `aria-selected="true"`이고 대응 `role="tabpanel"`이 바깥 상자 없이 표시되며, 나머지 패널은 DOM에 `hidden`으로 유지된다
  - `BLK-RCT-4.2` `ArrowRight`, `Home`, `End` 키와 탭 클릭으로 활성 탭과 포커스(`tabIndex={0}`)가 정확히 이동하고, 빈 `tabs`(`children: []`)는 예외 없이 렌더링된다

</details>

---

## 3. 편집기 전용 UI · 마크 에디터 (`browser`, 공개 `<MontiAdmin />` 연동)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-RCT-5</code></strong> `<MontiAdmin />`에 `editorComponents`를 연결하면 `callout`과 `collapsible`을 인플레이스로 편집하고 IME 조합 입력을 안전하게 처리한다</summary>

- **전제**: `@monti-cms/blocks/admin`의 `blocks`·`marks`·`components`·`editorComponents`·`editorMarks`와 `styles.css`가 연결된 공개 `<MontiAdmin />`에서 `callout`과 `collapsible`(`defaultOpen: false`)이 담긴 초안 글을 연다
- **행동**: ① `callout` 제목 칸에서 IME 조합 중(`isComposing`) `Enter`를 누른 뒤 정상 제목 입력과 톤 변경(`tip`)을 수행하고, ② `collapsible`을 펼쳐 제목 수정과 `처음 펼침`(`defaultOpen`) 토글을 수행한 뒤 저장 요청(`entries.update`)을 확인한다
- **결과**:
  - `BLK-RCT-5.1` 제목 입력의 IME 조합 중 `Enter`는 초점을 이탈시키지 않고, `callout`의 수정된 제목과 `tone: "tip"`이 저장 요청에 반영된다
  - `BLK-RCT-5.2` `collapsible`은 화면에서 접힘·펼침이 전환되고, 저장 요청에는 수정된 제목과 `defaultOpen: true`가 반영된다

</details>

<details>
<summary><strong><code>BLK-RCT-6</code></strong> `<MontiAdmin />`에서 `tabs`·`tab`과 `columns`·`column`을 글자 밑줄 탭·다단 그리드 모양 그대로 편집하고 원자적 탭 갱신·열 비율 조정이 동작한다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `tabs`+`tab` 2개(`defaultValue: "첫 탭"`, 각 탭에 문단 포함)와 `columns`+`column` 2개(`widths: "60,40"`)가 담긴 초안 글을 연다
- **행동**: ① `tabs`에서 첫 탭 본문에 커서를 둔 상태로 둘째 탭을 클릭해 선택과 활성 패널이 둘째 탭으로 옮겨지는지 확인하고 곧바로 글을 입력해 둘째 탭에 기록되는지 확인하며, 첫 탭으로 돌아가 이름을 `"바뀐 탭"`으로 수정(기본 탭 `defaultValue` 동기화)한 뒤 `+`로 새 탭을 추가하고 둘째 탭을 삭제하며, ② `columns`에서 두 열이 나란히 서는지 좌표를 확인하고 비율 변경(`"50,50"` 또는 균등 초기화)과 `+` 열 추가를 수행한 뒤 저장 요청을 확인한다
- **결과**:
  - `BLK-RCT-6.1` 첫 탭에 커서가 있을 때 둘째 탭을 클릭하면 보이는 둘째 탭 패널로 선택이 이동해 입력이 둘째 탭 본문에 기록되고, 기본 탭 이름 변경 시 `tab.attrs.label`과 `tabs.attrs.defaultValue`가 함께 갱신되며 `+` 새 탭 추가·탭 삭제가 저장 요청에 반영된다
  - `BLK-RCT-6.2` `columns`의 자식 열들이 편집기에서 같은 행에 나란히 배치되고, 비율 변경과 `+` 열 추가가 저장 요청에 반영된다

</details>

<details>
<summary><strong><code>BLK-RCT-7</code></strong> `발행본 보기`(`readOnly`)에서는 `editorComponents`와 `editorMarks`의 쓰기 컨트롤이 모두 숨겨지고 문서가 변경되지 않는다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `callout`, `collapsible`, `tabs`+`tab`, `columns`+`column`, `tooltip`·`color` 마크가 담긴 `바뀜` 상태 글을 열어 `발행본 보기`로 전환한다
- **행동**: 발행본 본문의 각 블록·마크 영역을 확인하고, 텍스트 선택과 마크 클릭을 시도한다
- **결과**:
  - `BLK-RCT-7.1` `callout`·`collapsible`·`tabs`·`columns`가 시각 모양을 유지하되 톤 선택, 편집 가능한 제목 input, `+` 추가, 삭제, 비율 변경 같은 쓰기 컨트롤이 모두 숨겨진다
  - `BLK-RCT-7.2` 발행본에서 `TooltipEditor`·`ColorEditor`·커서 `MarkCard`가 열리지 않고 저장 요청이 발생하지 않는다

</details>

<details>
<summary><strong><code>BLK-RCT-8</code></strong> `<MontiAdmin />`의 `TooltipEditor`가 헤더 없는 2줄 입력으로 공백·빈 값과 IME `Enter`를 막고 `Shift+Enter` 줄바꿈·적용·커서 카드 수정·제거·1회 되돌리기를 처리한다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 일반 문단이 담긴 초안 글을 연다
- **행동**: 글자를 선택해 `툴팁` 아이콘으로 `TooltipEditor`를 열고 ① 빈 문자열 `""`과 공백 전용 `"   "` 제출 시도, ② IME 조합 중 `Enter` 입력, ③ `Shift+Enter` 줄바꿈을 포함한 2줄 설명을 `Enter`로 적용, ④ 커서를 적용된 글자 안에 놓아 `MarkCard`에서 수정·`제거`·1회 `되돌리기`를 수행한다
- **결과**:
  - `BLK-RCT-8.1` `TooltipEditor`는 헤더 없이 2줄 `Textarea`로 열리며, `""`과 `"   "` 제출 시 `role="alert"` 오류를 표시하고 마크를 적용하지 않으며, IME 조합 중 `Enter`는 제출하지 않는다
  - `BLK-RCT-8.2` `Shift+Enter` 줄바꿈과 `Enter` 적용으로 `tooltip` 마크가 본문에 반영되고, 커서 진입 `MarkCard`를 통한 수정·`제거` 및 1회 `되돌리기`가 동작한다

</details>

<details>
<summary><strong><code>BLK-RCT-9</code></strong> `<MontiAdmin />`의 `ColorEditor`가 헤더 없는 2줄 스와치로 색을 적용하고 혼합 선택에서 한쪽 색을 비울 때 남은 조각의 색과 추가 속성을 보존하며 마지막 색 제거와 1회 되돌리기가 동작한다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 앞 조각에 `{ color: "red" }`만, 뒤 조각에 `{ color: "red", background: "yellow", extra: "keep" }`이 붙은 문단이 담긴 초안 글을 연다
- **행동**: ① 뒤 조각만 선택해 `ColorEditor` 2줄 스와치로 글자 색을 `"blue"`로 바꾸고, ② 앞·뒤 두 조각을 함께 선택해 `글자` 행의 `기본`을 눌러 글자 색을 비운 뒤 저장 결과와 1회 `되돌리기`를 확인하며, ③ 다시 앞·뒤 두 조각에서 `글자` 기본을 적용해 뒤 조각이 `{ background: "yellow", extra: "keep" }`만 남은 상태에서 뒤 조각의 `배경` 행 `기본`을 눌러 마지막 색을 제거한 뒤 저장 결과와 1회 `되돌리기`를 확인한다
- **결과**:
  - `BLK-RCT-9.1` `ColorEditor`는 헤더 없이 `글자`·`배경` 2줄 스와치로 열리며, 색 변경 시 기존 추가 속성 `extra: "keep"`이 보존된다
  - `BLK-RCT-9.2` 혼합 선택에서 `글자` 기본 선택 시 앞 조각의 빈 `color` 마크만 제거되고 뒤 조각의 `{ background: "yellow", extra: "keep" }`은 보존되며, 이어서 뒤 조각의 마지막 `배경` 색을 기본으로 비우면 `extra: "keep"`이 있더라도 마크가 제거되고 각 단계의 1회 `되돌리기`가 동작한다

</details>
