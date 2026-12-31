# 고급 코드 블록 엔진 · 블로그 `CodeBlock` · `CodeRef` 인수 조건 (3A)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §6의 3A단계(`@monti-cms/blocks`, `@monti-cms/blocks/code`, `@monti-cms/blocks/react`, `@monti-cms/blocks/styles.css`) 인수 조건이다. 진입점 의존 경계(루트·`./chart`의 `shiki` 비의존, `./code`의 React/UI 비의존, `./react`의 `@monti-cms/ui` 비의존)는 §3의 `lint:deps`·`biome.json`이 강제한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 코드 마크 데이터 계약 · 진입점 (`unit`) | `codeRef`·`codeTip`·`codeFold`와 동결 묶음 `codeMarks`, `./react`의 16키 `components`·`createCodeBlock`·`createComponents`가 `validateDoc`·`@monti-cms/mdx` JSX·`RenderComponentsFor`와 호환된다 | 빈 `block`/`anchor`/`text`, `open: false`, 기존 2종 `marks` 불변(3A 어드민 비영향) |
| 코드 데이터 검증 · 줄 이동 (`unit`) | `codeProblems`가 줄/글자 효과와 규칙을 검증하고, `moveLineEffects`·`moveLineRules`가 편집에 따라 효과를 이동한다 | `start < 0`·비정수·범위 초과, 교차·동일 시작 접기(정상 중첩 허용), 빈/공백/중복 앵커, 프로토타입 키, 잘못된 규칙·마크 거절 |
| 정규식 규칙 안전 계산 (`unit`) | `ruleRegex`·`ruleRanges`가 전체·한 줄 규칙의 일치 오프셋을 반환한다 | 빈 패턴·문법 오류·허용 외 플래그·패턴 길이 상한·중첩 수량자(ReDoS) 거절, 길이 0 매칭 무한 루프 차단, `MAX_RULE_MATCHES`·`MAX_RULE_CODE_CHARS` 상한 |
| 사이트 코드 설정 (`unit`) | `codeBlockSettings`가 기본 26종 언어·듀얼 테마·6종 줄 효과·도구 토글과 사이트 덮어쓰기를 병합한다 | 잘못된 효과 이름 및 예약 이름(`collapse`, `anchor`) 오류 거절 |
| Shiki · Monti 표기 왕복 (`unit`) | `readFence`·`writeFence`·`readMeta`·`writeMeta`·`resolveCodeBlock`이 Shiki 표기와 Monti 주석, 메타를 읽고 왕복한다 | 언어별 주석 + `//` 폴백, `title` 이스케이프, `lnum=false` 해제, 속성 우선순위, 구조화 블록의 리터럴 주석 보존 |
| Shiki 듀얼 테마 하이라이터 (`unit`) | `codeHighlighter`·`colorsOf`가 `shiki/core` JS 엔진으로 듀얼 테마 토큰을 동기·지연 생성하고 서버 HTML(SSR)을 출력한다 | 동시 중복 `load` 1회 공유 및 실패 후 재시도, 알 수 없는 테마·언어·`MAX_HIGHLIGHT_CHARS` 평문 폴백, 하이드레이션 전 SSR HTML 듀얼 토큰 검증 |
| 코드 링크 해석 (`unit`) | `codeBlocksByRef`·`resolveCodeRef`·`brokenCodeRefs`·`codeLineId`가 `blockLinks` 번역 매핑을 포함해 링크를 해석한다 | 중첩 블록·주석 앵커 인식, 단사 `codeLineId` 무충돌, 끊긴 링크 검출, 32단계 초과 중첩 방어 |
| 블로그 `CodeBlock` · `CodeExplorer` 연동 (`browser`) | `<MontiDoc />`에서 지연 하이라이트·제목·줄 번호·줄 효과 6종·`<details>` 접기·글자 효과 6종·주석 목록·순수 코드 복사를 렌더링한다 | `CodeExplorer` 내부 중복 헤더/테두리/복사 제거, 비동기 언어 교체 경합·언마운트 정리, XSS 평문 렌더 |
| 블로그 `CodeRef` 상호작용 (`browser`) | `<MontiDoc />`의 `CodeRef`가 화면 안 강조, 화면 밖 데스크톱 팝오버·터치 대화상자, 숨긴 패널 펼침 이동·복귀를 제공한다 | 끊긴 링크 일반 글자 폴백, 다중 `<MontiDoc />` `scope` 격리, 특수문자 셀렉터 방어, 미리보기 XSS 평문 렌더 |

---

## 1. 데이터 계약 · 순수 코드 엔진 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-COD-1</code></strong> 코드 전용 마크 3종(`codeRef`, `codeTip`, `codeFold`)의 데이터 계약·동결·검증·MDX JSX 왕복과 `./react` 16키 컴포넌트 진입점이 동작한다</summary>

- **전제**: `@monti-cms/blocks`의 `blocks`·`marks`·`codeMarks`·`codeRef`·`codeTip`·`codeFold`, `@monti-cms/blocks/react`의 `components`·`CodeBlock`·`CodeRef`·`createCodeBlock`·`createComponents`가 준비되어 있다
- **행동**: ① `codeMarks`와 `marks`의 구성·동결 상태를 확인하고, ② 정상·오류 `codeMarks` 사례에 `validateDoc(doc, { blocks, marks: [...marks, ...codeMarks] })`를 실행하며, ③ `codeRef`·`codeTip`·`codeFold`(`open: true`와 속성 없음)를 담은 문단을 `toMdx` → `readMarkdown(..., { blocks, marks: [...marks, ...codeMarks] })`로 왕복하고, ④ `./react`의 `components` 16키 및 `RenderComponentsFor` 타입 호환을 확인한다
- **결과**:
  - `BLK-COD-1.1` `marks`는 기존 2종(`tooltip`, `color`)을 유지하고 `codeMarks`가 동결된 3종(`codeRef`, `codeTip`, `codeFold`)을 개별 export와 동일 참조로 담으며 `./react`와 `./admin`이 이를 동일 참조로 re-export한다
  - `BLK-COD-1.2` 정상 `codeRef`·`codeTip`·`codeFold`는 `validateDoc`을 통과하고, 잘못된 7건(`codeRef` 빈 `block`·누락/빈 `anchor`, `codeTip` 누락/빈 `text`, `codeFold` `open: false`·`open: "true"`)은 모두 마크 경로 문제로 거절된다
  - `BLK-COD-1.3` 3종 마크를 포함한 문단이 `toMdx` → `readMarkdown` 왕복에서 `kept: []`로 속성 값과 타입이 보존되고, `./react`와 `./admin`의 `components`가 16키(`codeBlock`·`codeRef`·`codeTip`·`codeFold` 포함) 및 `CodeBlock`·`CodeRef`·`createCodeBlock`·`createComponents`를 내보낸다

</details>

<details>
<summary><strong><code>BLK-COD-2</code></strong> 코드 블록 검증과 줄 이동 추적이 정상 중첩·커스텀 효과·줄 삽입·삭제·병합을 정확히 처리한다</summary>

- **전제**: ① 정상 `codeBlock`(줄 5줄, `highlight`, 사이트 커스텀 줄 효과 `"note"`, `end === 5`, 정상 중첩 `collapse` `0..5` 안의 `1..3`, `anchor` `"c1"`, `bold`/`codeTip`/`codeFold` 마크, 유효 `document`/`line` 규칙), ② 잘못된 `codeBlock` 13건(`start < 0`, 비정수 `start: 1.5`, `end <= start`, `end > lineCount`, 잘못된 효과명 `"Bad"`, 교차 `collapse`, 시작 줄이 같은 `collapse`, 빈 `anchor.id`, 공백 전용 `anchor.id`, 중복 `anchor.id`, 잘못된 `CodeRule` `scope`/`name`/`attrs`, 범위 밖 `line` 규칙, 허용 외 코드 마크 `link`), ③ 줄 삽입·삭제·병합 편집 시나리오가 있다
- **행동**: 각 블록에 `codeProblems`를, 편집 시나리오에 `moveLineEffects`와 `moveLineRules`를 호출한다
- **결과**:
  - `BLK-COD-2.1` 정상 `codeBlock`의 `codeProblems`는 `null`이고, 잘못된 13건은 모두 비어 있지 않은 문제 문자열을 반환한다
  - `BLK-COD-2.2` `moveLineEffects`와 `moveLineRules`는 줄 삽입·삭제에 따라 남은 줄의 효과와 한 줄 규칙을 정확히 이동하고, 줄이 모두 지워진 효과·규칙과 줄 병합으로 교차하거나 시작 줄이 겹치게 된 뒤쪽 `collapse`를 제거한다

</details>

<details>
<summary><strong><code>BLK-COD-3</code></strong> 사이트 코드 설정이 기본 26종 언어·듀얼 테마·6종 줄 효과·도구 토글을 병합하고 잘못되거나 예약된 효과 이름을 거절한다</summary>

- **전제**: ① 기본 호출(`codeBlockSettings()`), ② 사용자 설정(`themes: { light: "vitesse-light", dark: "vitesse-dark" }`, 중복 언어 `["ts", "py", "ts"]`, `tools: { rules: false }`, `omitLineEffects: ["warning"]`, `lineEffects`에 기존 `"highlight"` 덮어쓰기 1건과 새 `"note"` 추가 1건), ③ 잘못된 `lineEffects` 이름 3건(`"BadName"`, `"collapse"`, `"anchor"`)이 있다
- **행동**: 각 설정으로 `codeBlockSettings`를 호출하고 공개 상수(`DEFAULT_CODE_LANGUAGES`, `DEFAULT_CODE_THEMES`, `CORE_LINE_EFFECTS`, `CODE_TEXT_EFFECTS`)의 동결 상태를 확인한다
- **결과**:
  - `BLK-COD-3.1` 기본 설정은 26종 언어, `{ light: "github-light", dark: "github-dark" }`, 6종 기본 줄 효과(모두 `offered: true`), 5종 도구(`true`)를 반환하고 공개 상수들이 모두 `Object.isFrozen` 참이다
  - `BLK-COD-3.2` 사용자 설정은 중복 언어를 제거하고 테마·도구 토글·`omitLineEffects`(`offered: false`)·덮어쓰기 및 추가 줄 효과를 반영하며, 잘못된 이름과 예약 이름 3건은 모두 오류를 던진다

</details>

<details>
<summary><strong><code>BLK-COD-4</code></strong> Shiki 표기·Monti 주석 지시자·메타 옵션을 읽고 다시 써도 같은 코드 블록으로 왕복되며 구조화 블록의 리터럴 주석은 보존된다</summary>

- **전제**: ① Shiki 표기(`// [!code ++]`, `--`, `highlight:2`, `focus`, `warning`, `error`, `word:useState`)와 이스케이프 따옴표·역슬래시 `title="src/\"a\"\\b.ts" showLineNumbers {1,3}` 메타를 담은 TypeScript 펜스, ② Python `#` 주석 구문(`# @document Tooltip {re:/use\w+/g} content="hook"`, `# @line collapse {0-1} open`, `# @char strong {4-10}`)과 `bh2980_blog` 호환 `lnum`·`lnum=false`·`// @line collapse`..`// @line collapse end`·범위 생략 `// @line plus` 펜스, ③ 일반 코드로 된 구조화 `codeBlock`(언어 없는 메타-우선 펜스 포함), ④ 구조화된 `attrs.lines`와 리터럴 `// [!code ++]` 텍스트를 함께 가진 `codeBlock`, ⑤ `attrs: { title: "override.ts", lineNumbers: false, meta: 'title="from-meta.ts" showLineNumbers' }`와 본문 `// [!code ++]`가 충돌하는 `codeBlock`이 있다
- **행동**: 각 펜스에 `readFence`·`readMeta`를, ③에 `writeFence` → `readFence` 왕복을, ④·⑤에 `resolveCodeBlock`을 호출한다
- **결과**:
  - `BLK-COD-4.1` Shiki 표기, 언어별 Monti 주석(별칭 포함), `collapse`..`collapse end` 쌍, 단축 `@line plus`, 이스케이프 `title`, `lnum`/`showLineNumbers`와 `lnum=false`, 알 수 없는 메타 `{1,3}`이 모두 명세대로 파싱된다
  - `BLK-COD-4.2` 일반 코드 블록을 `writeFence` → `readFence`로 왕복(언어 없는 메타-우선 펜스 포함)하면 `language`·`title`·`lineNumbers`·`meta`·`lines`·`rules`·`content`가 원래 블록과 일치한다
  - `BLK-COD-4.3` `resolveCodeBlock`은 `attrs.lines`가 있는 ④의 리터럴 `// [!code ++]`는 원문 그대로 보존하고, ⑤에서는 `// [!code ++]`를 `plus` 줄 효과로 해석하면서 명시적 `attrs.title: "override.ts"`와 `attrs.lineNumbers: false`가 `meta`보다 우선한다

</details>

<details>
<summary><strong><code>BLK-COD-5</code></strong> 문서와 번역본(`blockLinks`)의 코드 링크를 해석하고 충돌 없는 줄 ID 생성과 끊긴 링크·깊이 상한을 처리한다</summary>

- **전제**: ① 최상위 `codeBlock`(`id: "b1"`, 구조화 `anchor` `"c1"`), `callout` 안에 중첩된 `codeBlock`(`id: "b2"`, 원문 주석 `// @line anchor {0-0} id="c2"`), 번역본 `codeBlock`(`id: "b_tr"`, `anchor: "c1"`)과 `blockLinks: { b_src: "b_tr", b1: "b_tr", b_missing: "b_none" }` (`b1`은 직접 존재해 직접 ID가 우선, `b_src`는 문서에 없어 `b_tr`로 매핑, `b_missing`의 대상은 문서에 없음), 이를 가리키는 `codeRef`들(정상 4건 + 끊긴 3건: 없는 블록, 없는 앵커, 대상 없는 `b_missing` 매핑 및 프로토타입 키 `"toString"`)을 담은 `Doc`, ② 32단계를 초과해 중첩된 블록 트리 끝에 `codeBlock`이 놓인 `Doc`이 있다
- **행동**: 두 문서에 `codeBlocksByRef`, `resolveCodeRef`, `brokenCodeRefs`를 호출하고 `codeLineId("a-b", "c")`, `codeLineId("a", "b-c")`, 고립 서로게이트 `codeLineId("\uD800", "c1")`을 확인한다
- **결과**:
  - `BLK-COD-5.1` 최상위(`b1`은 `blockLinks`보다 직접 ID 우선)·중첩 주석 앵커(`b2`)·번역 매핑(`b_src`→`b_tr`)이 모두 실제 블록 ID와 줄 범위로 해석되고, `codeLineId("a-b", "c")`와 `codeLineId("a", "b-c")`가 서로 다른 ID를 반환하며 고립 서로게이트 `"\uD800"`도 예외 없이 인코딩된다
  - `BLK-COD-5.2` 끊긴 `codeRef`(없는 블록, 없는 앵커, 대상 없는 매핑, 프로토타입 키)만 `brokenCodeRefs`에 보고되고, 32단계를 초과한 깊은 중첩 문서에서도 스택 오류 없이 상한까지만 탐색한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-COD-6</code></strong> 정규식 규칙 엔진이 깨진 패턴·ReDoS 패턴·길이 0 매칭·매칭 수와 코드 크기 상한을 안전하게 차단한다</summary>

- **전제**: ① 정상 `document` 규칙(`foo` 전체 일치)과 정상 `line` 규칙(2번째 줄의 `bar` 일치), ② 빈 패턴 `""`, `MAX_RULE_PATTERN_CHARS` 초과 패턴, 문법 오류 `"("`, 허용 외 플래그 `"z"`, 빈 문자열 매칭 `"a*"`, 역참조 `"(\\w+)\\1"`, 중첩 수량자 ReDoS 패턴 `"(a+)+b"`, ③ 실제 텍스트에서 길이 0으로 일치하는 전방탐색 `"(?=a)"` 및 `u` 플래그에서 서로게이트 쌍 시작 위치(인덱스 0)에 길이 0으로 일치하는 `"(?=😀)"`·`"(?=.)"` (`"😀a"` 대상), ④ 일치 항목이 600개 있는 코드와 `MAX_RULE_CODE_CHARS`를 초과하는 코드가 있다
- **행동**: 각 규칙과 코드에 `ruleRegex`와 `ruleRanges`를 호출한다
- **결과**:
  - `BLK-COD-6.1` 정상 `document` 규칙과 `line` 규칙이 기대한 정확한 `{ from, to }` 오프셋 배열을 반환하고, 빈 패턴·길이 상한 초과·문법 오류·허용 외 플래그·빈 문자열 매칭·역참조·중첩 수량자 `"(a+)+b"`는 모두 `ruleRegex`가 `null`을, `ruleRanges`가 빈 배열을 반환한다
  - `BLK-COD-6.2` `"(?=a)"`와 `u` 플래그 서로게이트 시작 위치의 `"(?=😀)"`·`"(?=.)"`(`"😀a"` 대상)가 무한 루프나 서로게이트 분할·빈 범위 없이 안전하게 종료하며, 600개 일치 코드는 `MAX_RULE_MATCHES`개에서 멈추고 `MAX_RULE_CODE_CHARS` 초과 코드는 빈 배열을 반환한다

</details>

<details>
<summary><strong><code>BLK-COD-7</code></strong> Shiki 듀얼 테마 하이라이터가 서버 SSR HTML 출력·동시 중복 로드 공유·실패 후 재시도·알 수 없는 언어와 크기 상한 폴백을 처리한다</summary>

- **전제**: ① 사전 로드 하이라이터(`codeHighlighter({ languages: ["ts"] })`)와 이를 연결한 `createComponents({ code })`, ② `loadLanguage` 호출 횟수를 세는 지연/실패 제어 하이라이터(`colorsOf`), ③ 알 수 없는 테마 이름을 넘긴 지연 하이라이터(`codeHighlighter({ themes: { light: "no-such-theme", dark: "github-dark" } }, { lazy: true })`), ④ HTML 문자열 `"<img src=x onerror=alert(1)>"`이 포함된 TypeScript `codeBlock`과 `MAX_HIGHLIGHT_CHARS` 초과 코드가 있다
- **행동**: ① `renderToStaticMarkup(<MontiDoc doc={doc} components={createComponents({ code })} />)`로 서버 HTML을 생성하고, ② `colorsOf`의 `load("ts")`를 동시에 2회 호출한 뒤 실패 후 재시도를 실행하며, ③ `languageName`·`knownLanguage`, 알 수 없는 언어 `load("not-a-lang")`, `MAX_HIGHLIGHT_CHARS` 초과 코드의 `lines`를 호출한다
- **결과**:
  - `BLK-COD-7.1` 하이드레이션 전 서버 HTML(`renderToStaticMarkup`)에 `--shiki-light`·`--shiki-dark` 듀얼 테마 토큰, `data-line`, `<details>`, `data-effect`가 이미 포함되고 `<img` 태그가 주입되지 않으며, `createComponents({ code }).codeBlock`이 클라이언트 경계 컴포넌트로 넘기는 props에 함수·`CodeColors`·`HighlighterCore` 없이 순수 JSON 직렬화 가능 데이터만 담기고, `languageName("ts")`는 `"TypeScript"`, `knownLanguage("ts")`는 `true`, `knownLanguage("not-a-lang")`은 `false`를 반환한다
  - `BLK-COD-7.2` 동시 2회 `load("ts")` 호출은 `highlighter.loadLanguage`를 정확히 1회만 호출하고 두 프로미스 모두 `true`를 반환하며, 첫 `load`가 실패해 `false`를 반환한 뒤 다음 `load` 호출은 다시 로드를 시도해 성공한다
  - `BLK-COD-7.3` 알 수 없는 테마는 기본 테마로 폴백하고, `load("not-a-lang")`은 `false`를 반환하며, 미로드 언어와 `MAX_HIGHLIGHT_CHARS` 초과 코드는 예외 없이 평문 토큰으로 폴백한다

</details>

---

## 2. 블로그 렌더링 · 상호작용 · 보안 경계 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-COD-8</code></strong> `<MontiDoc />`의 `CodeBlock`이 클라이언트 지연 하이라이트로 제목·줄 번호·줄 효과·접기·글자 효과·순수 코드 복사를 렌더링하고 언어 전환 경합과 언마운트를 정리한다</summary>

- **전제**: ① `title: "src/examples/showcase.ts"`, `lineNumbers: true`, 줄 효과(`highlight`, `focus`, `plus`, `minus`, `warning`, `error`, `collapse` 닫힘 1건), 글자 효과(`bold`, `codeFold` 닫힘 1건, `codeTip` HTML 문자열 `"<img src=x onerror=alert(1)>"` 포함 1건), 정규식 규칙(`document` `italic`)을 담은 TypeScript `codeBlock`, ② 원문 펜스 표기(`meta: 'title="raw.ts" lnum'`, `// [!code ++]`)만 가진 `codeBlock`이 있다
- **행동**: ① 기본 `components`로 브라우저에 렌더링해 지연 로드 후 Shiki 듀얼 토큰·제목 빵부스러기·`data-line`(접기 뒤 번호 유지)·줄/글자 효과·`codeTip` 하단 주석 목록을 확인하고, ② `<details>` 접기 펼침, `codeFold` `…` 클릭 토글, `codeTip` 포커스·`Escape` 닫힘, 복사 버튼 클릭을 실행하며, ③ 완료 순서를 제어한 지연 로더로 첫 번째 언어가 끝나기 전에 두 번째 언어로 바꾸고 두 번째가 먼저 반영된 뒤 첫 번째를 완료시키고, 언마운트 뒤 진행 중 로드를 완료시킨다
- **결과**:
  - `BLK-COD-8.1` 지연 로드 후 `--shiki-light`·`--shiki-dark` 듀얼 테마 토큰과 `title` 빵부스러기·`data-line` 실제 줄 번호(접기 뒤 불변)·6종 줄 효과·`<details>` 접기·원문 펜스 표기가 모두 화면에 반영된다
  - `BLK-COD-8.2` `codeFold` 클릭으로 접힌 글자가 펼쳐지고, `codeTip`은 포커스 시 `role="tooltip"`을 열고 `Escape`로 닫히며 하단 `<ol aria-label="코드 주석">`에 평문으로 표시되고(HTML `<img>` 실행 없음), 복사 버튼은 지시자와 UI 기호(`…` 등)를 제외한 순수 코드만 클립보드에 기록한다
  - `BLK-COD-8.3` 두 번째 언어가 먼저 반영된 뒤 첫 번째 언어 로드가 늦게 완료되어도 최신 화면이 덮어쓰이지 않으며, 언마운트 뒤 완료되어도 오류가 발생하지 않는다

</details>

<details>
<summary><strong><code>BLK-COD-9</code></strong> `CodeExplorer` 안의 `CodeBlock`은 이중 프레임·중복 헤더 없이 문법 색과 효과를 유지하고 탐색기 복사가 순수 코드를 복사한다</summary>

- **전제**: `codeExplorer` 자식으로 서로 다른 경로(`title: "src/app.ts"`, `title: "src/util.ts"`)와 `meta: "lnum"`, 본문에 `// [!code ++]`가 들어 있는 TypeScript `codeBlock` 2개를 넣고 `<MontiDoc doc={doc} components={components} />`와 `styles.css`로 렌더링한다
- **행동**: `CodeExplorer` 내부 코드 패널의 표시 요소·계산 스타일과 Shiki 토큰·`plus` 효과를 확인한 뒤 `CodeExplorer` 상단의 복사 버튼을 클릭한다
- **결과**:
  - `BLK-COD-9.1` `CodeExplorer` 안의 `CodeBlock`은 중복 제목 표시줄과 내부 복사 버튼이 숨겨지고 바깥 이중 테두리 없이 Shiki 토큰·줄 번호·`plus` 효과가 정상 표시된다
  - `BLK-COD-9.2` `CodeExplorer`의 복사 버튼을 누르면 `// [!code ++]` 지시자가 제거된 순수 코드만 클립보드에 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-COD-10</code></strong> `<MontiDoc />`의 `CodeRef`가 화면 안 강조·화면 밖 미리보기와 숨긴 패널 펼침 이동·복귀·다중 문서 격리·끊긴 링크 폴백과 셀렉터·XSS 방어를 처리한다</summary>

- **전제**: ① `scope: "doc-a"` 및 `blockLinks: { b_src: "b2", b2: "b_other" }` 문서에 `id: 'b"1]'`, `anchor: 'c"1]'`(셀렉터 특수문자 포함)이 비활성 `Tabs` 패널 안의 `<details>` 접기에 들어 있는 `codeBlock`(코드 본문에 `"<img src=x onerror=alert(1)>"` 포함), 일반 `id: "b2"`·`anchor: "c2"`가 `CodeExplorer` 비활성 파일에 들어 있는 `codeBlock`, 그리고 같은 `doc-a` 안에 `id: "b_other"`·`anchor: "c2"`를 가진 `codeBlock`(`b2`가 문서에 직접 존재해 `blockLinks`의 `b_other`보다 직접 ID 우선, `b_src`는 문서에 없어 `b2`로 매핑), 이를 가리키는 `codeRef` 3건(`b"1]`, `b2`, 번역 매핑 `b_src`), 존재하지 않는 대상을 가리키는 끊긴 `codeRef` 1건이 있고, ② 같은 페이지에 같은 `id: "b2"`와 같은 `anchor: "c2"`를 가진 `scope: "doc-b"` `<MontiDoc />`가 함께 렌더링된다
- **행동**: ① 대상 줄이 화면 안에 보일 때 `doc-a`의 `b2`·`b_src` `codeRef`에 마우스를 올렸다 떼고, ② 대상 줄이 화면 밖에 있을 때 데스크톱에서 호버 미리보기 팝오버(HTML 평문 확인)와 `"코드 전체 보기"` 클릭(비활성 `Tabs`·`CodeExplorer` 패널과 `<details>` 자동 펼침 + `scrollIntoView` + `"읽던 곳으로"` 복귀)을 실행하며, ③ 터치 환경(`hover: none` / `pointer: coarse`)에서 탭 시 스크롤 없이 `role="dialog"` 미리보기가 열리는지 확인하고, ④ 끊긴 `codeRef`와 `scope: "doc-b"` 격리를 확인한다
- **결과**:
  - `BLK-COD-10.1` 화면 안 코드에서는 호버 동안 `scope: "doc-a"`의 `b2`만 `<pre data-code-focus>`와 대상 줄 `data-focused`가 켜지고(같은 문서의 `b_other`와 `scope: "doc-b"`의 `b2`는 모두 영향받지 않음, `b_src`도 `b2`를 강조), 특수문자 `block`/`anchor` 대상도 셀렉터 오류 없이 매칭된다
  - `BLK-COD-10.2` 화면 밖 코드에서는 데스크톱 호버 시 대상 ±1줄 미리보기 팝오버가 열리고(코드 안 HTML 문자열은 `<img>` 없이 평문 렌더) `"코드 전체 보기"` 클릭 시 비활성 `Tabs`·`CodeExplorer` 패널과 `<details>`가 모두 열리며 스크롤 이동 후 `"읽던 곳으로"` 버튼으로 복귀한다
  - `BLK-COD-10.3` 터치 환경에서 화면 밖 `codeRef`를 탭하면 즉시 스크롤하지 않고 `role="dialog"` 미리보기가 열리며, 끊긴 `codeRef`는 마운트 후 버튼 없이 일반 글자로만 표시된다

</details>
