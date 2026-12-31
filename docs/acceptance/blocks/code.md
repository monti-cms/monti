# 고급 코드 블록 엔진 · 블로그 `CodeBlock` · `CodeRef` 인수 조건 (3A)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §6의 3A단계(`@monti-cms/blocks`, `@monti-cms/blocks/code`, `@monti-cms/blocks/react`, `@monti-cms/blocks/styles.css`) 인수 조건이다. 진입점 의존 경계(루트·`./chart`의 `shiki` 비의존, `./code`의 React/UI 비의존, `./react`의 `@monti-cms/ui` 비의존)는 §3의 `lint:deps`·`biome.json`이 강제한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 코드 마크 계약 · 진입점 (`BLK-CMK`) | `codeRef`·`codeTip`·`codeFold`와 동결 묶음 `codeMarks`, `./react`·`./admin`의 16키 `components`·팩토리가 `validateDoc`·MDX JSX·`RenderComponentsFor`와 호환된다 | 빈 `block`/`anchor`/`text`, `open: false`, 기존 2종 `marks` 불변 |
| 코드 검증 · 줄 이동 (`BLK-CVL`) | `codeProblems`가 줄·글자 효과와 규칙을 검증하고, `moveLineEffects`·`moveLineRules`가 편집에 따라 효과를 이동한다 | `start < 0`·비정수·범위 초과, 교차·동일 시작 접기(정상 중첩 허용), 빈/공백/중복 앵커, 프로토타입 키, 잘못된 규칙·마크 거절 |
| 정규식 규칙 계산 (`BLK-CRL`) | `ruleRegex`·`ruleRanges`가 문서 전체·한 줄 규칙의 일치 오프셋을 반환한다 | 빈/길이 초과/문법 오류 패턴, 허용 외 플래그, 빈 문자열 매칭·역참조·중첩/인접 반복 수량자(ReDoS) 거절, 길이 0 매칭·서로게이트 전진, `MAX_RULE_MATCHES`·`MAX_RULE_CODE_CHARS` 상한 |
| 사이트 코드 설정 (`BLK-CST`) | `codeBlockSettings`가 기본 26종 언어·듀얼 테마·6종 줄 효과·도구 토글과 사이트 덮어쓰기를 병합한다 | 잘못된 효과 이름 및 예약 이름(`collapse`, `anchor`) 오류 거절 |
| Shiki · Monti 표기 왕복 (`BLK-CNT`) | `readFence`·`writeFence`·`readMeta`·`writeMeta`·`resolveCodeBlock`이 Shiki 표기·Monti 주석·메타를 읽고 왕복한다 | 언어별 주석 + `//` 폴백, `title` 이스케이프, `lnum=false` 해제, 명시 속성 우선순위, 구조화 블록의 리터럴 주석 보존 |
| Shiki 듀얼 테마 하이라이터 (`BLK-CSH`) | `codeHighlighter`·`colorsOf`가 `shiki/core` JS 엔진으로 듀얼 테마 토큰을 동기·지연 생성하고 서버 SSR HTML을 출력한다 | 클라이언트 경계 props JSON 직렬화, 동시 중복 `load` 1회 공유 및 실패 후 재시도, 알 수 없는 테마·언어·`MAX_HIGHLIGHT_CHARS`·`MAX_HIGHLIGHT_LINE_CHARS` 폴백, SSR HTML XSS 평문 |
| 코드 링크 해석 (`BLK-CLK`) | `codeBlocksByRef`·`resolveCodeRef`·`brokenCodeRefs`·`codeLineId`가 번역 매핑(`blockLinks`)을 포함해 링크를 해석한다 | 직접 ID 우선, 자체 속성만 조회, 고립 서로게이트 안전 단사 `codeLineId`, 끊긴 링크 검출, 32단계 초과 중첩 방어 |
| 블로그 `CodeBlock` (`BLK-CUI`) | `<MontiDoc />`에서 지연 하이라이트·제목·줄 번호·줄 효과 6종·`<details>` 접기·글자 효과 6종·주석 목록·순수 코드 복사를 렌더링한다 | `CodeExplorer` 내부 중복 헤더·테두리·복사 제거, HTML 평문 툴팁, 언어 전환 경합·언마운트 정리 |
| 블로그 `CodeRef` (`BLK-CRF`) | `<MontiDoc />`의 `CodeRef`가 화면 안 강조, 화면 밖 데스크톱 팝오버·터치 대화상자, 숨긴 패널 펼침 이동·복귀를 제공한다 | 끊긴 링크 일반 글자 폴백, 다중 문서 `scope` 격리, 직접 ID 우선, 특수문자 셀렉터 방어, 미리보기 XSS 평문 |

---

## 1. 코드 마크 계약 · 진입점 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CMK-1</code></strong> 코드 전용 마크 3종을 기존 마크 묶음과 분리해 동결된 묶음으로 제공한다</summary>

- **전제**: `@monti-cms/blocks`의 `marks`, `codeMarks`, `codeRef`, `codeTip`, `codeFold`와 `@monti-cms/blocks/react`, `@monti-cms/blocks/admin`이 준비되어 있다
- **행동**: 각 진입점의 마크 묶음 구성과 동결 상태를 확인한다
- **결과**:
  - `BLK-CMK-1.1` `marks`는 기존 2종(`tooltip`, `color`)을 그대로 유지한다
  - `BLK-CMK-1.2` `codeMarks`는 `codeRef`, `codeTip`, `codeFold` 3종을 개별 export와 동일한 참조로 순서대로 담는다
  - `BLK-CMK-1.3` `codeMarks`와 각 마크 정의 객체가 모두 `Object.isFrozen` 참이다
  - `BLK-CMK-1.4` `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`이 `codeMarks`, `codeRef`, `codeTip`, `codeFold`를 루트와 동일한 참조로 re-export한다

</details>

<details>
<summary><strong><code>BLK-CMK-2</code></strong> 유효한 코드 전용 마크 3종은 문서 검증을 통과한다</summary>

- **전제**: `codeRef`(`{ block: "b1", anchor: "c1" }`), `codeTip`(`{ text: "설명" }`), `codeFold`(`{ open: true }` 1건과 속성 없음 1건)를 사용한 `Doc`이 있다
- **행동**: `validateDoc(doc, { blocks, marks: [...marks, ...codeMarks] })`를 실행한다
- **결과**:
  - `BLK-CMK-2.1` 반환된 문제 목록이 빈 배열이다

</details>

<details>
<summary><strong><code>BLK-CMK-3</code></strong> 코드 전용 마크 3종은 MDX로 직렬화하고 다시 읽어도 속성 값과 타입이 유지된다</summary>

- **전제**: 문단 안에 `codeRef`, `codeTip`, `codeFold`(`open: true` 1건과 속성 없음 1건)가 모두 들어 있는 `Doc`이 있다
- **행동**: `toMdx(doc)`로 직렬화한 문자열을 `readMarkdown(mdx, { blocks, marks: [...marks, ...codeMarks] })`로 다시 읽는다
- **결과**:
  - `BLK-CMK-3.1` `result.kept`가 빈 배열이다
  - `BLK-CMK-3.2` `validateDoc(result.doc, { blocks, marks: [...marks, ...codeMarks] })`가 빈 배열을 반환한다
  - `BLK-CMK-3.3` 복원된 3종 마크의 속성 값과 타입(`open: true` 불리언 포함)이 원래 문서와 일치한다

</details>

<details>
<summary><strong><code>BLK-CMK-4</code></strong> 블로그와 관리자 진입점이 코드 블록과 코드 마크를 포함한 16개 컴포넌트와 팩토리를 내보낸다</summary>

- **전제**: `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`이 준비되어 있다
- **행동**: 두 진입점의 `components`, 개별 컴포넌트, 팩토리 함수와 `RenderComponentsFor` 타입 호환성을 확인한다
- **결과**:
  - `BLK-CMK-4.1` `components`가 `RenderComponentsFor<typeof blocks, readonly [...typeof marks, ...typeof codeMarks]>`를 충족하며 16개 키(10종 블록 + 5종 마크 + 내장 `codeBlock`)를 모두 함수로 담는다
  - `BLK-CMK-4.2` `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin` 모두 `CodeBlock`, `CodeRef`, `createCodeBlock`, `createComponents`를 동일한 참조로 내보낸다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CMK-5</code></strong> 필수 속성이 비어 있거나 허용되지 않은 값을 넣은 코드 전용 마크는 거절한다</summary>

- **전제**: 잘못된 코드 마크 7건(`codeRef` 빈 `block`·누락 `anchor`·빈 `anchor`, `codeTip` 누락 `text`·빈 `text`, `codeFold` `open: false`·`open: "true"`)을 문단에 담은 `Doc`이 있다
- **행동**: `validateDoc(doc, { blocks, marks: [...marks, ...codeMarks] })`를 실행한다
- **결과**:
  - `BLK-CMK-5.1` 잘못된 마크 7건이 모두 각 마크 경로 문제로 보고된다

</details>

---

## 2. 코드 검증 · 줄 이동 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CVL-1</code></strong> 유효한 줄 효과·정상 중첩 접기·커스텀 줄 효과·글자 마크·규칙을 가진 코드 블록은 문제가 없다</summary>

- **전제**: 5줄 코드에 `highlight`, 사이트 커스텀 줄 효과 `"note"`, `end: 5` 끝 줄 효과, 정상 중첩 접기(`0..5` 안의 `1..3`), `anchor` `"c1"`, `bold`·`codeTip`·`codeFold` 마크, 유효한 `document`·`line` 규칙을 담은 `codeBlock`이 있다
- **행동**: `codeProblems(block)`을 호출한다
- **결과**:
  - `BLK-CVL-1.1` `null`을 반환한다

</details>

<details>
<summary><strong><code>BLK-CVL-2</code></strong> 코드 중간에 줄을 넣거나 지우면 줄 효과와 한 줄 규칙이 바뀐 위치로 따라간다</summary>

- **전제**: 4줄 코드에 첫 줄과 셋째 줄을 가리키는 줄 효과들과 셋째 줄 한 줄 규칙이 있다
- **행동**: 첫 줄 앞에 새 줄을 넣는 편집과 둘째 줄을 지우는 편집에 `moveLineEffects`와 `moveLineRules`를 각각 호출한다
- **결과**:
  - `BLK-CVL-2.1` 첫 줄 앞에 줄을 넣으면 첫 줄과 셋째 줄의 효과·규칙이 한 줄씩 아래로 이동한다
  - `BLK-CVL-2.2` 둘째 줄을 지우면 첫 줄 효과는 그대로 남고 셋째 줄의 효과·규칙은 한 줄 위로 이동한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CVL-3</code></strong> 줄 범위를 벗어나거나 정수가 아닌 줄 효과와 잘못된 효과 이름은 문제로 보고한다</summary>

- **전제**: 3줄 코드에 `start: -1`, `start: 1.5`, `end <= start`, `end: 4`(줄 수 초과), 잘못된 효과 이름 `"Bad"`를 각각 담은 `codeBlock` 5개가 있다
- **행동**: 각 블록에 `codeProblems(block)`을 호출한다
- **결과**:
  - `BLK-CVL-3.1` 5개 블록 모두 비어 있지 않은 문제 문자열을 반환한다

</details>

<details>
<summary><strong><code>BLK-CVL-4</code></strong> 서로 교차하거나 같은 줄에서 시작하는 접기는 문제로 보고한다</summary>

- **전제**: 5줄 코드에 서로 교차하는 `collapse`(`0..3`, `2..5`)를 담은 블록과 같은 줄에서 시작하는 `collapse`(`0..2`, `0..4`)를 담은 블록 2개가 있다
- **행동**: 각 블록에 `codeProblems(block)`을 호출한다
- **결과**:
  - `BLK-CVL-4.1` 2개 블록 모두 비어 있지 않은 문제 문자열을 반환한다

</details>

<details>
<summary><strong><code>BLK-CVL-5</code></strong> 이름이 비었거나 중복된 앵커와 허용되지 않은 코드 안 마크는 문제로 보고한다</summary>

- **전제**: 빈 `anchor.id`, 공백 전용 `anchor.id`, 같은 블록 내 중복 `anchor.id`, 코드 안 허용 외 마크 `link`를 각각 담은 `codeBlock` 4개가 있다
- **행동**: 각 블록에 `codeProblems(block)`을 호출한다
- **결과**:
  - `BLK-CVL-5.1` 4개 블록 모두 비어 있지 않은 문제 문자열을 반환한다

</details>

<details>
<summary><strong><code>BLK-CVL-6</code></strong> 형식이 잘못되었거나 코드 줄 밖을 가리키는 규칙은 문제로 보고한다</summary>

- **전제**: 잘못된 `scope`, 허용 외 `name`, 잘못된 `attrs`(`open: false`), 깨진 정규식, 코드 줄 밖을 가리키는 `line` 규칙을 각각 담은 `codeBlock` 5개가 있다
- **행동**: 각 블록에 `codeProblems(block)`을 호출한다
- **결과**:
  - `BLK-CVL-6.1` 5개 블록 모두 비어 있지 않은 문제 문자열을 반환한다

</details>

<details>
<summary><strong><code>BLK-CVL-7</code></strong> 줄이 모두 지워진 효과·규칙과 줄 병합으로 겹치게 된 뒤쪽 접기는 자동으로 제거한다</summary>

- **전제**: 5줄 코드에 둘째 줄에만 걸린 효과·한 줄 규칙과, 둘째 줄을 사이에 둔 두 접기(`0..2`, `2..5`)가 있다
- **행동**: 둘째 줄 전체를 삭제하고 줄을 병합하는 편집에 `moveLineEffects`와 `moveLineRules`를 호출한다
- **결과**:
  - `BLK-CVL-7.1` 줄이 모두 지워진 둘째 줄 효과와 한 줄 규칙이 결과 목록에서 제거된다
  - `BLK-CVL-7.2` 줄 병합으로 시작이 겹치거나 교차하게 된 뒤쪽 `collapse`가 제거되어 남은 접기가 유효하다

</details>

---

## 3. 정규식 규칙 계산 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CRL-1</code></strong> 문서 전체 규칙과 한 줄 규칙이 일치하는 모든 글자 위치를 돌려준다</summary>

- **전제**: `"foo bar\nfoo bar"` 코드와 문서 전체 규칙(`pattern: "foo"`), 둘째 줄 한 줄 규칙(`line: 1`, `pattern: "bar"`)이 있다
- **행동**: 각 규칙에 `ruleRanges(rule, code)`를 호출한다
- **결과**:
  - `BLK-CRL-1.1` 문서 전체 규칙이 `[{ from: 0, to: 3 }, { from: 8, to: 11 }]`을 반환한다
  - `BLK-CRL-1.2` 둘째 줄 한 줄 규칙이 `[{ from: 12, to: 15 }]`를 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CRL-2</code></strong> 비어 있거나 길이 상한을 넘거나 문법이 틀린 패턴과 허용 외 플래그는 거절한다</summary>

- **전제**: 빈 패턴 `""`, `MAX_RULE_PATTERN_CHARS` 초과 패턴, 문법 오류 `"("`, 허용 외 플래그 `"z"`를 가진 규칙 4개가 있다
- **행동**: 각 규칙에 `ruleRegex(rule)`과 `ruleRanges(rule, "abc")`를 호출한다
- **결과**:
  - `BLK-CRL-2.1` 4개 규칙 모두 `ruleRegex`가 `null`을 반환한다
  - `BLK-CRL-2.2` 4개 규칙 모두 `ruleRanges`가 빈 배열 `[]`을 반환한다

</details>

<details>
<summary><strong><code>BLK-CRL-3</code></strong> 빈 문자열에 일치하거나 역참조·중첩·인접 반복 수량자가 들어 있는 위험한 패턴은 거절한다</summary>

- **전제**: 빈 문자열 매칭 `"a*"`, 역참조 `"(\\w+)\\1"`, 중첩 수량자 ReDoS 패턴 `"(a+)+b"`, 인접·연쇄 반복 ReDoS 패턴 `"a*a*a*b"`·`"a+a+b"`·`"\\w+\\w+!"`를 가진 규칙 6개가 있다
- **행동**: 각 규칙에 `ruleRegex(rule)`과 `ruleRanges(rule, "aaaaaaaaaaaaaaaaaaaaaaaaaaaa!")`를 호출한다
- **결과**:
  - `BLK-CRL-3.1` 6개 규칙 모두 `ruleRegex`가 `null`을 반환한다
  - `BLK-CRL-3.2` 6개 규칙 모두 `ruleRanges`가 빈 배열 `[]`을 반환한다

</details>

<details>
<summary><strong><code>BLK-CRL-4</code></strong> 길이 0으로 일치하는 전방탐색과 유니코드 서로게이트 쌍 앞에서도 멈추지 않고 안전하게 끝난다</summary>

- **전제**: 전방탐색 규칙 `"(?=a)"`(기본 플래그)과 서로게이트 쌍 시작 위치(인덱스 0)에 길이 0으로 일치하는 `"(?=😀)"`·`"(?=.)"`(`flags: "u"`) 규칙, 그리고 `"😀a"` 코드가 있다
- **행동**: 각 규칙에 `ruleRanges(rule, "😀a")`를 호출한다
- **결과**:
  - `BLK-CRL-4.1` 3개 규칙 모두 무한 루프나 서로게이트 분할 없이 빈 배열 `[]`을 반환하고 종료한다

</details>

<details>
<summary><strong><code>BLK-CRL-5</code></strong> 일치 개수가 상한을 넘으면 상한까지만 돌려주고 코드 길이가 상한을 넘으면 빈 목록을 돌려준다</summary>

- **전제**: `"a "`를 600번 반복한 코드와 `MAX_RULE_CODE_CHARS`를 초과하는 코드, 그리고 `"a"` 규칙이 있다
- **행동**: 두 코드에 각각 `ruleRanges(rule, code)`를 호출한다
- **결과**:
  - `BLK-CRL-5.1` 600회 일치 코드의 반환 길이가 정확히 `MAX_RULE_MATCHES`이다
  - `BLK-CRL-5.2` `MAX_RULE_CODE_CHARS` 초과 코드는 빈 배열 `[]`을 반환한다

</details>

---

## 4. 사이트 코드 설정 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CST-1</code></strong> 기본 설정은 26종 언어·듀얼 기본 테마·6종 줄 효과·5종 도구를 동결된 상수와 함께 제공한다</summary>

- **전제**: `@monti-cms/blocks/code`의 `codeBlockSettings`와 공개 상수(`DEFAULT_CODE_LANGUAGES`, `DEFAULT_CODE_THEMES`, `CORE_LINE_EFFECTS`, `CODE_TEXT_EFFECTS`)가 준비되어 있다
- **행동**: 인자 없이 `codeBlockSettings()`를 호출하고 공개 상수의 동결 상태를 확인한다
- **결과**:
  - `BLK-CST-1.1` 26종 언어, `{ light: "github-light", dark: "github-dark" }`, 6종 기본 줄 효과(모두 `offered: true`), 5종 도구(`true`)를 반환한다
  - `BLK-CST-1.2` 공개 상수 4종이 모두 `Object.isFrozen` 참이다

</details>

<details>
<summary><strong><code>BLK-CST-2</code></strong> 사이트 설정으로 언어·테마·도구 토글·제외 효과·커스텀 줄 효과를 덮어쓰고 합칠 수 있다</summary>

- **전제**: `themes: { light: "vitesse-light", dark: "vitesse-dark" }`, 중복 언어 `["ts", "py", "ts"]`, `tools: { rules: false }`, `omitLineEffects: ["warning"]`, 기존 `"highlight"` 덮어쓰기와 새 `"note"` 추가를 담은 사이트 설정이 있다
- **행동**: 해당 설정으로 `codeBlockSettings(config)`를 호출한다
- **결과**:
  - `BLK-CST-2.1` 언어가 중복 제거된 `["ts", "py"]`이고 테마가 지정 값으로 설정된다
  - `BLK-CST-2.2` `tools.rules`만 `false`이고 나머지 4종 도구는 `true`이다
  - `BLK-CST-2.3` `"warning"`의 `offered`가 `false`이고, `"highlight"`가 덮어씌워졌으며 `"note"`가 뒤에 추가된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CST-3</code></strong> 규칙에 맞지 않는 효과 이름과 예약 이름(`collapse`, `anchor`)은 거절한다</summary>

- **전제**: `lineEffects`에 `"BadName"`, `"collapse"`, `"anchor"`를 각각 담은 설정 3개가 있다
- **행동**: 각 설정으로 `codeBlockSettings(config)`를 호출한다
- **결과**:
  - `BLK-CST-3.1` 3개 설정 모두 오류를 던진다

</details>

---

## 5. Shiki · Monti 표기 왕복 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CNT-1</code></strong> Shiki 표기와 메타 옵션을 줄 효과·규칙·파일명·줄 번호 설정으로 읽는다</summary>

- **전제**: `title="src/\"a\"\\b.ts" showLineNumbers {1,3}` 메타와 `// [!code ++]`, `[!code --]`, `[!code highlight:2]`, `[!code focus]`, `[!code warning]`, `[!code error]`, `[!code word:useState]`를 담은 TypeScript 펜스가 있다
- **행동**: `readFence(fence)`를 호출한다
- **결과**:
  - `BLK-CNT-1.1` `attrs.title`이 `src/"a"\b.ts`, `attrs.lineNumbers`가 `true`, `attrs.meta`가 `"{1,3}"`이다
  - `BLK-CNT-1.2` 각 Shiki 표기가 정확한 `attrs.lines` 범위와 `word:useState` 문서 규칙으로 변환되고 주석 표기는 코드 본문에서 제거된다

</details>

<details>
<summary><strong><code>BLK-CNT-2</code></strong> 언어별 주석 구문으로 적은 Monti 주석과 옛 별칭·접기 쌍·줄 번호 단축 표기를 읽는다</summary>

- **전제**: Python `#` 주석(`# @document Tooltip {re:/use\w+/g} content="hook"`, `# @line collapse {0-1} open`, `# @char strong {4-10}`) 펜스와 `lnum`·`lnum=false`·`// @line collapse`..`// @line collapse end`·범위 생략 `// @line plus`를 담은 TypeScript 펜스가 있다
- **행동**: 두 펜스에 `readFence`와 `readMeta`를 호출한다
- **결과**:
  - `BLK-CNT-2.1` Python 주석의 `Tooltip`/`content=`/`strong` 별칭이 `codeTip`/`text`/`bold` 규칙·마크와 `collapse`(`open: true`)로 변환된다
  - `BLK-CNT-2.2` `lnum`은 `lineNumbers: true`, `lnum=false`는 줄 번호 미설정으로 읽히고, `collapse`..`collapse end` 쌍과 단축 `@line plus`가 정확한 줄 범위로 변환된다

</details>

<details>
<summary><strong><code>BLK-CNT-3</code></strong> 일반 코드 블록을 펜스로 쓰고 다시 읽으면 속성과 규칙 순서·글자 마크가 그대로 복원된다</summary>

- **전제**: `language`, `title`, `lineNumbers: true`, `meta`, `lines`(Shiki 대응 효과와 `collapse`·`anchor`), `rules`(`line` 규칙 뒤에 `document` 규칙이 오는 혼합 순서와 `/`·`[\\\\/]` 패턴 포함), `content`(`bold`·`codeFold`·`codeTip` 마크)를 가진 일반 `codeBlock`이 있다
- **행동**: `writeFence(block)`으로 직렬화한 결과를 `readFence`로 다시 읽는다
- **결과**:
  - `BLK-CNT-3.1` 다시 읽은 `attrs`의 `language`, `title`, `lineNumbers`, `meta`, `lines`, `rules`(상대 순서와 `pattern` 포함)가 원래 블록과 일치한다
  - `BLK-CNT-3.2` 다시 읽은 `content`의 텍스트와 마크가 원래 블록과 일치한다

</details>

<details>
<summary><strong><code>BLK-CNT-4</code></strong> 언어가 없는 메타 우선 펜스도 파일명과 규칙이 손실 없이 왕복된다</summary>

- **전제**: `language` 없이 `title: "a.txt"`와 문서 규칙을 가진 `codeBlock`이 있다
- **행동**: `writeFence(block)` 출력을 첫 단어가 `lang`으로 들어온 펜스 형태로 `readFence`에 넘긴다
- **결과**:
  - `BLK-CNT-4.1` `attrs.language`가 `undefined`이고 `attrs.title`이 `"a.txt"`이며 규칙과 본문이 그대로 복원된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CNT-5</code></strong> 코드 블록에 명시한 파일명과 줄 번호 설정은 메타 문자열보다 우선한다</summary>

- **전제**: `attrs`에 `title: "override.ts"`, `lineNumbers: false`, `meta: 'title="from-meta.ts" showLineNumbers'`와 본문 `// [!code ++]`가 함께 들어 있는 `codeBlock`이 있다
- **행동**: `resolveCodeBlock(block)`을 호출한다
- **결과**:
  - `BLK-CNT-5.1` 반환된 `title`이 `"override.ts"`이고 `lineNumbers`가 `false`이다
  - `BLK-CNT-5.2` 본문의 `// [!code ++]`가 `plus` 줄 효과로 해석된다

</details>

<details>
<summary><strong><code>BLK-CNT-6</code></strong> 이미 구조화된 줄 효과나 마크가 있는 코드 블록은 본문 안의 리터럴 Shiki 주석을 지시자로 바꾸지 않는다</summary>

- **전제**: 구조화된 `attrs.lines`와 리터럴 텍스트 `"const a = 1; // [!code ++]"`를 함께 가진 `codeBlock`이 있다
- **행동**: `resolveCodeBlock(block)`을 호출한다
- **결과**:
  - `BLK-CNT-6.1` 반환된 `code`에 `"// [!code ++]"` 문자열이 제거되지 않고 원문 그대로 남는다

</details>

---

## 6. Shiki 듀얼 테마 하이라이터 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CSH-1</code></strong> 사전 로드 하이라이터로 서버에서 그린 HTML에 라이트/다크 문법 색과 줄 효과가 바로 담긴다</summary>

- **전제**: `codeHighlighter({ languages: ["ts"] })`로 만든 사전 로드 하이라이터와, `lineNumbers: true`·`highlight`·`collapse`를 가진 TypeScript `codeBlock`이 든 `Doc`이 있다
- **행동**: `renderToStaticMarkup(<MontiDoc doc={doc} components={createComponents({ code })} />)`를 실행한다
- **결과**:
  - `BLK-CSH-1.1` 반환된 서버 HTML에 `--shiki-light`와 `--shiki-dark` 듀얼 테마 색 토큰이 포함된다
  - `BLK-CSH-1.2` 반환된 서버 HTML에 `data-line`, `<details>`, `data-effect`가 포함된다

</details>

<details>
<summary><strong><code>BLK-CSH-2</code></strong> 서버 사전 하이라이트가 클라이언트 경계로 넘기는 속성에는 함수나 하이라이터 인스턴스가 섞이지 않는다</summary>

- **전제**: `codeHighlighter({ languages: ["ts"] })`로 만든 `createComponents({ code }).codeBlock` 컴포넌트와 TypeScript `codeBlock`이 있다
- **행동**: `createComponents({ code }).codeBlock`을 직접 호출해 반환된 React 요소 트리에서 클라이언트 경계 컴포넌트에 전달된 props를 검사한다
- **결과**:
  - `BLK-CSH-2.1` 전달된 props에 함수·`CodeColors`·`HighlighterCore`가 없고 `JSON.parse(JSON.stringify(props))`와 깊이 일치한다

</details>

<details>
<summary><strong><code>BLK-CSH-3</code></strong> 등록된 언어의 표시 이름과 지원 여부를 조회할 수 있다</summary>

- **전제**: 알려진 언어 `"ts"`와 알 수 없는 언어 `"not-a-lang"`이 있다
- **행동**: `languageName`과 `knownLanguage`를 호출한다
- **결과**:
  - `BLK-CSH-3.1` `languageName("ts")`는 `"TypeScript"`, `languageName("not-a-lang")`은 `"not-a-lang"`을 반환한다
  - `BLK-CSH-3.2` `knownLanguage("ts")`는 `true`, `knownLanguage("not-a-lang")`은 `false`를 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CSH-4</code></strong> 같은 언어를 동시에 여러 번 불러와도 문법 로드는 한 번만 실행되고 실패한 뒤에는 다시 시도할 수 있다</summary>

- **전제**: `loadLanguage` 호출 횟수와 성공·실패를 제어할 수 있는 하이라이터로 감싼 `colorsOf`가 있다
- **행동**: `"ts"`에 `load("ts")`를 동시에 2회 호출하고, 이어서 실패 후 성공하도록 설정한 `"py"`에 `load("py")`를 차례로 2회 호출한다
- **결과**:
  - `BLK-CSH-4.1` 동시 2회 `load("ts")`에서 내부 `loadLanguage`는 정확히 1회만 호출되고 두 프로미스 모두 `true`를 반환한다
  - `BLK-CSH-4.2` 첫 `load("py")`가 실패해 `false`를 반환한 뒤 두 번째 `load("py")`는 다시 로드를 시도해 `true`를 반환한다

</details>

<details>
<summary><strong><code>BLK-CSH-5</code></strong> 알 수 없는 테마는 기본 테마로, 미로드·미지원 언어와 전체·한 줄 길이 상한을 넘긴 코드는 평문으로 폴백한다</summary>

- **전제**: 알 수 없는 라이트 테마 `"no-such-theme"`으로 만든 지연 하이라이터(`lazy: true`), TypeScript 코드, `MAX_HIGHLIGHT_CHARS`를 초과하는 코드, 그리고 전체 길이는 상한 이내이지만 가운데 한 줄이 `MAX_HIGHLIGHT_LINE_CHARS`를 크게 초과하는 TypeScript 코드가 있다
- **행동**: 로드 전 `lines`, 알 수 없는 언어 `load("not-a-lang")`, `"ts"` 로드 후 초대형 코드와 초대형 단일 줄 코드의 `lines`를 호출한다
- **결과**:
  - `BLK-CSH-5.1` 하이라이터의 라이트 테마가 기본 테마 `"github-light"`로 폴백하고 `load("not-a-lang")`은 `false`를 반환한다
  - `BLK-CSH-5.2` 로드 전 코드, `MAX_HIGHLIGHT_CHARS` 초과 코드, 그리고 `MAX_HIGHLIGHT_LINE_CHARS` 초과 단일 줄은 멈춤 없이 색상 없는 평문 토큰으로 폴백한다(초과 줄과 같은 블록의 정상 줄은 문법 색 유지)

</details>

<details>
<summary><strong><code>BLK-CSH-6</code></strong> 서버 HTML에 코드 안의 HTML 문자열이 태그로 실행되지 않고 평문으로 출력된다</summary>

- **전제**: 본문에 `"<img src=x onerror=alert(1)>"`이 들어 있는 TypeScript `codeBlock`과 사전 로드 하이라이터가 있다
- **행동**: `renderToStaticMarkup(<MontiDoc doc={doc} components={createComponents({ code })} />)`를 실행한다
- **결과**:
  - `BLK-CSH-6.1` 반환된 HTML에 실행 가능한 `<img` 태그가 없고 텍스트가 이스케이프되어 출력된다

</details>

---

## 7. 코드 링크 해석 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CLK-1</code></strong> 최상위·중첩·주석 앵커와 번역 매핑의 코드 링크를 실제 블록과 줄 범위로 해석한다</summary>

- **전제**: 최상위 `codeBlock`(`id: "b1"`, 구조화 `anchor: "c1"`), `callout` 안에 중첩된 `codeBlock`(`id: "b2"`, 주석 `// @line anchor {0-0} id="c2"`), 번역본 `codeBlock`(`id: "b_tr"`, `anchor: "c1"`)과 `blockLinks: { b_src: "b_tr" }`가 담긴 `Doc`이 있다
- **행동**: `codeBlocksByRef(doc, { blockLinks })`로 표를 만들고 `resolveCodeRef`로 `"b1"`·`"b2"`·`"b_src"` 참조를 각각 조회한다
- **결과**:
  - `BLK-CLK-1.1` 세 참조가 각각 실제 블록 ID(`"b1"`, `"b2"`, `"b_tr"`)와 정확한 줄 범위로 해석된다

</details>

<details>
<summary><strong><code>BLK-CLK-2</code></strong> 문서에 원래 블록 ID가 직접 있으면 번역 매핑보다 직접 블록을 우선한다</summary>

- **전제**: 같은 문서에 `id: "b1"`(`anchor: "c1"`, 0–1줄)과 `id: "b_tr"`(`anchor: "c1"`, 2–3줄)이 모두 있고 `blockLinks: { b1: "b_tr" }`가 주어진다
- **행동**: `codeBlocksByRef(doc, { blockLinks })`와 `resolveCodeRef`로 `{ block: "b1", anchor: "c1" }`을 조회한다
- **결과**:
  - `BLK-CLK-2.1` 해석 결과의 `block`이 `"b1"`이고 줄 범위가 `b1`의 범위(`0..1`)이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CLK-3</code></strong> 대상이 없는 끊긴 링크와 프로토타입 키를 찾고 32단계를 넘는 중첩에서도 안전하게 멈춘다</summary>

- **전제**: 없는 블록 ID, 없는 앵커 ID, 문서에 없는 대상을 가리키는 `blockLinks` 항목, 프로토타입 키 `"toString"`을 가리키는 `codeRef` 4건이 든 문서와, 32단계를 초과해 중첩된 끝에 `codeBlock`이 있는 문서가 있다
- **행동**: 두 문서에 `brokenCodeRefs`와 `codeBlocksByRef`를 호출한다
- **결과**:
  - `BLK-CLK-3.1` 끊긴 링크 4건이 모두 `brokenCodeRefs`에 보고된다
  - `BLK-CLK-3.2` 32단계를 초과한 깊은 중첩 문서에서도 예외 없이 상한까지만 탐색한다

</details>

<details>
<summary><strong><code>BLK-CLK-4</code></strong> 줄 ID 생성 함수는 서로 다른 블록·앵커 쌍과 고립 서로게이트에서도 충돌이나 예외를 내지 않는다</summary>

- **전제**: 경계 문자열 쌍 `("a-b", "c")`, `("a", "b-c")`, 고립 서로게이트 `("\uD800", "c1")`이 있다
- **행동**: 세 쌍에 `codeLineId(block, anchor)`를 호출한다
- **결과**:
  - `BLK-CLK-4.1` `codeLineId("a-b", "c")`와 `codeLineId("a", "b-c")`가 서로 다른 문자열을 반환한다
  - `BLK-CLK-4.2` `codeLineId("\uD800", "c1")`이 예외 없이 유효한 문자열을 반환한다

</details>

---

## 8. 블로그 `CodeBlock` · `CodeExplorer` 연동 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CUI-1</code></strong> 지연 하이라이트로 문법 색·제목 빵부스러기·실제 줄 번호·줄 효과 6종·접기·원문 펜스 표기를 그린다</summary>

- **전제**: `title: "src/examples/showcase.ts"`·`lineNumbers: true`·줄 효과 6종(`highlight`, `focus`, `plus`, `minus`, `warning`, `error`)·닫힌 `collapse`·문서 규칙을 담은 TypeScript `codeBlock`과, 원문 펜스 표기(`meta: 'title="raw.ts" lnum'`, `// [!code ++]`)만 가진 `codeBlock`이 든 `Doc`이 있다
- **행동**: 기본 `components`와 `styles.css`로 `<MontiDoc />`를 렌더링하고 `<details>` 접기를 클릭해 펼친다
- **결과**:
  - `BLK-CUI-1.1` 지연 로드 후 두 코드 블록에 `--shiki-light`·`--shiki-dark` 듀얼 테마 색 토큰이 그려진다
  - `BLK-CUI-1.2` `title` 경로 빵부스러기와 접힌 구간 뒤에서도 밀리지 않는 `data-line` 실제 줄 번호, 6종 줄 효과 속성이 표시된다
  - `BLK-CUI-1.3` 닫힌 `<details>` 접기를 클릭하면 숨겨진 줄이 펼쳐진다

</details>

<details>
<summary><strong><code>BLK-CUI-2</code></strong> 접힌 글자 펼치기·코드 안 툴팁 열기와 닫기·터치용 하단 주석 목록이 동작한다</summary>

- **전제**: `bold`, 닫힌 `codeFold`, `codeTip` 마크가 들어 있는 `codeBlock`을 `<MontiDoc />`로 렌더링했다
- **행동**: 접힌 글자(`…`)를 클릭하고, `codeTip` 트리거에 포커스한 뒤 `Escape`를 누른다
- **결과**:
  - `BLK-CUI-2.1` `codeFold` 클릭으로 접혀 있던 글자가 인라인으로 펼쳐진다
  - `BLK-CUI-2.2` `codeTip`에 포커스하면 `role="tooltip"`이 열리고 `Escape`를 누르면 닫히며 하단 `<ol aria-label="코드 주석">`에 설명이 표시된다

</details>

<details>
<summary><strong><code>BLK-CUI-3</code></strong> 복사 버튼을 누르면 지시자와 UI 기호를 뺀 순수 코드만 클립보드에 복사된다</summary>

- **전제**: `// [!code ++]` 지시자와 `codeFold`·`codeTip`이 포함된 `codeBlock`을 `<MontiDoc />`로 렌더링했다
- **행동**: 코드 블록의 복사 버튼을 클릭한다
- **결과**:
  - `BLK-CUI-3.1` 클립보드에 지시자와 `…` 같은 UI 기호가 빠진 순수 코드 문자열만 기록된다

</details>

<details>
<summary><strong><code>BLK-CUI-4</code></strong> `CodeExplorer` 안의 코드 블록은 중복 헤더·테두리·복사 버튼 없이 문법 색과 효과를 유지하고 탐색기 복사도 순수 코드를 복사한다</summary>

- **전제**: `codeExplorer` 자식으로 서로 다른 경로(`"src/app.ts"`, `"src/util.ts"`)와 `meta: "lnum"`, 본문 `// [!code ++]`가 들어 있는 TypeScript `codeBlock` 2개를 넣고 `<MontiDoc />`와 `styles.css`로 렌더링했다
- **행동**: 탐색기 내부 코드 패널의 표시 요소와 계산 스타일을 확인하고 탐색기 상단 복사 버튼을 클릭한다
- **결과**:
  - `BLK-CUI-4.1` 탐색기 안의 `CodeBlock`은 중복 제목 표시줄·내부 복사 버튼이 숨겨지고 바깥 이중 테두리 없이 Shiki 토큰·줄 번호·`plus` 효과가 표시된다
  - `BLK-CUI-4.2` 탐색기 복사 버튼을 누르면 `// [!code ++]` 지시자가 제거된 순수 코드만 클립보드에 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CUI-5</code></strong> 코드 안 툴팁에 HTML 문자열이 들어 있어도 태그가 실행되지 않고 평문으로만 표시된다</summary>

- **전제**: `codeTip` 설명에 `"<img src=x onerror=alert(1)>"`이 들어 있는 `codeBlock`을 `<MontiDoc />`로 렌더링했다
- **행동**: `codeTip` 툴팁을 열고 말풍선과 하단 주석 목록의 DOM을 확인한다
- **결과**:
  - `BLK-CUI-5.1` 툴팁과 하단 주석 목록 어디에도 `<img>` 요소가 생성되지 않고 원문 문자열이 평문으로만 표시된다

</details>

<details>
<summary><strong><code>BLK-CUI-6</code></strong> 언어를 빠르게 바꾸거나 컴포넌트를 내린 뒤 이전 언어 로드가 늦게 끝나도 최신 화면을 덮어쓰지 않는다</summary>

- **전제**: 완료 순서를 제어할 수 있는 지연 하이라이터를 연결한 `CodeBlock`이 있다
- **행동**: 첫 번째 언어 로드가 끝나기 전에 두 번째 언어로 바꾸고 두 번째가 먼저 반영된 뒤 첫 번째를 완료시키며, 진행 중 로드가 남은 상태로 언마운트한 뒤 완료시킨다
- **결과**:
  - `BLK-CUI-6.1` 첫 번째 로드가 뒤늦게 완료되어도 두 번째 언어의 최신 토큰 화면이 덮어쓰이지 않는다
  - `BLK-CUI-6.2` 언마운트 뒤 진행 중 로드가 완료되어도 오류가 발생하지 않는다

</details>

---

## 9. 블로그 `CodeRef` 상호작용 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CRF-1</code></strong> 연결된 코드가 화면 안에 보이면 마우스를 올린 동안 그 줄만 강조하고 나머지 줄을 흐린다</summary>

- **전제**: 화면 안에 보이는 `codeBlock`(`id: "b1"`, `anchor: "c1"`)과 이를 가리키는 `codeRef` 마크가 담긴 `Doc`을 `<MontiDoc />`로 렌더링했다
- **행동**: `codeRef`에 마우스를 올렸다가 뗀다
- **결과**:
  - `BLK-CRF-1.1` 마우스를 올린 동안 대상 `<pre>`에 `data-code-focus`, 대상 줄에 `data-focused`가 켜진다
  - `BLK-CRF-1.2` 마우스를 떼면 두 속성이 모두 해제된다

</details>

<details>
<summary><strong><code>BLK-CRF-2</code></strong> 데스크톱에서 화면 밖 코드의 미리보기를 열고 키보드·클릭으로 전체 보기를 눌러 숨긴 패널을 펼친 뒤 읽던 곳으로 돌아온다</summary>

- **전제**: 화면 밖에 놓인 비활성 `Tabs` 패널 안의 `<details>` 접기 속 `codeBlock`, 비활성 `CodeExplorer` 파일 속 `codeBlock`, 내부 스크롤 컨테이너 안의 `codeBlock`과 이를 가리키는 `codeRef`가 담긴 `Doc`을 `<MontiDoc />`로 렌더링했다
- **행동**: `codeRef`에 마우스·키보드 포커스로 미리보기를 열고 `Tab`으로 `"코드 전체 보기"` 버튼에 닿은 뒤 실행하며, 이어서 뜬 `"읽던 곳으로"` 버튼을 누른다
- **결과**:
  - `BLK-CRF-2.1` 마우스 호버·키보드 포커스 시 대상 앞뒤 문맥 줄이 담긴 미리보기 팝오버가 열리고 `Tab`으로 `"코드 전체 보기"` 버튼에 포커스할 수 있다
  - `BLK-CRF-2.2` `"코드 전체 보기"`를 누르면 감싼 비활성 `Tabs`·`CodeExplorer` 패널과 `<details>` 접기가 모두 열리고 대상 줄로 스크롤된다
  - `BLK-CRF-2.3` `"읽던 곳으로"` 버튼을 누르면 `window`와 내부 스크롤 컨테이너 모두 원래 스크롤 위치로 돌아가고 버튼이 사라진다

</details>

<details>
<summary><strong><code>BLK-CRF-3</code></strong> 터치 기기에서 화면 밖 코드를 누르면 페이지를 움직이지 않고 미리보기 대화상자를 연다</summary>

- **전제**: 터치 환경(`hover: none` / `pointer: coarse`)에서 화면 밖 `codeBlock`을 가리키는 `codeRef`가 렌더링되어 있다
- **행동**: `codeRef`를 클릭(탭)한다
- **결과**:
  - `BLK-CRF-3.1` 대상 줄로 즉시 스크롤하지 않고 `role="dialog"` 미리보기 대화상자가 열린다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CRF-4</code></strong> 대상이 없는 끊긴 코드 연결은 마운트 뒤 버튼 없이 일반 글자로만 표시된다</summary>

- **전제**: 문서에 없는 블록 ID를 가리키는 `codeRef` 마크가 담긴 `Doc`을 `<MontiDoc />`로 렌더링했다
- **행동**: 마운트 후 해당 글자 영역의 역할을 확인한다
- **결과**:
  - `BLK-CRF-4.1` 버튼 요소 없이 원문 글자만 평문으로 표시된다

</details>

<details>
<summary><strong><code>BLK-CRF-5</code></strong> 같은 페이지의 다른 문서와 번역 매핑 대상 블록이 격리되고 특수문자·줄바꿈 ID와 코드 안 HTML 문자열도 안전하게 처리한다</summary>

- **전제**: 같은 페이지에 `scope: "doc-a"`와 `blockLinks: { b_src: "b2", b2: "b_other" }`를 준 첫 번째 문서(`id: "b2"`·`anchor: "c2"`, `id: "b_other"`·`anchor: "c2"`, 특수문자 `id: 'b"1]'`·`anchor: 'c"1]'`, 줄바꿈 `anchor: "line\n2"` + 코드 본문 `"<img src=x onerror=alert(1)>"`, 이를 가리키는 `codeRef`와 분할 조각 `"2"` `codeRef` 포함)와 같은 `id: "b2"`·`anchor: "c2"`를 가진 `scope: "doc-b"` 두 번째 문서가 함께 렌더링되어 있다
- **행동**: `doc-a`의 `b2`·`b_src`·`b"1]`·`"line\n2"`·`"2"` `codeRef`의 매칭과 화면 밖 미리보기 DOM을 확인한다
- **결과**:
  - `BLK-CRF-5.1` `doc-a`의 `b2`와 `b_src` 호버 시 `doc-a`의 `b2`만 강조되고 `doc-a`의 `b_other`와 `doc-b`의 `b2`는 영향받지 않는다
  - `BLK-CRF-5.2` 특수문자 `id: 'b"1]'`·`anchor: 'c"1]'`와 줄바꿈 `anchor: "line\n2"`는 정확히 매칭되고 분할 조각 `"2"`는 끊긴 링크로 처리되며 미리보기 안에 `<img>` 요소가 생성되지 않는다

</details>
