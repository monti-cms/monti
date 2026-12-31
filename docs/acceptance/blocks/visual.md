# 확장 비주얼 블록 4종 (`codeExplorer` · `chart` · `math` · `mermaid`) 인수 조건 (2B-2)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §5의 2B-2단계(`@monti-cms/blocks/chart`, `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/blocks/styles.css`) 인수 조건이다. 진입점 의존 경계(`./chart`의 React/UI 비의존, `./react`의 `@monti-cms/ui` 비의존)는 §3의 `lint:deps`·`biome.json`이 강제한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| `codeExplorer` 트리 순수 로직 (`unit`) | 파일 경로 목록을 등장 순서 기반 폴더·파일 트리로 정규화해 구성하고, 파일 목록·상위 폴더 목록·`open` 정규화 경로를 계산한다 | 빈 경로, `..` 상위 경로 이탈, 코드가 든 폴더(`/` 끝), 중복 경로, 파일/폴더 이름 충돌은 `rejected`로 분리 |
| `chart` DSL 파서·정규화 (`unit`) | `bh2980_blog`(`77e473b5`) 호환 문법으로 `bar`·`line`·`area`·`pie` DSL과 옵션·데이터 표를 검증·정규화하고 오류 메시지를 만든다(빈 줄 뒤 원본 줄 번호 보정 · 프로토타입 키 자체 속성 보존 포함) | 잘못된 첫 줄, 미지원 타입, `pie`의 직교 옵션, 중복 `series`, 허용 외 색 토큰, 빈/비숫자 셀(빈 줄 뒤 포함), `min >= max` 범위, 프로토타입 키 컬럼명 자체 속성 보존 |
| 진입점 계약 (`unit`) | `@monti-cms/blocks/chart` 순수 export와 `./react` 재내보내기, `./admin`의 10종 `editorComponents` 완결을 검증한다 | `EditorBlockComponentsFor<typeof blocks>` 10키 완결 및 동일 참조 re-export |
| 블로그 렌더링 (`<MontiDoc />`, `browser`) | `CodeExplorer`(트리 탐색·데스크톱/좁은 화면 접기·키보드·복사), `ChartBlock`(순수 SVG 도판 4종·옵션·범례·툴팁), `MathBlock`(KaTeX), `MermaidBlock`(지연 로드 SVG·테마 동기화)을 렌더링한다 | 거절 경로·사이트 `codeBlock` 오버라이드 보존, 빈 자식/빈 데이터/합계 0 파이/상수 계열 유한 SVG, XSS 평문 렌더, KaTeX `trust: false`·크기 상한·오류 폴백, Mermaid `strict`·SVG DOM 안전·요청 경합·언마운트 정리·다중 인스턴스 격리 |
| 어드민 편집기 UI (`<MontiAdmin />`, `browser`) | `@monti-cms/ui` 기반 `CodeExplorerEditor`(빈 파일·거절 경로 포함 편집·트리 접기·추가/경로수정/기본파일/삭제)와 `ChartEditor`·`MathEditor`·`MermaidEditor`(본문 폭 인라인 소스 편집 + 실시간 미리보기)가 동작한다 | `발행본 보기`(`readOnly`) 쓰기 차단, Mermaid 타이핑 중 직전 정상 SVG 유지 + 오류 표시, 문법 오류 `role="alert"`, 단계별 저장 및 1회 `되돌리기` |

---

## 1. 순수 로직 · 진입점 계약 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VIS-1</code></strong> 파일 경로 목록을 등장 순서대로 정규화된 폴더·파일 트리로 만들고 잘못되거나 충돌하는 경로는 유실 없이 분리한다</summary>

- **전제**: ① 정상 파일·빈 폴더 목록(`./src//app/page.tsx`, `src/app/layout.tsx`, `docs/`, 코드 없는 `README.md`), ② 경계 입력(빈 경로 `""`, 상위 이탈 `../secret.ts`, `src/../a.ts`, 코드가 든 폴더 `src/dir/`, 중복 파일 `src/app/page.tsx`, 이미 폴더인 경로와 같은 이름의 파일 `src/app`, 이미 파일인 경로 아래의 파일 `src/app/page.tsx/child.ts`)이 있다
- **행동**: `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`를 호출한다
- **결과**:
  - `BLK-VIS-1.1` 정상 경로는 `./`·중복 `/`·`.`이 정리되어 등장 순서대로 폴더·파일 트리가 만들어지며, 빈 폴더 `docs/`는 폴더 노드로 포함되고 코드 없는 `README.md`는 `selectable: false`가 되며, `filesOf(tree)`의 경로 목록이 `["src/app/page.tsx", "src/app/layout.tsx", "README.md"]`, `ancestorsOf("src/app/page.tsx")`가 `["src", "src/app"]`, `normalizePath("./src//app/page.tsx")`가 `"src/app/page.tsx"`를 반환한다
  - `BLK-VIS-1.2` 빈 경로, `..` 상위 이탈 경로, 코드가 든 폴더, 중복 경로, 파일·폴더 이름 충돌 항목은 트리를 깨뜨리지 않고 인덱스가 모두 `rejected`에 담기며, `normalizePath("../secret.ts")`는 `null`을 반환한다

</details>

<details>
<summary><strong><code>BLK-VIS-2</code></strong> Chart DSL 파서와 정규화가 4종 차트와 옵션을 검증·정규화하고 문법 오류마다 줄 번호와 오류 코드를 반환한다</summary>

- **전제**: ① 정상 다중 시리즈 `bar`·`line`·`area`(`show-values`·`hide-grid`·`hide-y-axis`·`y-range 0 100` 포함)와 다중 항목 `pie`(`label`·`value`·`data`) 소스, ② 오류 소스 모음(잘못된 첫 줄 `first_line`, 미지원 타입 `unsupported_type`, `pie`에 `y-range` 지정 `pie_option`, 중복 `series` 키 `series_duplicate`, 허용 외 색 토큰 `series_color`, 알 수 없는 헤더 `unknown_header`, `data` 누락 `data_required`, 빈 셀 `number_empty`, `data` 중간 빈 줄 뒤에 놓인 비숫자 셀 `number_invalid`, 역전 범위 `y-range 100 50` `y_range_order`), ③ `__proto__`·`constructor`·`toString` 열 헤더를 포함한 정상 `bar` 소스가 있다
- **행동**: 각 소스에 `parseChartDsl`, `normalizeChartDsl`, `chartErrorMessage`를 호출한다
- **결과**:
  - `BLK-VIS-2.1` 정상 `bar`·`line`·`area`는 `CartesianChartSpec`(`options: { showTooltip: true, showLegend: true, showValues, hideGrid, hideYAxis, yRange }`)으로, `pie`는 `yRange` 없는 `PieChartSpec`(`options: { showTooltip: true, showLegend: true }`, `series: []`)으로 정규화되며, `__proto__`·`constructor`·`toString` 열 헤더도 `Object.prototype`을 오염시키지 않고 각 행의 자체 속성(`Object.hasOwn`)으로 값이 보존된다
  - `BLK-VIS-2.2` 각 오류 소스는 `spec` 없이 `data` 중간 빈 줄을 건너뛰지 않은 정확한 원본 줄 번호(`line`)와 오류 코드(`code`)를 반환하고 `chartErrorMessage`가 비어 있지 않은 한국어 안내 문장을 돌려준다

</details>

<details>
<summary><strong><code>BLK-VIS-3</code></strong> `@monti-cms/blocks/chart`, `./react`, `./admin`이 Chart DSL과 비주얼 4종 컴포넌트·10종 에디터 UI 계약을 충족한다</summary>

- **전제**: `@monti-cms/blocks`, `@monti-cms/blocks/chart`, `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`이 준비되어 있다
- **행동**: 각 진입점의 런타임 export와 `EditorBlockComponentsFor<typeof blocks>` 타입 호환성을 확인한다
- **결과**:
  - `BLK-VIS-3.1` `@monti-cms/blocks/chart`가 `parseChartDsl`, `normalizeChartDsl`, `chartErrorMessage`, `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor`를 내보내고 `@monti-cms/blocks/react`가 이를 동일 참조로 re-export하며 `parsePath`·`normalizePath`·`buildTree`·`filesOf`·`ancestorsOf`도 함께 내보낸다
  - `BLK-VIS-3.2` `@monti-cms/blocks/admin`의 `editorComponents`가 `EditorBlockComponentsFor<typeof blocks>`를 충족하며 정확히 10종(`callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`, `codeExplorer`, `chart`, `math`, `mermaid`)을 모두 함수로 내보낸다

</details>

---

## 2. 블로그 렌더링 · 보안 경계 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VIS-4</code></strong> `<MontiDoc />`의 `CodeExplorer`가 파일 트리 탐색·데스크톱과 좁은 화면 접기 토글·복사·키보드 이동과 거절·오버라이드·빈 자식 경계를 처리한다</summary>

- **전제**: ① `open: "./src//blocks.tsx"`와 4개 코드 블록(`src/config.ts`, `src/blocks.tsx`, `<img src=x>.ts`, 거절 경로 `../bad.ts`)을 담은 `codeExplorer`(사이트 `components.codeBlock` 커스텀 오버라이드 포함), ② `children: []`인 빈 `codeExplorer`를 `<MontiDoc />`와 `styles.css`로 렌더링한다
- **행동**: 넓은 화면(`1280×900`)에서 초기 활성 파일·거절 경로·사이트 `codeBlock` 오버라이드·평문 경로 표시와 복사 버튼 클릭을 확인한 뒤, 파일 클릭·폴더 접기·WAI-ARIA `tree` 키보드 이동(`ArrowDown`/`ArrowUp`/`ArrowLeft`/`ArrowRight`/`Home`/`End`/`Enter`)·상단 **파일 트리 접기/펼치기 토글 버튼**을 조작하고, 이어서 좁은 화면(`480×800`)에서 초기 접힘 상태와 토글 펼침을 확인한다
- **결과**:
  - `BLK-VIS-4.1` 초기에는 정규화 `open`과 일치하는 `src/blocks.tsx` 패널만 보이고 나머지는 DOM에 `hidden`으로 유지되며, 복사 버튼이 활성 파일의 평문 코드를 클립보드에 기록하고, 파일 클릭·폴더 접기·WAI-ARIA 키보드 이동으로 활성 파일이 전환된다
  - `BLK-VIS-4.2` 넓은 화면에서 토글 버튼(`aria-expanded`, `aria-controls`)으로 파일 트리가 접히고 펼쳐지며, 좁은 화면(`480×800`)에서는 파일 트리가 초기에 접혀 있고 토글로 펼쳐진다
  - `BLK-VIS-4.3` 사이트 `codeBlock` 오버라이드가 유지되고, `<img src=x>.ts` 경로는 `<img>` 없이 평문으로만 표시되며, 거절된 `../bad.ts` 코드 블록은 탐색기 아래에 유실 없이 표시되고 빈 `codeExplorer`는 예외 없이 렌더링된다

</details>

<details>
<summary><strong><code>BLK-VIS-5</code></strong> `<MontiDoc />`의 `ChartBlock`이 4종 차트를 순수 SVG 도판 스타일로 렌더링하고 옵션·범례·호버 툴팁과 빈·특이 데이터·오류·XSS 경계를 처리한다</summary>

- **전제**: ① 다중 시리즈 `bar`(`show-values`), `line`(`hide-grid`, `hide-y-axis`), `area`, 다중 항목 `pie` 차트 4건, ② 빈 `data` 표·합계 0 `pie`·모든 값이 `50`인 상수 `line` 차트 3건, ③ 문법 오류 차트 1건, ④ 라벨에 `"<img src=x onerror=alert(1)>"`이 들어 있는 정상 `bar` 차트 1건을 `<MontiDoc />`와 `styles.css`로 렌더링한다
- **행동**: 각 차트의 `<svg>`·도판 스타일(점선 가로 눈금 `stroke-dasharray`, `hide-grid` 눈금 숨김, `hide-y-axis` 축 숨김, `show-values` 값 라벨, 바깥 테두리 상자 없음)·범례·SVG 좌표 유한성을 확인하고 `bar` 막대에 호버/포커스를 올려 툴팁을 확인한다
- **결과**:
  - `BLK-VIS-5.1` 4종 차트가 모두 `<svg>`로 그려지고 다중 시리즈/조각(`options.showLegend`)의 범례가 표시되며, `bar`의 점선 가로 눈금·`show-values` 라벨·호버 툴팁과 `line`의 `hide-grid`·`hide-y-axis` 옵션이 화면에 반영된다
  - `BLK-VIS-5.2` 빈 `data`·합계 0 `pie`·상수 `line` 차트에서 예외나 `NaN`/`Infinity` SVG 속성이 발생하지 않고 안전한 빈 상태 또는 유한 좌표로 표시되며, 문법 오류 차트는 `role="alert"`에 줄 번호별 오류를 표시하고 HTML 라벨은 `<img>` 없이 평문으로만 렌더링된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-VIS-6</code></strong> `<MontiDoc />`의 `MathBlock`과 `MermaidBlock`이 KaTeX·Mermaid를 안전하게 렌더링하고 위험 명령·크기 상한·요청 경합·다중 인스턴스·언마운트 정리를 처리한다</summary>

- **전제**: ① 정상 수식(`E = mc^2`), 빈 수식(`""`), 위험 명령 수식(`\href{javascript:alert(1)}{click}`), 문법 오류 수식(`\frac{1}{`), `20_000`자 초과 수식 5건의 `math` 블록, ② 서로 다른 정상 다이어그램 2건(`flowchart LR\n  A[초안] --> B[발행]`, `flowchart LR\n  C[검토] --> D[완료]`), 위험 입력(`flowchart LR\n  A["<script>window.__mmdXss=1</script>"] --> B\n  click A "javascript:alert(1)"`), 문법 오류(`flowchart ???`), `50_000`자 초과 입력 5건의 `mermaid` 블록을 `<MontiDoc />`와 `styles.css`로 렌더링한다
- **행동**: 각 블록의 DOM 안전성·렌더 결과를 확인하고, `.dark` 클래스를 토글한다. 이어서 Mermaid 렌더 완료 순서를 제어해 ① 첫 번째 렌더 요청이 완료되기 전에 두 번째 소스로 교체하고 두 번째 요청이 먼저 완료되어 화면에 반영된 뒤 첫 번째 요청을 완료시키며, ② 진행 중인 렌더 요청이 남은 상태로 컴포넌트를 언마운트한 뒤 그 요청을 완료시킨다
- **결과**:
  - `BLK-VIS-6.1` 정상 `math`는 `.katex`로 렌더되고 빈 `math`는 출력되지 않으며, `\href{javascript:...}` 수식은 실행 가능한 `javascript:` 링크(`a[href^="javascript:"]`)를 만들지 않고, 문법 오류와 `20_000`자 초과 `math`는 예외 없이 안전한 평문 `<pre><code>` 폴백으로 표시된다
  - `BLK-VIS-6.2` 두 정상 `mermaid` 블록은 서로 다른 ID와 각자의 `<svg>`를 독립적으로 렌더하며 `.dark` 전환 시 오류 없이 갱신되고, 위험 입력에서도 DOM에 `<script>`·`on*` 속성·`javascript:` 링크나 전역 부작용(`window.__mmdXss`)이 없으며, 문법 오류와 `50_000`자 초과 입력은 스택 트레이스 없는 평문 `role="alert"`를 표시한다
  - `BLK-VIS-6.3` 두 번째 요청이 먼저 표시된 뒤 첫 번째 요청이 늦게 완료되어도 화면의 최신 SVG가 이전 결과로 덮어쓰이지 않으며, 언마운트 뒤 진행 중 요청이 완료되어도 결과나 임시 Mermaid DOM(`#d...`)이 남지 않는다

</details>

---

## 3. 어드민 편집기 UI (`browser`, 공개 `<MontiAdmin />` + `@monti-cms/blocks/admin`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VIS-7</code></strong> `<MontiAdmin />`의 `CodeExplorerEditor`가 빈 파일·거절 경로 편집·트리 접기·파일 추가·경로 수정·기본 파일 지정·삭제와 단계별 되돌리기·읽기 전용을 처리한다</summary>

- **전제**: `@monti-cms/blocks/admin`과 `styles.css`가 연결된 공개 `<MontiAdmin />`에서 `codeExplorer`(`open: "src/config.ts"`, 자식 `codeBlock` 4개: `src/config.ts`, `src/blocks.tsx`, 중복 거절 `./src//config.ts`, 상위 이탈 거절 `../bad.ts`)가 담긴 `바뀜` 상태 글(발행본 포함)을 연다
- **행동**: 초안에서 ① `src/blocks.tsx`를 눌러 코드를 입력하고 파일 트리 접기/펼치기를 확인한 뒤, ② 거절 자식 `./src//config.ts`와 `../bad.ts`에서 `★` 버튼이 비활성화/숨김인지 확인하고, `./src//config.ts`의 이름을 `src/dup.ts`로 바꿔 저장(`open: "src/config.ts"` 불변 확인)한 뒤 삭제(다시 `open: "src/config.ts"` 불변 확인)하며 `../bad.ts`를 `src/fixed.ts`로 고쳐 저장한다. ③ 기본 파일 `src/config.ts`의 경로를 `src/site.ts`로 수정해 저장한 뒤 1회 `되돌리기`로 `title`·`open` 동시 복구를 확인하고, ④ `+`로 빈 새 파일을 추가해 저장한 뒤 1회 `되돌리기`로 추가 취소를 확인하고 다시 `+`로 추가해 곧바로 첫 글자를 입력한다. ⑤ `src/blocks.tsx`를 `★` 기본 파일로 지정해 저장·1회 `되돌리기`(`open: "src/config.ts"` 복구)를 확인한 뒤, 다시 `★`로 지정하고 삭제해 저장·1회 `되돌리기`(`src/blocks.tsx`와 `open: "src/blocks.tsx"` 동시 복구)를 확인하고, ⑥ `발행본 보기`로 전환한다
- **결과**:
  - `BLK-VIS-7.1` 파일 클릭 시 해당 `codeBlock`으로 초점이 옮겨져 입력이 기록되고, 거절 경로 자식과 `+`로 방금 만든 빈 파일도 사이드바에서 열어 경로 수정·첫 글자 입력을 할 수 있으며, 거절 경로에서는 `★`로 `open`을 지정할 수 없고 중복 거절 자식(`./src//config.ts`)을 수정·삭제해도 원래 기본 파일의 `open: "src/config.ts"`가 유지되며, 파일 트리 접기/펼치기 토글이 동작한다
  - `BLK-VIS-7.2` 기본 파일 경로 수정(`title`+`open` 동기화), `+` 파일 추가, `★` 기본 파일 지정, 기본 파일 삭제(`open: undefined` 동기화)가 각각 저장 요청에 반영되고 각 단계 직후 1회 `되돌리기`로 해당 단계 바로 전 상태가 정확히 복구된다
  - `BLK-VIS-7.3` `발행본 보기`에서는 `+` 추가·경로 편집 input·`★`·삭제 버튼이 숨겨지고 트리 탐색과 트리 접기 토글만 유지된다

</details>

<details>
<summary><strong><code>BLK-VIS-8</code></strong> `<MontiAdmin />`의 `ChartEditor`·`MathEditor`·`MermaidEditor`가 본문 폭 인라인 소스 편집과 실시간 미리보기·오류 안내·단계별 되돌리기·읽기 전용을 처리한다</summary>

- **전제**: `@monti-cms/blocks/admin`과 `styles.css`가 연결된 공개 `<MontiAdmin />`에서 유효한 초기 소스를 가진 `chart`(`bar`), `math`(`E = mc^2`), `mermaid`(`flowchart LR\n  A[초안] --> B[발행]`) 블록이 담긴 `바뀜` 상태 글(발행본 포함)을 연다
- **행동**: 초안에서 ① `chart` 소스 편집을 열어 잘못된 DSL로 `role="alert"`를 확인한 뒤 유효한 `line` 차트 소스로 1회 교체·저장하고 `접기`로 완성 차트만 남는 것을 확인한 다음, 1회 `되돌리기`로 직전의 잘못된 DSL `attrs.source`가 복구되는지 확인한다. ② `math` 소스 편집을 열어 새 수식으로 1회 교체해 실시간 `.katex` 갱신·저장·1회 `되돌리기`(초기 `E = mc^2` 복구)와 문법 오류 `role="alert"`를 확인하며, ③ `mermaid` 소스 편집을 열어 문법 오류 입력 중 직전 정상 `<svg>` 유지와 `role="alert"`를 확인한 뒤 새 유효 다이어그램으로 1회 교체·저장·1회 `되돌리기`(직전 오류 `attrs.source` 복구)를 확인하고, ④ `발행본 보기`로 전환한다
- **결과**:
  - `BLK-VIS-8.1` 세 블록 모두 팝업이 아닌 본문 인라인 `@monti-cms/ui` `<Textarea>`로 열리고, 유효 입력 시 위 미리보기(차트 SVG·KaTeX·Mermaid SVG)가 실시간 갱신되며, 문법 오류 시 `role="alert"`가 표시되고 `mermaid`는 오류 중에도 직전 정상 `<svg>`를 유지하며 `접기` 시 입력칸이 닫히고 완성 결과만 남는다
  - `BLK-VIS-8.2` `chart`·`math`·`mermaid` 각각의 1회 교체 결과가 저장 요청의 `attrs.source`에 반영되고 각 교체 직후 1회 `되돌리기`로 교체 직전 `attrs.source`가 복구되며, `발행본 보기`에서는 소스 편집 토글과 `<Textarea>`가 표시되지 않는다

</details>
