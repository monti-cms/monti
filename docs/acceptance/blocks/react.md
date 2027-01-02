# 확장 블록 · 마크 React 기본 디자인 · 에디터 UI 인수 조건 (2B-1)

[`docs/refactor/blocks.md`](../../refactor/blocks.md)의 2B-1단계(`@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/blocks/styles.css`) 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 열 너비 계산 (`BLK-COL`) | 쉼표 구분 열 너비 비율(`"60,40"` 등)을 숫자 배열과 CSS 그리드 템플릿(`minmax(0, Nfr)`)으로 변환한다 | 빈 문자열, 개수 불일치, 0·음수·`NaN`·`Infinity`, CSS 주입 문자열, `count <= 0`, 잘못된 배열은 안전 폴백 |
| 진입점 계약 (`BLK-EXP`) | `./react`는 순수 블로그 `blocks`·`marks`·`components`·개별 컴포넌트·헬퍼를, `./admin`은 이에 더해 `@monti-cms/ui` 기반 `editorComponents`·`editorMarks`를 내보낸다 | 루트·`./react` 순수성 유지, 공개 export 실존 및 `RenderComponentsFor`·`EditorBlockComponentsFor`·`EditorMarkConfigsFor` 타입 충족 |
| 블로그 렌더링 (`BLK-BLG`) | 확정 디자인(`callout` D안, `collapsible` 위아래 선만, `tabs` 글자 밑줄 탭, `columns` 다단 그리드, `tooltip`, `color` 라이트·다크 토큰)을 렌더링한다 | 허용 밖 `tone`·`color`·`background`·프로토타입 키 무시/폴백, 빈 `tabs`·빈 `columns` 무예외, HTML 평문 렌더 |
| 공개 블록 문구 (`BLK-LBL`) | 공개 문서의 블록·마크가 사이트별 문구로 표시된다 | 한국어 기본값, 문서 데이터·기존 동작 유지, 페이지 간 문구 격리 |
| 어드민 블록 편집기 (`BLK-EDT`) | `@monti-cms/ui` 기반 `callout`·`collapsible`·`tabs`+`tab`·`columns`+`column`의 인플레이스 편집이 실제 `<MontiAdmin />`에서 동작한다 | 제목 IME 조합 `Enter` 차단, `발행본 보기`(`readOnly`) 쓰기 차단 |
| 어드민 마크 편집기 (`BLK-MRK`) | `TooltipEditor`(고정 2줄 `<Textarea>` + `<Button>`)와 `ColorEditor`(2줄 동심원 스와치)가 실제 `<MontiAdmin />`에서 동작한다 | 공백·빈 툴팁 `role="alert"` 거절, IME 조합 차단, 혼합 선택 색 비우기 시 남은 조각 보존 + 1회 되돌리기 |

---

## 1. 열 너비 계산 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-COL-1</code></strong> 유효한 열 너비 비율 문자열을 숫자 배열과 그리드 템플릿으로 변환한다</summary>

- **전제**: `"60,40"`(`count = 2`)과 `" 1.5 , 2.5 , 1 "`(`count = 3`)이 있다
- **행동**: 각 입력에 `parseColumnWidths(value, count)`와 `columnsGridTemplate(widths, count)`를 호출한다
- **결과**:
  - `BLK-COL-1.1` `"60,40"`은 `[60, 40]`과 `"minmax(0, 60fr) minmax(0, 40fr)"`을 반환한다
  - `BLK-COL-1.2` `" 1.5 , 2.5 , 1 "`은 `[1.5, 2.5, 1]`과 `"minmax(0, 1.5fr) minmax(0, 2.5fr) minmax(0, 1fr)"`을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-COL-2</code></strong> 잘못된 비율 문자열·CSS 주입 문자열·비정상 배열은 균등 분할로 안전하게 폴백한다</summary>

- **전제**: 잘못된 문자열(`""`, `undefined`, 개수 불일치 `"60,40"` with `count = 3`, `"-10,50"`, `"0,100"`, `"NaN,50"`, `"Infinity,50"`, CSS 주입 `"60,40; background:url(x)"`)과 직접 넘길 잘못된 배열(`[0, 50]`, `[-1, 50]`, `[Number.NaN, 50]`, 길이 불일치 `[60]`)이 있다
- **행동**: 각 입력에 `parseColumnWidths`와 `columnsGridTemplate`을 호출한다
- **결과**:
  - `BLK-COL-2.1` 모든 잘못된 문자열에서 `parseColumnWidths`는 `null`을 반환한다
  - `BLK-COL-2.2` `null`이나 잘못된 배열을 넘겨도 `columnsGridTemplate`은 `"repeat(N, minmax(0, 1fr))"`을 반환한다

</details>

<details>
<summary><strong><code>BLK-COL-3</code></strong> 열 개수가 0 이하이면 빈 템플릿을 돌려준다</summary>

- **전제**: `count = 0`과 `count = -1`이 있다
- **행동**: `parseColumnWidths("60,40", count)`와 `columnsGridTemplate([60, 40], count)`를 호출한다
- **결과**:
  - `BLK-COL-3.1` `parseColumnWidths`는 `null`, `columnsGridTemplate`은 `""`을 반환한다

</details>

---

## 2. 진입점 계약 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-EXP-1</code></strong> `@monti-cms/blocks/react`가 정의·컴포넌트·헬퍼를 계약에 맞게 내보낸다</summary>

- **전제**: `@monti-cms/blocks`, `@monti-cms/blocks/react`, `@monti-cms/render`의 `RenderComponentsFor`가 준비되어 있다
- **행동**: `@monti-cms/blocks/react`의 런타임 export와 `RenderComponentsFor<typeof blocks, typeof marks>` 타입 호환성을 확인한다
- **결과**:
  - `BLK-EXP-1.1` `blocks`, `marks`, `CALLOUT_TONES`, `COLOR_NAMES`와 개별 정의 12종(`callout`..`color`)이 `@monti-cms/blocks`와 동일한 참조이다
  - `BLK-EXP-1.2` `components`가 `RenderComponentsFor<typeof blocks, typeof marks>`를 충족하며 2B-1 필수 커스텀 키 12개를 모두 포함하고 개별 컴포넌트 12종과 `parseColumnWidths`·`columnsGridTemplate`이 런타임에 존재한다

</details>

<details>
<summary><strong><code>BLK-EXP-2</code></strong> `@monti-cms/blocks/admin`이 공용 export와 에디터 전용 컴포넌트·마크 구성을 내보낸다</summary>

- **전제**: `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/admin`의 `EditorBlockComponentsFor`·`EditorMarkConfigsFor`가 준비되어 있다
- **행동**: `@monti-cms/blocks/admin`의 런타임 export와 타입 호환성을 확인한다
- **결과**:
  - `BLK-EXP-2.1` `blocks`, `marks`, `components`가 `@monti-cms/blocks/react`와 동일한 참조이다
  - `BLK-EXP-2.2` `editorComponents`가 `EditorBlockComponentsFor<typeof blocks>`를 충족하며 2B-1 6종(`callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`)이 모두 함수로 존재한다
  - `BLK-EXP-2.3` `editorMarks`가 `EditorMarkConfigsFor<typeof marks>`를 충족하며 `tooltip`·`color` 각각에 `icon`, `label`, `Editor`가, `codeRef`에 `icon`, `label`, `available`, `onAction`, `Card`, `DraftView`, `ReadView`, `diagnose`가, `codeTip`·`codeFold`에 `scope: "code"`가 존재한다

</details>

---

## 3. 블로그 기본 컴포넌트 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-BLG-1</code></strong> 콜아웃이 둥근 모서리와 톤 테두리로 그려지고 제목이 없으면 기본 이름표 없이 본문을 바로 놓는다</summary>

- **전제**: 제목 있는 `tip`, 제목 없이 본문만 있는 `info`, 제목·자식 없는 `note`, 허용 밖 `tone: "__proto__"` 콜아웃을 담은 `Doc`을 `<MontiDoc doc={doc} components={components} />`와 `styles.css`로 렌더링했다
- **행동**: 각 콜아웃의 역할·속성·계산 스타일과 본문 구조를 확인한다
- **결과**:
  - `BLK-BLG-1.1` 모든 콜아웃이 `role="note"`, `1px` 테두리, `10px` 둥근 모서리를 갖고 허용 밖 `tone`은 `"note"`로 폴백한다
  - `BLK-BLG-1.2` 제목이 없는 콜아웃은 기본 이름표(`NOTE`/`TIP`/`참고` 등)를 붙이지 않고 아이콘 옆에 본문을 바로 놓는다
  - `BLK-BLG-1.3` 자식이 없는 콜아웃에는 `.monti-block-callout-body`가 생성되지 않는다

</details>

<details>
<summary><strong><code>BLK-BLG-2</code></strong> 접기 블록이 위아래 구분선만 둔 네이티브 `<details>`로 초기 상태와 클릭 토글을 처리한다</summary>

- **전제**: `defaultOpen: true`와 `defaultOpen: false`인 `collapsible` 2개를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 초기 열림 상태와 테두리 스타일을 확인하고 `<summary>`를 클릭한다
- **결과**:
  - `BLK-BLG-2.1` 바깥 좌우 테두리 없이 위아래 구분선만 있고 `defaultOpen` 초기 상태가 반영된다
  - `BLK-BLG-2.2` `<summary>`를 클릭하면 열림·닫힘이 전환된다

</details>

<details>
<summary><strong><code>BLK-BLG-3</code></strong> 다단 블록이 넓은 화면에서는 비율대로 나란히, 좁은 화면에서는 한 열로 배치되고 빈 자식과 잘못된 비율을 안전하게 처리한다</summary>

- **전제**: `widths: "60,40"`, 잘못된 `widths: "1fr; color:red"`, 빈 `children: []`인 `columns` 3개를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 넓은 화면과 좁은 화면에서 각 `columns`의 그리드 배치를 확인한다
- **결과**:
  - `BLK-BLG-3.1` 넓은 화면에서 `"60,40"`은 `minmax(0, 60fr) minmax(0, 40fr)` 2열로, 잘못된 비율은 균등 2열로 배치된다
  - `BLK-BLG-3.2` 좁은 화면에서는 1열로 배치되고 빈 `columns`는 예외 없이 렌더링된다

</details>

<details>
<summary><strong><code>BLK-BLG-4</code></strong> 탭 블록이 상자 없는 글자 밑줄 탭으로 초기 탭·클릭·키보드 이동과 빈 탭 목록을 처리한다</summary>

- **전제**: `defaultValue: "npm"`과 3개 탭(`pnpm`, `npm`, `bun`)을 가진 `tabs`와 빈 `children: []` `tabs`를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 초기 활성 탭과 숨겨진 패널 DOM을 확인한 뒤 `ArrowRight`, `Home`, `End` 키와 탭 클릭으로 전환한다
- **결과**:
  - `BLK-BLG-4.1` 초기에는 `"npm"` 탭만 `aria-selected="true"`이고 나머지 패널은 DOM에 `hidden`으로 유지된다
  - `BLK-BLG-4.2` `ArrowRight`, `Home`, `End` 키와 탭 클릭으로 활성 탭과 초점(`tabIndex={0}`)이 이동하고 빈 `tabs`는 예외 없이 렌더링된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-BLG-5</code></strong> 툴팁 마크가 포커스·`Escape`로 여닫히고 HTML 문자열을 평문으로만 표시한다</summary>

- **전제**: 설명에 `"<img src=x onerror=alert(1)>"`이 들어 있는 `tooltip` 마크를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 툴팁 트리거에 포커스한 뒤 `Escape`를 누른다
- **결과**:
  - `BLK-BLG-5.1` 트리거가 `aria-describedby`로 `role="tooltip"`을 가리키며 포커스 시 열리고 `Escape`로 닫힌다
  - `BLK-BLG-5.2` 말풍선 안에 `<img>` 요소가 생성되지 않고 원문이 평문으로만 표시된다

</details>

<details>
<summary><strong><code>BLK-BLG-6</code></strong> 글자 색 마크가 라이트·다크 토큰으로 전환되고 허용 목록 밖 프로토타입 키는 무시한다</summary>

- **전제**: 유효한 `{ color: "blue", background: "yellow" }`와 허용 밖 `{ color: "__proto__", background: "constructor" }` 마크를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 라이트와 다크 테마에서 각 마크의 속성과 계산 색상을 확인한다
- **결과**:
  - `BLK-BLG-6.1` 유효한 마크에만 `data-color`·`data-background`가 붙고 라이트·다크 테마에 따라 계산 색상이 바뀐다
  - `BLK-BLG-6.2` 허용 밖 프로토타입 키에는 `data-color`와 `data-background`가 모두 붙지 않는다

</details>

---

## 4. 어드민 블록 편집기 (`browser`, 공개 `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-EDT-1</code></strong> 편집기에서 콜아웃 제목과 톤을 그 자리에서 고칠 수 있고 IME 조합 중 `Enter`는 초점을 잃지 않는다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `callout`이 담긴 초안 글을 열었다
- **행동**: `callout` 제목 칸에서 IME 조합 중(`isComposing`) `Enter`를 누른 뒤 제목을 입력하고 톤을 `tip`으로 바꿔 저장한다
- **결과**:
  - `BLK-EDT-1.1` IME 조합 중 `Enter`에서 초점이 이탈하지 않는다
  - `BLK-EDT-1.2` 저장 요청에 수정된 제목과 `tone: "tip"`이 반영된다

</details>

<details>
<summary><strong><code>BLK-EDT-2</code></strong> 편집기에서 접기 블록을 여닫고 제목과 처음 펼침 설정을 바꿀 수 있다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `collapsible`(`defaultOpen: false`)이 담긴 초안 글을 열었다
- **행동**: 접기 블록을 펼쳐 제목을 수정하고 `처음 펼침`을 켠 뒤 저장한다
- **결과**:
  - `BLK-EDT-2.1` 화면에서 접힘·펼침이 전환된다
  - `BLK-EDT-2.2` 저장 요청에 수정된 제목과 `defaultOpen: true`가 반영된다

</details>

<details>
<summary><strong><code>BLK-EDT-3</code></strong> 편집기에서 탭을 전환하면 선택이 보이는 패널로 옮겨지고 기본 탭 이름 동기화·추가·삭제가 저장된다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `tabs`+`tab` 2개(`defaultValue: "첫 탭"`)가 담긴 초안 글을 열었다
- **행동**: 첫 탭 본문에 커서를 둔 상태에서 둘째 탭을 클릭해 글을 입력하고, 첫 탭으로 돌아가 이름을 `"바뀐 탭"`으로 고친 뒤 `+`로 탭을 추가하고 둘째 탭을 삭제해 저장한다
- **결과**:
  - `BLK-EDT-3.1` 둘째 탭 클릭 뒤 입력한 글이 둘째 탭 본문에 기록된다
  - `BLK-EDT-3.2` 기본 탭 이름 변경 시 `tab.attrs.label`과 `tabs.attrs.defaultValue`가 함께 `"바뀐 탭"`으로 갱신된다
  - `BLK-EDT-3.3` `+` 탭 추가와 탭 삭제가 저장 요청에 반영된다

</details>

<details>
<summary><strong><code>BLK-EDT-4</code></strong> 편집기에서 다단 블록의 열들이 나란히 서고 비율 변경과 열 추가가 저장된다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 `columns`+`column` 2개(`widths: "60,40"`)가 담긴 초안 글을 열었다
- **행동**: 두 열의 화면 좌표를 확인한 뒤 비율을 변경하고 `+`로 열을 추가해 저장한다
- **결과**:
  - `BLK-EDT-4.1` 두 열이 편집기에서 같은 행에 나란히 배치된다
  - `BLK-EDT-4.2` 비율 변경과 `+` 열 추가가 저장 요청에 반영된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-EDT-5</code></strong> 발행본 보기에서는 블록과 마크의 모든 쓰기 컨트롤이 숨겨지고 문서가 바뀌지 않는다</summary>

- **전제**: `callout`, `collapsible`, `tabs`+`tab`, `columns`+`column`, `tooltip`·`color` 마크가 담긴 `바뀜` 상태 글을 열어 `발행본 보기`로 전환했다
- **행동**: 각 블록·마크 영역을 확인하고 텍스트 선택과 마크 클릭을 시도한다
- **결과**:
  - `BLK-EDT-5.1` 톤 선택, 편집 가능한 제목 입력, `+` 추가, 삭제, 비율 변경 컨트롤이 모두 숨겨진다
  - `BLK-EDT-5.2` `TooltipEditor`, `ColorEditor`, 커서 `MarkCard`가 열리지 않고 저장 요청이 발생하지 않는다

</details>

---

## 5. 어드민 마크 편집기 (`browser`, 공개 `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-MRK-1</code></strong> 툴팁 편집기에서 줄바꿈 설명을 적용하고 커서 카드로 수정·제거·1회 되돌리기를 할 수 있다</summary>

- **전제**: `@monti-cms/blocks/admin`이 연결된 공개 `<MontiAdmin />`에서 일반 문단이 담긴 초안 글을 열었다
- **행동**: 글자를 선택해 `툴팁`으로 헤더 없는 2줄 `Textarea`를 열고 `Shift+Enter` 줄바꿈 설명을 `Enter`로 적용한 뒤 커서를 넣어 `MarkCard`에서 수정·`제거`·1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-MRK-1.1` `Shift+Enter` 줄바꿈과 `Enter` 적용으로 `tooltip` 마크가 본문에 저장된다
  - `BLK-MRK-1.2` 커서 진입 `MarkCard`에서 수정과 `제거`가 동작하고 1회 `되돌리기`로 직전 상태가 복구된다

</details>

<details>
<summary><strong><code>BLK-MRK-2</code></strong> 글자 색 편집기에서 색을 바꿀 때 기존 추가 속성이 보존된다</summary>

- **전제**: `{ color: "red", background: "yellow", extra: "keep" }`이 붙은 조각이 있는 초안 글을 열었다
- **행동**: 그 조각을 선택해 `ColorEditor` 2줄 스와치에서 글자 색을 `"blue"`로 바꾸고 저장한다
- **결과**:
  - `BLK-MRK-2.1` `ColorEditor`가 헤더 없이 `글자`·`배경` 2줄 스와치로 열린다
  - `BLK-MRK-2.2` 글자 색이 `"blue"`로 바뀌고 기존 `extra: "keep"`이 그대로 보존된다

</details>

<details>
<summary><strong><code>BLK-MRK-3</code></strong> 혼합 선택에서 한쪽 색을 비우면 남은 색 조각은 보존되고 마지막 색을 비우면 마크가 제거되며 각 단계를 한 번에 되돌릴 수 있다</summary>

- **전제**: 앞 조각에 `{ color: "red" }`만, 뒤 조각에 `{ color: "red", background: "yellow", extra: "keep" }`이 붙은 문단이 담긴 초안 글을 열었다
- **행동**: 앞·뒤 조각을 함께 선택해 `글자` 행의 `기본`을 눌러 저장·1회 `되돌리기`를 확인한 뒤, 다시 `글자` 기본을 적용하고 뒤 조각의 `배경` 행 `기본`을 눌러 저장·1회 `되돌리기`를 확인한다
- **결과**:
  - `BLK-MRK-3.1` 혼합 선택에서 `글자` 기본 선택 시 앞 조각의 마크만 제거되고 뒤 조각의 `{ background: "yellow", extra: "keep" }`은 유지된다
  - `BLK-MRK-3.2` 뒤 조각의 마지막 `배경` 색을 비우면 `extra: "keep"`이 있어도 마크가 제거되고, 각 단계 직후 1회 `되돌리기`로 직전 상태가 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-MRK-4</code></strong> 툴팁 편집기는 빈 값·공백 전용 입력을 오류로 거절하고 IME 조합 중 `Enter`는 제출하지 않는다</summary>

- **전제**: 초안 글에서 글자를 선택해 `TooltipEditor`를 열었다
- **행동**: 빈 문자열 `""` 제출, 공백 전용 `"   "` 제출, IME 조합 중 `Enter` 입력을 시도한다
- **결과**:
  - `BLK-MRK-4.1` `""`과 `"   "` 제출 시 `role="alert"` 오류가 표시되고 마크가 적용되지 않는다
  - `BLK-MRK-4.2` IME 조합 중 `Enter`는 제출하지 않는다

</details>


---

## 6. 공개 블록 문구 (`unit`, `browser`, 공개 `<MontiDoc />`)

<details>
<summary><strong><code>BLK-LBL-1</code></strong> 공개 문서의 블록과 마크에 사이트의 문구를 적용하고 기존 결과를 유지한다</summary>

- **전제**: 제목 없는 접기, 이름 없는 탭과 이름을 지정한 탭, 코드 블록·코드 접기·주석·파일 탐색기, 차트 4종·빈 차트·오류 차트가 포함된 문서와 한국어 기본 구성, 자체 영어 문구 및 일부만 지정한 구성이 있다
- **행동**: `createComponents({ labels })`를 사용해 각 문서를 서버 렌더링하고 `createCodeBlock`과 기본 컴포넌트도 그린다
- **결과**:
  - `BLK-LBL-1.1` 지정한 문구가 접기 제목, 탭 이름, 코드 복사·접기·주석·파일 탐색기 접근 가능한 이름과 제목, 차트 종류 접근 가능한 이름·빈 상태·줄 번호별 오류에 표시되며 문구의 마크업은 평문이다
  - `BLK-LBL-1.2` 문구를 지정하지 않거나 일부만 지정한 구성에서는 기존 한국어 기본값이 유지되고, 서로 다른 언어 구성이 서로의 문구를 바꾸지 않는다
  - `BLK-LBL-1.3` 작성자가 지정한 제목·탭 이름·주석·코드·차트 데이터와 기존 `defaultValue`에 따른 선택 탭은 문구 변경 전과 동일하다

</details>

<details>
<summary><strong><code>BLK-LBL-2</code></strong> 공개 문서의 상호작용 뒤에 나오는 문구도 사이트의 구성에 따른다</summary>

- **전제**: 자체 문구를 지정한 실제 `<MontiDoc />`에 코드 블록, 코드 접기, 파일 탐색기, 코드 연결, 그릴 수 없는 Mermaid가 있다
- **행동**: 복사를 성공·실패시키고, 숨긴 글자와 파일 트리를 여닫으며, 코드 연결의 포인터 미리보기와 터치 시트에서 전체 코드 보기·닫기·복귀를 수행하고 Mermaid의 오류/길이 제한을 발생시킨다
- **결과**:
  - `BLK-LBL-2.1` 복사 성공·실패 상태와 접기/펼치기 버튼의 이름과 제목이 지정한 문구로 표시되고 기존 상호작용이 동작한다
  - `BLK-LBL-2.2` 코드 연결 미리보기의 접근 가능한 이름과 전체 코드 보기·닫기·복귀 문구가 지정한 문구로 표시되며 기존 이동·복귀가 동작한다
  - `BLK-LBL-2.3` Mermaid 줄 번호·실패·길이 제한 안내는 지정한 문구를 사용하고 Mermaid 자체의 오류 원문은 그대로 표시한다

</details>
