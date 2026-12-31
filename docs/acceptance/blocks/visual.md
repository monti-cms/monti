# 확장 비주얼 블록 4종 (`codeExplorer` · `chart` · `math` · `mermaid`) 인수 조건 (2B-2)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §5의 2B-2단계(`@monti-cms/blocks/chart`, `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/blocks/styles.css`) 인수 조건이다. 진입점 의존 경계(`./chart`의 React/UI 비의존, `./react`의 `@monti-cms/ui` 비의존)는 §3의 `lint:deps`·`biome.json`이 강제한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 파일 트리 순수 로직 (`BLK-TRE`) | 파일 경로 목록을 등장 순서대로 정규화해 폴더·파일 트리로 만들고 파일·상위 폴더 목록과 정규화 경로를 계산한다 | 빈 경로, `..` 상위 이탈, 코드가 든 폴더(`/` 끝), 중복 경로, 파일/폴더 이름 충돌은 `rejected`로 분리 |
| Chart DSL 파서 · 정규화 (`BLK-CHT`) | `bh2980_blog` 호환 문법으로 4종 차트와 옵션·데이터 표를 검증·정규화하고 한국어 오류 메시지를 만든다 | 잘못된 첫 줄, 미지원 타입, `pie` 직교 옵션, 중복 `series`, 허용 외 색, 빈/비숫자 셀(빈 줄 뒤 원본 줄 번호), `min >= max`, 프로토타입 키 자체 속성 보존 |
| 비주얼 진입점 계약 (`BLK-VEX`) | `./chart` 순수 export와 `./react` 재내보내기, `./admin` 10종 `editorComponents` 완결을 검증한다 | `EditorBlockComponentsFor<typeof blocks>` 10키 완결 및 동일 참조 |
| 블로그 `CodeExplorer` (`BLK-CEX`) | 파일 트리 탐색·데스크톱과 좁은 화면 접기 토글·키보드·복사를 제공한다 | 사이트 `codeBlock` 오버라이드 보존, 거절 파일 탐색기 아래 표시, 평문 경로, 빈 자식 무예외 |
| 블로그 `ChartBlock` (`BLK-CBK`) | 순수 React SVG 도판 스타일 4종 차트와 옵션·범례·호버 툴팁을 렌더링한다 | 빈 데이터·합계 0 이하 파이(부동소수점·대용량 포함)·상수 계열 유한 좌표, 문법 오류 `role="alert"`, HTML 라벨 평문 |
| 블로그 `MathBlock` · `MermaidBlock` (`BLK-MTH`, `BLK-MMD`) | KaTeX 수식과 지연 로드 Mermaid SVG(테마 동기화)를 안전하게 렌더링한다 | KaTeX `trust: false`·길이 상한·오류 폴백, Mermaid `strict`·XSS 차단·다중 인스턴스·역순 완료·언마운트 정리 |
| 어드민 비주얼 편집기 (`BLK-VED`) | `@monti-cms/ui` 기반 `CodeExplorerEditor`와 인라인 `ChartEditor`·`MathEditor`·`MermaidEditor`가 `<MontiAdmin />`에서 동작한다 | 거절 경로 `★` 차단·중복 수정 시 `open` 보존, Mermaid 오류 중 직전 SVG 유지, 단계별 1회 되돌리기, `readOnly` 쓰기 차단 |

---

## 1. 파일 트리 순수 로직 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-TRE-1</code></strong> 정상 파일 경로와 빈 폴더를 등장 순서대로 정규화된 트리로 만든다</summary>

- **전제**: `./src//app/page.tsx`, `src/app/layout.tsx`, 빈 폴더 `docs/`, 코드 없는 `README.md` 목록이 있다
- **행동**: `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`를 호출한다
- **결과**:
  - `BLK-TRE-1.1` `./`·중복 `/`·`.`이 정리되어 등장 순서대로 트리가 구성되고 빈 폴더 `docs/`가 폴더 노드로 포함되며 `README.md`는 `selectable: false`이다
  - `BLK-TRE-1.2` `filesOf(tree)` 경로 목록이 `["src/app/page.tsx", "src/app/layout.tsx", "README.md"]`, `ancestorsOf("src/app/page.tsx")`가 `["src", "src/app"]`, `normalizePath("./src//app/page.tsx")`가 `"src/app/page.tsx"`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-TRE-2</code></strong> 비어 있거나 상위로 이탈하거나 중복·충돌하는 경로는 트리를 깨뜨리지 않고 분리한다</summary>

- **전제**: 정상 경로 `src/app/page.tsx`와 함께 빈 경로 `""`, 상위 이탈 `../secret.ts`·`src/../a.ts`, 코드가 든 폴더 `src/dir/`, 중복 파일 `src/app/page.tsx`, 폴더와 같은 이름의 파일 `src/app`, 파일 아래의 파일 `src/app/page.tsx/child.ts`가 있다
- **행동**: `buildTree`와 `normalizePath("../secret.ts")`를 호출한다
- **결과**:
  - `BLK-TRE-2.1` 7개 비정상·충돌 항목의 인덱스가 모두 `rejected`에 담기고 정상 트리는 그대로 유지된다
  - `BLK-TRE-2.2` `normalizePath("../secret.ts")`는 `null`을 반환한다

</details>

---

## 2. Chart DSL 파서 · 정규화 (`unit`, `@monti-cms/blocks/chart`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CHT-1</code></strong> 4종 차트와 옵션이 정상 스펙으로 정규화된다</summary>

- **전제**: 다중 시리즈 `bar`(`show-values`), `line`(`hide-grid`, `hide-y-axis`), `area`(`y-range 0 100`)와 다중 항목 `pie` 소스가 있다
- **행동**: 각 소스에 `parseChartDsl`과 `normalizeChartDsl`을 호출한다
- **결과**:
  - `BLK-CHT-1.1` `bar`·`line`·`area`는 `CartesianChartSpec`(`showTooltip: true`, `showLegend: true` 및 지정 옵션)으로 정규화된다
  - `BLK-CHT-1.2` `pie`는 `yRange` 없는 `PieChartSpec`(`series: []`, `showTooltip: true`, `showLegend: true`)으로 정규화된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CHT-2</code></strong> 문법 오류마다 빈 줄을 건너뛰지 않은 원본 줄 번호와 오류 코드·한국어 메시지를 돌려준다</summary>

- **전제**: 잘못된 첫 줄(`first_line`), 미지원 타입(`unsupported_type`), `pie`의 `y-range`(`pie_option`), 중복 `series`(`series_duplicate`), 허용 외 색(`series_color`), 알 수 없는 헤더(`unknown_header`), `data` 누락(`data_required`), 빈 셀(`number_empty`), `data` 중간 빈 줄 뒤의 비숫자 셀(`number_invalid`), 역전 범위 `y-range 100 50`(`y_range_order`) 오류 소스 10건이 있다
- **행동**: 각 소스에 `parseChartDsl`, `normalizeChartDsl`, `chartErrorMessage`를 호출한다
- **결과**:
  - `BLK-CHT-2.1` 10건 모두 `spec` 없이 정확한 원본 줄 번호(`line`)와 오류 코드(`code`)를 반환한다
  - `BLK-CHT-2.2` 각 오류에 대한 `chartErrorMessage`가 비어 있지 않은 한국어 문장을 반환한다

</details>

<details>
<summary><strong><code>BLK-CHT-3</code></strong> 프로토타입 속성 이름의 열 헤더도 프로토타입을 오염시키지 않고 자체 속성으로 보존한다</summary>

- **전제**: `__proto__`, `constructor`, `toString` 열 헤더를 사용한 정상 `bar` 소스가 있다
- **행동**: `parseChartDsl`과 `normalizeChartDsl`을 호출한다
- **결과**:
  - `BLK-CHT-3.1` `Object.prototype`이 오염되지 않고 각 행의 `Object.hasOwn`으로 세 열의 값이 모두 보존된다

</details>

---

## 3. 비주얼 진입점 계약 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VEX-1</code></strong> `@monti-cms/blocks/chart`와 `@monti-cms/blocks/react`가 Chart DSL과 파일 트리 함수를 계약대로 내보낸다</summary>

- **전제**: `@monti-cms/blocks/chart`와 `@monti-cms/blocks/react`가 준비되어 있다
- **행동**: 두 진입점의 공개 export와 동일 참조 여부를 확인한다
- **결과**:
  - `BLK-VEX-1.1` `./chart`가 `parseChartDsl`, `normalizeChartDsl`, `chartErrorMessage`, `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor`를 내보내고 `./react`가 이를 동일 참조로 re-export한다
  - `BLK-VEX-1.2` `./react`가 `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`를 내보낸다

</details>

<details>
<summary><strong><code>BLK-VEX-2</code></strong> `@monti-cms/blocks/admin`이 10종 블록 전체의 에디터 컴포넌트를 내보낸다</summary>

- **전제**: `@monti-cms/blocks/admin`과 `EditorBlockComponentsFor<typeof blocks>`가 준비되어 있다
- **행동**: `editorComponents`의 키 목록과 타입 호환성을 확인한다
- **결과**:
  - `BLK-VEX-2.1` `editorComponents`가 `EditorBlockComponentsFor<typeof blocks>`를 충족하며 10종(`callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`, `codeExplorer`, `chart`, `math`, `mermaid`)을 모두 함수로 내보낸다

</details>

---

## 4. 블로그 `CodeExplorer` (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CEX-1</code></strong> `CodeExplorer`가 초기 `open` 파일을 열고 클릭·폴더 접기·키보드 탐색·복사를 처리한다</summary>

- **전제**: `open: "./src//blocks.tsx"`와 `src/config.ts`, `src/blocks.tsx` 코드 블록을 담은 `codeExplorer`를 넓은 화면(`1280×900`)에서 `<MontiDoc />`로 렌더링했다
- **행동**: 초기 활성 패널을 확인하고 복사 버튼 클릭, 파일 클릭, 폴더 접기, WAI-ARIA `tree` 키보드 이동(`ArrowDown`/`ArrowUp`/`ArrowLeft`/`ArrowRight`/`Home`/`End`/`Enter`)을 실행한다
- **결과**:
  - `BLK-CEX-1.1` 초기에는 `src/blocks.tsx` 패널만 보이고 나머지는 DOM에 `hidden`으로 유지된다
  - `BLK-CEX-1.2` 복사 버튼이 활성 파일의 코드를 클립보드에 기록하고, 클릭·폴더 접기·키보드 이동으로 활성 파일이 전환된다

</details>

<details>
<summary><strong><code>BLK-CEX-2</code></strong> 데스크톱과 좁은 화면 모두 토글 버튼으로 파일 트리를 접고 펼칠 수 있다</summary>

- **전제**: 파일 2개가 담긴 `codeExplorer`를 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 넓은 화면(`1280×900`)에서 토글 버튼을 누르고, 좁은 화면(`480×800`)으로 줄여 초기 상태와 토글 펼침을 확인한다
- **결과**:
  - `BLK-CEX-2.1` 넓은 화면에서 토글 버튼(`aria-expanded`, `aria-controls`)으로 파일 트리가 접히고 펼쳐진다
  - `BLK-CEX-2.2` 좁은 화면에서는 파일 트리가 초기에 접혀 있고 토글로 펼쳐진다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CEX-3</code></strong> 사이트 `codeBlock` 오버라이드와 거절된 파일이 보존되고 HTML 경로와 빈 자식도 안전하게 렌더링된다</summary>

- **전제**: 사이트 커스텀 `components.codeBlock`과 함께 `<img src=x>.ts` 경로와 거절 경로 `../bad.ts`를 담은 `codeExplorer`, 그리고 빈 `children: []` `codeExplorer`를 `<MontiDoc />`로 렌더링했다
- **행동**: 각 코드 패널, 경로 텍스트, 거절 파일 영역의 DOM을 확인한다
- **결과**:
  - `BLK-CEX-3.1` 사이트 커스텀 `codeBlock` 오버라이드가 유지되고 `<img src=x>.ts`는 `<img>` 없이 평문으로만 표시된다
  - `BLK-CEX-3.2` 거절된 `../bad.ts` 코드 블록은 탐색기 아래에 유실 없이 표시되고 빈 `codeExplorer`는 예외 없이 렌더링된다

</details>

---

## 5. 블로그 `ChartBlock` (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CBK-1</code></strong> 4종 차트가 순수 SVG 도판 스타일로 그려지고 옵션·범례·호버 툴팁이 동작한다</summary>

- **전제**: 다중 시리즈 `bar`(`show-values`), `line`(`hide-grid`, `hide-y-axis`), `area`, 다중 항목 `pie` 차트 4건을 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 각 차트의 `<svg>`·범례·옵션 반영을 확인하고 `bar` 막대에 호버/포커스를 올린다
- **결과**:
  - `BLK-CBK-1.1` 4종 차트가 모두 `<svg>`로 그려지고 다중 시리즈/조각의 범례가 표시된다
  - `BLK-CBK-1.2` `bar`의 점선 가로 눈금·`show-values` 라벨·호버 툴팁과 `line`의 `hide-grid`·`hide-y-axis`가 화면에 반영된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CBK-2</code></strong> 빈 데이터·합계 0 이하 파이·상수 계열과 대용량·극단 수치에서도 오류나 비유한 좌표 없이 렌더링된다</summary>

- **전제**: 빈 `data`, 상수 `50` `line`, 합계가 0인 파이 모음(정수·부동소수점·`2**55`·혼합 진법·극소 지수·14만 행·5만 자리 소수), 합계가 아주 조금 큰 파이(`Number.MAX_VALUE`·`Number.MIN_VALUE` 등)를 `<MontiDoc />`로 렌더링했다
- **행동**: 각 차트의 빈 상태·SVG 조각 수·좌표 유한성과 5만 자리 소수 합산 실행 시간을 확인한다
- **결과**:
  - `BLK-CBK-2.1` 빈 `data`와 합계 0 이하 파이 모음은 모두 `"표시할 데이터가 없어요"` 빈 상태로 표시되고 `NaN`/`Infinity` SVG 속성이 없다
  - `BLK-CBK-2.2` 합계가 미세하게 양수이거나 `Number.MAX_VALUE`인 파이와 상수 `line`은 예외 없이 유한 SVG로 그려지며 14만 행·5만 자리 소수도 지연이나 예외 없이 끝난다

</details>

<details>
<summary><strong><code>BLK-CBK-3</code></strong> 문법 오류 차트는 줄 번호별 오류 안내를 표시하고 HTML 라벨은 평문으로만 그린다</summary>

- **전제**: 문법 오류 차트 1건과 라벨에 `"<img src=x onerror=alert(1)>"`이 들어 있는 정상 `bar` 차트 1건을 `<MontiDoc />`로 렌더링했다
- **행동**: 오류 카드와 `bar` 차트의 DOM을 확인한다
- **결과**:
  - `BLK-CBK-3.1` 문법 오류 차트는 `role="alert"`에 줄 번호별 오류를 표시한다
  - `BLK-CBK-3.2` HTML 라벨은 `<img>` 없이 평문으로만 렌더링된다

</details>

---

## 6. 블로그 `MathBlock` · `MermaidBlock` (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-MTH-1</code></strong> 정상 수식은 KaTeX로 렌더링되고 빈 수식은 출력되지 않는다</summary>

- **전제**: 정상 수식 `E = mc^2`와 빈 수식 `""` `math` 블록 2건을 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 각 블록의 DOM을 확인한다
- **결과**:
  - `BLK-MTH-1.1` 정상 수식은 `.katex`로 렌더링되고 빈 수식은 DOM에 출력되지 않는다

</details>

<details>
<summary><strong><code>BLK-MMD-1</code></strong> 여러 Mermaid 다이어그램이 독립적으로 그려지고 다크 테마 전환 시 함께 갱신된다</summary>

- **전제**: 서로 다른 정상 다이어그램 2건의 `mermaid` 블록을 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 두 `<svg>`의 ID 격리를 확인한 뒤 `.dark` 클래스를 토글한다
- **결과**:
  - `BLK-MMD-1.1` 두 블록이 서로 다른 ID와 각자의 `<svg>`를 독립적으로 렌더링하고 `.dark` 전환 시 오류 없이 갱신된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-MTH-2</code></strong> 위험한 수식 명령은 실행 가능한 링크를 만들지 않고 문법 오류와 길이 상한 초과는 원문 폴백으로 표시한다</summary>

- **전제**: `\href{javascript:alert(1)}{click}`, 문법 오류 `\frac{1}{`, `20_000`자 초과 `math` 블록 3건을 `<MontiDoc />`로 렌더링했다
- **행동**: 각 블록의 DOM을 확인한다
- **결과**:
  - `BLK-MTH-2.1` `\href{javascript:...}` 수식에 `a[href^="javascript:"]`가 생성되지 않는다
  - `BLK-MTH-2.2` 문법 오류와 `20_000`자 초과 수식은 예외 없이 `<pre><code>` 원문 폴백으로 표시된다

</details>

<details>
<summary><strong><code>BLK-MMD-2</code></strong> 위험한 Mermaid 입력은 스크립트와 이벤트를 차단하고 문법 오류와 길이 상한 초과는 평문 오류를 표시한다</summary>

- **전제**: `<script>`·`javascript:` 클릭을 포함한 입력, 문법 오류 `flowchart ???`, `50_000`자 초과 `mermaid` 블록 3건을 `<MontiDoc />`로 렌더링했다
- **행동**: 각 블록의 DOM과 전역 상태를 확인한다
- **결과**:
  - `BLK-MMD-2.1` 위험 입력에서도 DOM에 `<script>`, `on*` 속성, `javascript:` 링크나 전역 부작용이 없다
  - `BLK-MMD-2.2` 문법 오류와 `50_000`자 초과 입력은 스택 트레이스 없는 평문 `role="alert"`를 표시한다

</details>

<details>
<summary><strong><code>BLK-MMD-3</code></strong> Mermaid 요청이 역순으로 끝나거나 언마운트 뒤 완료되어도 화면과 임시 DOM을 오염시키지 않는다</summary>

- **전제**: 렌더 완료 순서를 제어할 수 있는 `MermaidBlock`이 있다
- **행동**: 첫 번째 요청이 끝나기 전에 두 번째 소스로 바꾸고 두 번째가 먼저 반영된 뒤 첫 번째를 완료시키며, 진행 중 요청이 남은 상태로 언마운트한 뒤 완료시킨다
- **결과**:
  - `BLK-MMD-3.1` 두 번째 결과가 표시된 뒤 첫 번째 요청이 늦게 완료되어도 최신 SVG가 덮어쓰이지 않는다
  - `BLK-MMD-3.2` 언마운트 뒤 요청이 완료되어도 결과나 임시 Mermaid DOM(`#d...`)이 남지 않는다

</details>

---

## 7. 어드민 비주얼 편집기 (`browser`, 공개 `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VED-1</code></strong> `CodeExplorerEditor`에서 파일 전환·트리 접기·빈 파일과 거절 파일 편집이 동작하고 중복 거절 수정이 기본 파일을 건드리지 않는다</summary>

- **전제**: `open: "src/config.ts"`와 자식 4개(`src/config.ts`, `src/blocks.tsx`, 중복 거절 `./src//config.ts`, 상위 이탈 `../bad.ts`)가 담긴 초안 글을 공개 `<MontiAdmin />`에서 열었다
- **행동**: `src/blocks.tsx` 코드 입력과 트리 접기 토글을 확인한 뒤, 거절 자식에서 `★` 차단을 확인하고 `./src//config.ts`를 `src/dup.ts`로 바꿔 저장·삭제하며 `../bad.ts`를 `src/fixed.ts`로 고치고 `+`로 만든 빈 파일에 첫 글자를 입력한다
- **결과**:
  - `BLK-VED-1.1` 파일 클릭 시 해당 `codeBlock`에 입력이 기록되고 파일 트리 접기/펼치기가 동작하며 거절 자식과 새 빈 파일도 사이드바에서 열어 편집할 수 있다
  - `BLK-VED-1.2` 거절 경로에서는 `★`로 기본 파일을 지정할 수 없고, 중복 거절 `./src//config.ts`를 수정·삭제해도 원래 기본 파일의 `open: "src/config.ts"`가 유지된다

</details>

<details>
<summary><strong><code>BLK-VED-2</code></strong> `CodeExplorerEditor`의 기본 파일 이름 수정·파일 추가·기본 파일 지정·삭제가 저장되고 각 단계를 한 번에 되돌릴 수 있다</summary>

- **전제**: `open: "src/config.ts"`와 `src/config.ts`, `src/blocks.tsx` 자식이 담긴 초안 글을 공개 `<MontiAdmin />`에서 열었다
- **행동**: 기본 파일 경로를 `src/site.ts`로 수정해 저장·1회 `되돌리기`, `+` 파일 추가 저장·1회 `되돌리기`, `src/blocks.tsx`를 `★` 기본 파일 지정 저장·1회 `되돌리기`, 다시 `★` 지정 후 삭제 저장·1회 `되돌리기`를 차례로 실행한다
- **결과**:
  - `BLK-VED-2.1` 각 단계의 변경(`title`+`open` 동기화, 파일 추가, `open` 변경, 삭제 시 `open: undefined`)이 저장 요청에 반영된다
  - `BLK-VED-2.2` 각 단계 직후 1회 `되돌리기`로 바로 전 상태가 정확히 복구된다

</details>

<details>
<summary><strong><code>BLK-VED-3</code></strong> `ChartEditor`가 본문 폭 인라인 편집과 실시간 미리보기·오류 안내·접기·1회 되돌리기를 처리한다</summary>

- **전제**: 유효한 `bar` 차트가 담긴 초안 글을 공개 `<MontiAdmin />`에서 열었다
- **행동**: 소스 편집을 열어 잘못된 DSL로 `role="alert"`를 확인한 뒤 유효한 `line` 차트로 1회 교체·저장하고 `접기` 후 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-VED-3.1` 인라인 `<Textarea>`가 열리고 잘못된 입력 시 `role="alert"`, 유효 `line` 교체 시 실시간 SVG 갱신, `접기` 시 완성 차트만 남는다
  - `BLK-VED-3.2` 교체한 `attrs.source`가 저장되고 1회 `되돌리기`로 직전의 잘못된 DSL `attrs.source`가 복구된다

</details>

<details>
<summary><strong><code>BLK-VED-4</code></strong> `MathEditor`와 `MermaidEditor`가 인라인 실시간 미리보기·오류 중 직전 SVG 유지·1회 되돌리기를 처리한다</summary>

- **전제**: 유효한 `math`(`E = mc^2`)와 `mermaid` 블록이 담긴 초안 글을 공개 `<MontiAdmin />`에서 열었다
- **행동**: `math` 소스를 새 수식으로 1회 교체·저장·1회 `되돌리기` 및 문법 오류를 확인하고, `mermaid`에서 문법 오류 입력 중 직전 `<svg>` 유지와 `role="alert"`를 확인한 뒤 새 유효 다이어그램으로 1회 교체·저장·1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-VED-4.1` 두 블록 모두 인라인 `<Textarea>`와 실시간 미리보기가 동작하고 문법 오류 시 `role="alert"`를 표시하며 `mermaid`는 오류 중에도 직전 정상 `<svg>`를 유지한다
  - `BLK-VED-4.2` 각 1회 교체 결과가 저장되고 1회 `되돌리기`로 직전 `attrs.source`가 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-VED-5</code></strong> 발행본 보기에서는 비주얼 블록 4종의 쓰기 컨트롤이 모두 숨겨지고 탐색기 거절 파일이 프레임 아래에 유지된다</summary>

- **전제**: `codeExplorer`(거절 경로 포함), `chart`, `math`, `mermaid`가 담긴 `바뀜` 상태 글을 열어 `발행본 보기`로 전환했다
- **행동**: 4종 블록의 컨트롤 표시 여부와 탐색기 트리 접기·거절 파일 위치를 확인한다
- **결과**:
  - `BLK-VED-5.1` 탐색기의 `+`·경로 입력·`★`·삭제 버튼과 `chart`·`math`·`mermaid`의 소스 편집 토글·`<Textarea>`가 모두 숨겨진다
  - `BLK-VED-5.2` 탐색기 트리 탐색·접기 토글은 유지되고 거절 파일은 트리를 접어도 탐색기 프레임 아래에 그대로 보인다

</details>
