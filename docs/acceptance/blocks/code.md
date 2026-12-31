# 고급 코드 블록 엔진 · 블로그 `CodeBlock` · `CodeRef` 인수 조건 (3A)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §6의 3A단계(`@monti-cms/blocks/code`, `@monti-cms/blocks/react`, `@monti-cms/blocks/styles.css`) 인수 조건이다. 진입점 의존 경계(루트·`./chart`의 `shiki` 비의존, `./code`의 React/UI 비의존, `./react`의 `@monti-cms/ui` 비의존)는 §3의 `lint:deps`·`biome.json`이 강제한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 코드 데이터 검증 · 줄 이동 · 규칙 (`unit`) | 코드 블록 속성과 줄/글자 효과(`codeProblems`), 줄 편집에 따른 효과·규칙 추적(`moveLineEffects` · `moveLineRules`), 정규식 규칙 범위(`ruleRegex` · `ruleRanges`)를 계산한다 | 범위 밖 줄, 교차·동일 시작 접기, 빈/중복 앵커 ID, 허용 외 코드 마크, 빈 문자열 매칭·깨진 정규식·허용 외 플래그·매칭 상한(`MAX_RULE_MATCHES`) 거절/제한 |
| 사이트 코드 설정 (`unit`) | `codeBlockSettings`가 기본 26종 언어·듀얼 테마·6종 줄 효과·도구 토글과 사이트 덮어쓰기를 병합한다 | 잘못된 효과 이름 및 예약 이름(`collapse`, `anchor`) 오류 거절 |
| Shiki · Monti 표기 왕복 (`unit`) | `readFence` · `writeFence` · `readMeta` · `writeMeta` · `resolveCodeBlock`이 Shiki 표기와 옛 Monti 주석(`@line`·`@char`·`@document`, `collapse`..`collapse end`, `lnum`/`showLineNumbers`)을 읽고 왕복한다 | 언어별 주석 구문 + `//` 폴백, `lnum=false`/`showLineNumbers=false` 해제, 알 수 없는 메타 보존, 구조화 블록의 리터럴 주석 보존 |
| Shiki 듀얼 테마 하이라이터 (`unit`) | `codeHighlighter`가 `shiki/core` JS 엔진으로 라이트/다크 토큰을 만들고 `lazy` 지연 로드·언어 이름 조회를 제공한다 | 동시 중복 `load` 경합 안전, 알 수 없는 테마·언어 폴백, `MAX_HIGHLIGHT_CHARS` 초과 평문 폴백 |
| 코드 링크 해석 (`unit`) | `codeBlocksByRef` · `resolveCodeRef` · `brokenCodeRefs`가 문서와 번역본(`link.from`)의 코드 링크를 해석하고 끊긴 링크를 찾는다 | 중첩 블록·원문 주석 앵커 인식, 32단계 초과 중첩 방어 |
| 블로그 `CodeBlock` · `CodeExplorer` 연동 (`browser`) | `<MontiDoc />`에서 서버 사전 하이라이트(`createComponents({ code })`)와 클라이언트 지연 하이라이트(`components`)로 제목·복사·줄 번호·줄 효과 6종·`<details>` 접기·글자 효과 6종·주석 목록을 렌더링한다 | 지시자 제거 순수 코드 복사, `CodeExplorer` 내부 중복 테두리·헤더·복사 버튼 제거, 비동기 언어/소스 교체 경합·언마운트 정리, XSS 평문 렌더 |
| 블로그 `CodeRef` 상호작용 (`browser`) | `<MontiDoc />`의 `CodeRef`가 화면 안 그 자리 강조와 화면 밖 미리보기(데스크톱 팝오버·터치 대화상자)·접힌 구간 펼침 이동·`"읽던 곳으로"` 복귀를 제공한다 | 끊긴 링크 일반 글자 폴백, 특수문자 `block`/`anchor` 셀렉터 주입 차단, `dangerouslySetInnerHTML` 미사용 |

---

## 1. 순수 코드 블록 엔진 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-COD-1</code></strong> 코드 블록 검증·줄 이동 추적·정규식 규칙 계산이 정상 편집과 경계 오류를 정확히 처리한다</summary>

- **전제**: ① 정상 `codeBlock`(줄 5줄, `highlight`·중첩 `collapse`·`anchor`·`bold`/`codeTip`/`codeFold` 마크·유효 `document`/`line` 규칙 포함), ② 잘못된 `codeBlock` 모음(범위 밖 줄 `end > lineCount`, `end <= start`, 교차하는 `collapse` 두 개, 시작 줄이 같은 `collapse` 두 개, `id` 없는 `anchor`, 중복 `anchor` `id`, 깨진 정규식 규칙, 빈 문자열과 일치하는 패턴 `a*` 규칙, 범위 밖 `line` 규칙, 허용 외 코드 마크 `link`), ③ 줄 삽입·삭제·병합 시나리오(첫 줄 앞 삽입, 중간 줄 삭제, 효과가 걸린 줄 전체 삭제, 접기 두 개 사이의 줄을 지워 교차 발생), ④ 한 줄에 일치 항목이 600개 있는 코드와 `MAX_RULE_MATCHES` 규칙이 있다
- **행동**: 각 블록에 `codeProblems`를, 편집 시나리오에 `moveLineEffects`·`moveLineRules`를, 규칙에 `ruleRegex`·`ruleRanges`를 호출한다
- **결과**:
  - `BLK-COD-1.1` 정상 `codeBlock`의 `codeProblems`는 `null`이고, 잘못된 10가지 `codeBlock`은 모두 비어 있지 않은 문제 문자열을 반환한다
  - `BLK-COD-1.2` `moveLineEffects`와 `moveLineRules`는 줄 삽입·삭제에 맞춰 남은 줄의 효과와 한 줄 규칙 위치를 정확히 이동하고, 줄이 모두 지워진 효과·규칙과 줄 병합으로 교차하게 된 뒤쪽 `collapse`를 제거한다
  - `BLK-COD-1.3` `ruleRegex`는 빈 패턴·문법 오류·허용 외 플래그·빈 문자열 일치 패턴에 `null`을 반환하고, `ruleRanges`는 `document`/`line` 범위의 정확한 오프셋을 반환하되 일치 수가 상한을 넘으면 `MAX_RULE_MATCHES`개에서 안전하게 멈춘다

</details>

<details>
<summary><strong><code>BLK-COD-2</code></strong> 사이트 코드 설정이 기본 언어·테마·줄 효과·도구 토글을 병합하고 예약되거나 잘못된 효과 이름을 거절한다</summary>

- **전제**: ① 기본 호출(`codeBlockSettings()`), ② 사용자 설정(`themes: { light: "vitesse-light", dark: "vitesse-dark" }`, 중복 언어 `["ts", "py", "ts"]`, `tools: { rules: false }`, `omitLineEffects: ["warning"]`, `lineEffects`에 기존 `"highlight"` 덮어쓰기 1건과 새 `"note"` 추가 1건), ③ 잘못된 `lineEffects` 이름 3건(`"BadName"`, `"collapse"`, `"anchor"`)이 있다
- **행동**: 각 설정으로 `codeBlockSettings`를 호출하고 공개 상수(`DEFAULT_CODE_LANGUAGES`, `DEFAULT_CODE_THEMES`, `CORE_LINE_EFFECTS`, `CODE_TEXT_EFFECTS`)의 동결 상태를 확인한다
- **결과**:
  - `BLK-COD-2.1` 기본 설정은 26종 언어, `{ light: "github-light", dark: "github-dark" }`, 6종 기본 줄 효과(모두 `offered: true`), 5종 도구(`true`)를 반환하고 공개 상수들이 모두 `Object.isFrozen` 참이다
  - `BLK-COD-2.2` 사용자 설정은 중복 언어를 제거하고 테마·도구 토글·`omitLineEffects`(`offered: false`)·덮어쓰기 및 추가 줄 효과를 반영하며, 잘못된 이름과 예약 이름(`collapse`, `anchor`) 3건은 모두 오류를 던진다

</details>

<details>
<summary><strong><code>BLK-COD-3</code></strong> Shiki 표기와 Monti 주석 지시자, 메타 옵션을 읽고 다시 써도 같은 코드 블록으로 왕복된다</summary>

- **전제**: ① Shiki 표기(`// [!code ++]`, `--`, `highlight:2`, `focus`, `warning`, `error`, `word:useState`)와 메타(`title="src/app.ts" showLineNumbers {1,3}`)를 담은 TypeScript 펜스, ② Python `#` 주석 구문으로 적은 옛 Monti 지시자(`# @document Tooltip {re:/use\w+/g} content="hook"`, `# @line collapse {0-1} open`, `# @char strong {4-10}`)와 `bh2980_blog` 호환 `lnum`·`lnum=false`·`// @line collapse`..`// @line collapse end`·범위 생략 `// @line plus` 펜스, ③ 구조화된 `attrs.lines`·`attrs.rules`·`codeFold`/`codeTip` 마크와 리터럴 `// [!code ++]` 텍스트를 함께 가진 `codeBlock`이 있다
- **행동**: 각 펜스에 `readFence`·`readMeta`를, 구조화 블록에 `writeFence` → `readFence` 왕복과 `resolveCodeBlock`을 호출한다
- **결과**:
  - `BLK-COD-3.1` Shiki 표기, 언어별 Monti 주석(`Tooltip`/`content=`/`strong` 별칭 포함), `collapse`..`collapse end` 쌍, `lnum`/`showLineNumbers`와 `lnum=false`가 모두 정확한 `attrs`와 `content` 마크로 파싱되고, 알 수 없는 메타 토큰(`{1,3}`)이 `attrs.meta`에 보존된다
  - `BLK-COD-3.2` `writeFence`로 직렬화한 펜스(언어 없는 메타-우선 펜스 포함)를 `readFence`로 다시 읽으면 `title`·`lineNumbers`·`lines`·`rules`·`content`가 원래 블록과 일치한다
  - `BLK-COD-3.3` 이미 구조화된 `attrs.lines`/`attrs.rules`/코드 마크가 있는 `codeBlock`에 `resolveCodeBlock`을 호출하면 코드 안의 리터럴 `// [!code ++]` 주석이 지시자로 오인되어 제거되지 않고 원문 그대로 유지된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-COD-4</code></strong> Shiki 듀얼 테마 하이라이터가 지연 로드·동시 중복 로드·알 수 없는 언어와 초대형 코드 상한을 안전하게 처리한다</summary>

- **전제**: ① 기본 설정 사전 로드 하이라이터(`codeHighlighter({ languages: ["ts"] })`), ② 지연 로드 하이라이터(`codeHighlighter({ themes: { light: "no-such-theme", dark: "github-dark" } }, { lazy: true })`), ③ TypeScript 코드 2줄과 `MAX_HIGHLIGHT_CHARS`를 초과하는 초대형 TypeScript 문자열이 있다
- **행동**: ① 사전 로드 하이라이터로 TypeScript를 동기 토큰화하고, ② 지연 로드 하이라이터에서 로드 전 평문 폴백을 확인한 뒤 같은 언어 `"ts"`에 `load("ts")`를 동시에 2회 호출하고 알 수 없는 언어 `"not-a-lang"`에 `load`를 호출하며, ③ 초대형 문자열을 `lines`에 전달한다
- **결과**:
  - `BLK-COD-4.1` 사전 로드 하이라이터는 TypeScript 토큰마다 `light`·`dark` 색상(서로 다른 듀얼 테마 색)을 동기 반환하고, `languageName("ts")`는 `"TypeScript"`, `knownLanguage("ts")`는 `true`, `knownLanguage("not-a-lang")`은 `false`를 반환한다
  - `BLK-COD-4.2` 지연 로드 하이라이터는 알 수 없는 테마 이름을 기본 테마로 안전 폴백하고, 로드 전에는 평문 토큰을 반환하며, 동시 2회 `load("ts")`가 모두 `true`로 수렴한 뒤 듀얼 테마 색 토큰을 반환하고 `load("not-a-lang")`은 예외 없이 `false`를 반환한다
  - `BLK-COD-4.3` `MAX_HIGHLIGHT_CHARS`를 초과하는 코드는 Shiki 토큰화를 건너뛰고 예외 없이 평문 토큰으로 폴백한다

</details>

<details>
<summary><strong><code>BLK-COD-5</code></strong> 문서와 번역본의 코드 링크를 해석하고 끊긴 링크와 32단계 초과 중첩을 안전하게 처리한다</summary>

- **전제**: ① 최상위 `codeBlock`(구조화 `anchor` `"c1"`), `callout` 안에 중첩된 `codeBlock`(원문 주석 `// @line anchor {0-0} id="c2"`), 번역본 `codeBlock`(`id: "b_tr"`, `link: { from: "b_src" }`, `anchor: "c1"`)과 이를 가리키는 정상 `codeRef` 3건(원본 ID `"b_src"` 참조 포함) 및 끊긴 `codeRef` 2건(없는 블록 ID, 없는 앵커 ID)을 담은 `Doc`, ② 32단계를 초과해 중첩된 블록 트리 끝에 놓인 `codeBlock`이 있는 `Doc`이 있다
- **행동**: 두 문서에 `codeBlocksByRef`, `resolveCodeRef`, `brokenCodeRefs`를 호출한다
- **결과**:
  - `BLK-COD-5.1` 최상위·중첩·주석 앵커·번역본 `link.from` 참조 3건이 모두 실제 블록 ID와 줄 범위로 해석되고, `codeLineId("b1", "c1")`이 `"code-b1-c1"`을 반환한다
  - `BLK-COD-5.2` 끊긴 `codeRef` 2건만 `brokenCodeRefs`에 보고되고, 32단계를 초과한 깊은 중첩 문서에서도 스택 오류 없이 상한까지만 탐색한다

</details>

---

## 2. 블로그 렌더링 · 상호작용 · 보안 경계 (`browser`, `<MontiDoc />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-COD-6</code></strong> `<MontiDoc />`의 `CodeBlock`이 서버 사전 하이라이트와 클라이언트 지연 하이라이트로 제목·줄 번호·줄 효과·접기·글자 효과·순수 코드 복사를 렌더링한다</summary>

- **전제**: ① `title: "src/examples/showcase.ts"`, `lineNumbers: true`, 줄 효과(`highlight`, `focus`, `plus`, `minus`, `warning`, `error`, `collapse` 닫힘 1건), 글자 효과(`bold`, `codeFold` 닫힘 1건, `codeTip` HTML 문자열 `"<img src=x onerror=alert(1)>"` 포함 1건), 정규식 규칙(`document` `italic`)을 담은 TypeScript `codeBlock`, ② 원문 펜스 표기(`meta: 'title="raw.ts" lnum'`, `// [!code ++]`)만 가진 `codeBlock`이 있다
- **행동**: ① `createComponents({ code })`(사전 로드 `CodeColors`)로 첫 렌더 즉시 Shiki 듀얼 토큰과 제목 빵부스러기·`data-line`(접기 뒤 번호 유지)·줄/글자 효과·`codeTip` 하단 주석 목록을 확인하고, ② 기본 `components`(클라이언트 지연 로드)에서 언어 로드 후 Shiki 토큰이 채워지는지 확인하며, ③ `<details>` 접기 펼침, `codeFold` `…` 클릭 토글, `codeTip` 포커스·`Escape` 닫힘, 복사 버튼 클릭(클립보드 기록 내용)을 실행한다. ④ 이어서 언어를 빠르게 전환하고 진행 중 로드가 남은 상태로 언마운트해 경합·정리를 확인한다
- **결과**:
  - `BLK-COD-6.1` 사전 하이라이트는 첫 렌더부터, 기본 `components`는 지연 로드 후 `--shiki-light`·`--shiki-dark` 듀얼 테마 토큰을 그리며, `title` 빵부스러기·`data-line` 실제 줄 번호(접기 뒤 불변)·6종 줄 효과 속성·`<details>` 접기·원문 펜스 표기 `codeBlock`이 모두 반영된다
  - `BLK-COD-6.2` `codeFold` 클릭으로 접힌 글자가 펼쳐지고, `codeTip`은 포커스 시 `role="tooltip"`을 열고 `Escape`로 닫히며 하단 `<ol aria-label="코드 주석">`에 평문으로 표시되고(HTML `<img>` 실행 없음), 복사 버튼은 지시자와 UI 기호(`…` 등)를 제외한 순수 코드만 클립보드에 기록한다
  - `BLK-COD-6.3` 빠른 언어 전환이나 언마운트 뒤에 이전 언어 로드가 늦게 완료되어도 최신 화면이 덮어쓰이거나 오류가 발생하지 않는다

</details>

<details>
<summary><strong><code>BLK-COD-7</code></strong> `CodeExplorer` 안의 `CodeBlock`은 이중 프레임·중복 헤더 없이 문법 색과 효과를 유지하고 탐색기 복사가 순수 코드를 복사한다</summary>

- **전제**: `codeExplorer` 자식으로 `title: "src/app.ts"`, `meta: "lnum"`, 본문에 `// [!code ++]`가 들어 있는 TypeScript `codeBlock` 2개를 넣고 `<MontiDoc doc={doc} components={components} />`와 `styles.css`로 렌더링한다
- **행동**: `CodeExplorer` 내부 코드 패널의 계산 스타일·표시 요소와 Shiki 토큰·줄 효과(`plus`)를 확인한 뒤 `CodeExplorer` 상단의 복사 버튼을 클릭한다
- **결과**:
  - `BLK-COD-7.1` `CodeExplorer` 안의 `CodeBlock`은 중복 제목 표시줄과 내부 복사 버튼이 숨겨지고 바깥 이중 테두리 없이 Shiki 토큰·줄 번호·`plus` 효과가 정상 표시된다
  - `BLK-COD-7.2` `CodeExplorer`의 복사 버튼을 누르면 `// [!code ++]` 지시자가 제거된 순수 코드만 클립보드에 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-COD-8</code></strong> `<MontiDoc />`의 `CodeRef`가 화면 안 강조·화면 밖 미리보기와 이동·복귀·끊긴 링크 폴백과 셀렉터·XSS 방어를 처리한다</summary>

- **전제**: ① `id: 'b"1]'`, `anchor: 'c"1]'`(CSS 셀렉터 특수문자 포함)이 `<details>` 접기 안에 들어 있는 `codeBlock`과 이를 가리키는 `codeRef` 마크, ② 일반 `id: "b2"`, `anchor: "c2"`를 가리키는 `codeRef` 마크, ③ 존재하지 않는 대상을 가리키는 끊긴 `codeRef` 마크를 담은 `Doc`을 `<MontiDoc doc={doc} components={components} />`와 `styles.css`로 렌더링한다
- **행동**: ① 대상 줄이 화면 안에 있을 때 `codeRef`에 마우스를 올렸다 떼고, ② 대상 줄이 화면 밖에 있을 때 데스크톱에서 호버 미리보기 팝오버와 `"코드 전체 보기"` 클릭(접힌 `<details>` 자동 펼침 + `scrollIntoView` + `"읽던 곳으로"` 버튼 클릭)을 실행하며, ③ 터치 환경(`hover: none` / `pointer: coarse`)에서 탭 시 하단 미리보기 대화상자(`role="dialog"`)가 열리고 스크롤하지 않음을 확인하고, ④ 끊긴 `codeRef`와 특수문자 ID 대상을 확인한다
- **결과**:
  - `BLK-COD-8.1` 화면 안 코드에서는 마우스를 올린 동안 `<pre data-code-focus>`와 대상 줄 `data-focused`가 켜지고 떼면 해제되며, 특수문자 `block`/`anchor` 대상도 셀렉터 오류 없이 정확히 매칭된다
  - `BLK-COD-8.2` 화면 밖 코드에서는 데스크톱 호버 시 대상 ±1줄 미리보기 팝오버가 열리고 `"코드 전체 보기"` 클릭 시 감싼 `<details>`가 열리며 스크롤 이동 후 `"읽던 곳으로"` 버튼으로 복귀한다
  - `BLK-COD-8.3` 터치 환경에서 화면 밖 `codeRef`를 탭하면 즉시 스크롤하지 않고 `role="dialog"` 미리보기가 열리며, 끊긴 `codeRef`는 버튼 없이 일반 글자로만 표시된다

</details>
