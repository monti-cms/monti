# Markdown · MDX 변환 인수 조건

[`docs/refactor/mdx.md`](../../refactor/mdx.md) 2.1~2.3절의 순수 변환 함수(`readMarkdown` · `toMdx` · `findKeptBlocks`)와 서버 표시 플러그인(`mdx`) 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 표시 플러그인 (`mdx`) | `monti.config.ts`의 `plugins`에 등록할 `{ name: "@monti-cms/mdx" }` 표시 플러그인을 반환해 `withMonti` · `monti prepare`가 `./admin`과 `./admin.css`를 자동 연결하게 한다 | 서버 Operation 추가 없음 |
| 읽기 (`readMarkdown`) | Markdown/MDX(`mdx` 기본 `true`, `mdx: false` 일반 Markdown 모드 지원)와 YAML 프런트매터를 Monti `Doc` JSON(내장 13종 블록 · 8종 인라인 마크 · 커스텀 JSX/지시자 블록 및 마크)으로 변환하고, 알 수 없는 MDX·동적 표현식 JSX·표현식·지시자(`KEPT`)와 원시 HTML(`KEPT_HTML`)을 원문 그대로 보존한다 | 입력 크기 상한(`maxBytes`) 초과 · NUL 문자(디코딩된 YAML/JSX 포함) · 잘못된 YAML 프런트매터 · YAML/JSX 리터럴 64단계 / 본문 32단계 초과 중첩 · `__proto__` 키 · JSX 태그명 충돌 `BAD_REQUEST`(파서 오류에 원문·비밀값 비노출), `constructor`/`prototype` 일반 키 안전 보존, 문단·표 셀·미디어 속성의 위험 URL 미채택(`validateDoc` 통과 보장) |
| 쓰기 (`toMdx`) | Monti `Doc` JSON과 프런트매터를 결정적인 MDX 문자열로 직렬화하며(`syntax`: 기본 `"jsx"`는 JSON 속성 타입을 보존, `"directive"`는 지시자 특성상 속성을 문자열로 직렬화), 중첩 목록·외부 `file`(`<File>`/`::file`)·`src` 이미지 `alt`/`caption`·커스텀 블록/마크·지시자 콜론 깊이·코드 백틱 수·보존된 미변환 원문·미디어 주소를 왕복한다 | `null`/빈 문서 안전 처리, 잘못된 `syntax`·NUL·`__proto__`·깊이 초과 거절, 특수 문자·줄 시작 마크업 이스케이프, 커스텀 마크 결정적 순서, `mediaUrl` 매핑 |
| 미변환 검사 (`findKeptBlocks`) | 중첩 블록 트리 전체에서 보존된 미변환 MDX·HTML 블록의 `blockId`·`kind`·`name`·`raw`를 수집한다 | 미변환 블록 없는 문서 빈 배열, 32단계 초과 비정상 깊이에서도 스택 오버플로 없이 안전 처리 |

---

## 1. 서버 표시 플러그인 (`mdx`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-PLG-1</code></strong> `mdx()`는 `withMonti`가 관리자 화면과 스타일을 자동 연결할 수 있는 패키지 이름의 표시 플러그인을 반환한다</summary>

- **전제**: `@monti-cms/mdx`의 `mdx` 함수가 준비되어 있다
- **행동**: `mdx()`를 호출한다
- **결과**:
  - `MDX-PLG-1.1` 반환 객체의 `name`이 `"@monti-cms/mdx"`이다
  - `MDX-PLG-1.2` 추가 `operations` 없이 순수 표시 플러그인만 반환한다

</details>

---

## 2. Markdown · MDX 읽기 (`readMarkdown`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-RD-1</code></strong> 표준 Markdown 문서를 내장 13종 블록과 8종 인라인 마크의 유효한 Monti 문서로 읽는다</summary>

- **전제**: 제목(H1~H3), 문단(굵게·기울임·밑줄 `<u>`·취소선·인라인 코드·위/아래 첨자 `<sup>`/`<sub>`·안전한 링크·강제 줄바꿈), 글머리·번호(`start`)·체크리스트(중첩 목록 포함), 인용, 구분선, 코드 블록(언어·메타 포함, ```` ```mermaid ```` 포함), 표(헤더와 굵게 서식이 든 셀), 각주(`[^note]` 참조와 정의), `media:<uuid>` 이미지·파일, 외부 `src` 이미지(`alt`·`caption` 포함), `<File url="..." label="..." />` 및 `::file{url="..." label="..."}` 외부 파일이 모두 포함된 MDX 문자열이 있다
- **행동**: `readMarkdown(source)`를 호출하고 반환된 `doc`에 `validateDoc(doc)`을 실행한다
- **결과**:
  - `MDX-RD-1.1` `validateDoc(result.doc)`이 빈 배열을 반환하고 모든 블록이 고유한 비어 있지 않은 문자열 `id`를 가진다
  - `MDX-RD-1.2` 목록 항목(`listItem`)이 `children`에 문단과 중첩 목록을 담고 체크리스트 항목은 `attrs.checked` 불리언을 가진다
  - `MDX-RD-1.3` 표(`table`)는 `attrs.header: true`와 `Inline[][][]` 형태의 `attrs.rows`를 가지며, 서식이 든 셀 안에 `bold` 마크가 담긴 인라인 노드가 들어 있다
  - `MDX-RD-1.4` 인라인 `footnoteRef`의 `id`가 문서 안 `footnote` 블록 자체의 `id`와 일치한다
  - `MDX-RD-1.5` `media:<uuid>` 이미지·파일은 `attrs.mediaId`를, 외부 이미지·파일(`<File>` 및 `::file` 모두)은 `attrs.src`·`alt`·`caption`과 `attrs.url`·`label`을 가지고, ```` ```mermaid ```` 코드 펜스는 표준 `codeBlock`(`attrs.language === "mermaid"`)으로 변환된다
  - `MDX-RD-1.6` 8종 인라인 마크(`bold`, `italic`, `underline`, `strike`, `code`, `sup`, `sub`, `link`)가 누락 없이 변환된다

</details>

<details>
<summary><strong><code>MDX-RD-2</code></strong> 문서 맨 앞의 YAML 프런트매터를 파싱해 본문과 분리해 돌려준다</summary>

- **전제**: `---`로 감싼 YAML 프런트매터(문자열 `"001"`·숫자 `1`·불리언·`null`·배열·중첩 객체) 뒤에 본문 문단이 이어지는 Markdown 문자열과 프런트매터가 없는 문자열이 있다
- **행동**: 두 문자열에 각각 `readMarkdown`을 호출한다
- **결과**:
  - `MDX-RD-2.1` 프런트매터가 있는 입력은 `frontmatter` 객체에 모든 키·값과 타입(`"001"` 문자열, `1` 숫자, `null`)이 복원되고 `doc.blocks`에는 본문 블록만 남는다
  - `MDX-RD-2.2` 프런트매터가 없는 입력은 `frontmatter`가 빈 객체(`{}`)이다

</details>

<details>
<summary><strong><code>MDX-RD-3</code></strong> 등록된 커스텀 블록과 커스텀 마크를 JSX와 지시자 양쪽 문법으로 모두 읽고, 동적 표현식·스프레드 속성·금지된 자식·허용 자식 제약 위반 JSX는 `KEPT`로 보존한다</summary>

- **전제**: `holds: "blocks"`인 `callout`·`code-group` 블록, `holds: "blocks", children: ["tab"]`인 `tabs` 블록과 `tab` 블록, `holds: "nothing"`인 `embed` 블록, `color` 커스텀 마크 정의가 준비되어 있고, ① JSX 문법(`<Callout tone="warning" open count={2}>` 안에 `<Color tone="red">강조</Color>` 문단, `<CodeGroup>` 블록, `<Embed url="https://example.com" />`)과 지시자 문법(`:::callout{tone="info"}` 안에 `:color[보조]{tone="blue"}`, `::embed{url="https://example.org"}`), ② 동적 표현식(`<Callout tone={getTone()}>동적</Callout>` 및 `<Color tone={getTone()}>인라인동적</Color>` 문단), 스프레드(`<Callout {...props}>스프레드</Callout>` 및 `<Color {...props}>인라인스프레드</Color>` 문단), `holds: "nothing"`에 자식이 든 `<Embed url="https://example.com">자식</Embed>`, 그리고 `tab`만 허용하는 `<Tabs>` 안에 미등록 `<Tweet />`이 들어 있는 MDX 문자열이 있다
- **행동**: 해당 `blocks`·`marks` 옵션을 넘겨 `readMarkdown`을 호출한다
- **결과**:
  - `MDX-RD-3.1` JSX `<Callout>`이 `attrs: { tone: "warning", open: true, count: 2 }`와 `color` 마크가 든 자식 문단으로, `<CodeGroup>`이 `type: "code-group"` 블록으로, `<Embed />`가 `attrs: { url: "https://example.com" }`의 `embed` 블록으로 변환된다
  - `MDX-RD-3.2` 지시자 `:::callout`·`:color[...]`·`::embed`도 각각 동일한 `callout`·`color`·`embed` 블록/마크로 변환된다
  - `MDX-RD-3.3` 동적 표현식·스프레드 속성의 `<Callout>`·`<Color>` 문단, 자식이 든 `<Embed>`, 허용되지 않은 자식이 든 `<Tabs>` 전체가 모두 `{ language: KEPT, kept: true }` 코드 블록으로 원문 보존되고 `validateDoc(result.doc, { blocks, marks })`가 빈 배열을 반환한다

</details>

<details>
<summary><strong><code>MDX-RD-4</code></strong> 등록되지 않은 MDX 컴포넌트, 내장 형식에 맞지 않는 `<File />`, 표현식, ESM 문, 미등록 지시자는 `KEPT`로, 원시 HTML 블록은 `KEPT_HTML`로 원문을 보존한다</summary>

- **전제**: `<Tweet id="42" />`, `<File id="1" />`(문자열 `url` 없음), `<File url="https://example.com/a">자식</File>`(문자열 `url`과 자식 모두 있음), `{count + 1}`, `import Chart from "./chart"`, `:::unknown{a="1"}\n내용\n:::`, `<div class="raw">원시</div>`가 함께 든 MDX 문자열과, 원시 HTML 블록(`<div class="raw">원시</div>`)이 든 일반 Markdown 문자열이 있다
- **행동**: 첫 문자열에 기본 모드(`mdx: true`)로, 둘째 문자열에 `mdx: false` 모드로 `readMarkdown`을 각각 호출한다
- **결과**:
  - `MDX-RD-4.1` 첫 호출에서 JSX 컴포넌트·`<File id="1" />`·`<File url="https://example.com/a">자식</File>`·표현식·ESM import·미등록 지시자는 `codeBlock`(`attrs: { language: KEPT, kept: true }`)으로, `<div class="raw">원시</div>`는 `codeBlock`(`attrs: { language: KEPT_HTML, kept: true }`)으로 각 원문 텍스트가 보존된다
  - `MDX-RD-4.2` 첫 호출의 `kept` 목록에 7건이 순서대로 담기고 각 항목의 `kind`와 `name`(`"Tweet"`, `"File"`, `"File"`, `null`, `null`, `"unknown"`, `null`)·`raw`가 일치한다
  - `MDX-RD-4.3` 둘째 호출(`mdx: false`)에서도 원시 HTML 블록이 `{ language: KEPT_HTML, kept: true }`로 보존되고 두 결과 모두 `validateDoc`이 빈 배열을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-RD-5</code></strong> 안전하지 않은 URL은 본문 문단·표 셀 링크와 이미지·파일 속성 어디에도 채택하지 않는다</summary>

- **전제**: `javascript:alert(1)`, `data:text/html,<script>`, `//evil.example/a`, 제어 문자가 섞인 URL이 문단 링크, 표 셀 링크, 이미지, `<File url="..." />` JSX, `::file` 지시자에 각각 들어 있는 MDX 문자열이 있다
- **행동**: `readMarkdown(source)`를 호출하고 `validateDoc(result.doc)`을 실행한다
- **결과**:
  - `MDX-RD-5.1` 본문 문단과 표 셀(`attrs.rows`) 안 어디에도 위험한 URL을 가진 `link` 마크가 존재하지 않는다
  - `MDX-RD-5.2` 이미지 `attrs.src`와 파일 `attrs.url` 어디에도 위험한 URL이 들어 있지 않다
  - `MDX-RD-5.3` `validateDoc(result.doc)`이 빈 배열을 반환한다

</details>

<details>
<summary><strong><code>MDX-RD-6</code></strong> 입력 크기 상한 초과, NUL 문자, 손상된 YAML 프런트매터, YAML·JSX 리터럴·본문 중첩 상한 초과와 JSX 태그명 충돌은 거절하고 원문 비밀값을 노출하지 않는다</summary>

- **전제**: ① `maxBytes: 64`를 넘는 문자열, ② 본문·디코딩된 YAML 문자열(`\u0000`)·디코딩된 JSX 속성 문자열(`"\u0000"`)에 NUL 문자가 포함된 문자열 각각, ③ 비밀 문자열 `"secret-yaml-val"`이 든 깨진 YAML 프런트매터, ④ 65단계 중첩된 YAML 프런트매터·65단계 중첩된 JSX 속성 객체 리터럴·33단계 중첩된 인용문(`> > ...`) 각각, ⑤ 같은 JSX 태그명 `CodeGroup`으로 충돌하는 `blocks: [code-group, codeGroup]` 옵션과 내장 `<File>` 태그명과 충돌하는 `blocks: [{ type: "File", holds: "nothing" }]` 옵션 각각이 준비되어 있다
- **행동**: 각 입력에 대해 `readMarkdown`을 호출한다
- **결과**:
  - `MDX-RD-6.1` 모든 입력에서 `code === "BAD_REQUEST"`인 `MontiError`를 던진다
  - `MDX-RD-6.2` 깨진 YAML 프런트매터 오류 메시지에 `"secret-yaml-val"` 원문이 노출되지 않는다

</details>

<details>
<summary><strong><code>MDX-RD-7</code></strong> `__proto__` 키는 거절하고, 일반 필드 이름인 `constructor`·`prototype`은 전역 프로토타입을 오염시키지 않고 안전하게 보존한다</summary>

- **전제**: ① 프런트매터에 `__proto__` 키가 든 입력, ② JSX 속성(`<Callout __proto__="x" />` 및 중첩 객체 리터럴 `<Callout data={{ "__proto__": 1 }} />`)과 지시자 속성(`:::callout{__proto__="x"}`)에 `__proto__`가 든 입력 각각, ③ 프런트매터에 `constructor: "ok"`와 `prototype: "safe"`가 든 정상 입력이 준비되어 있다
- **행동**: 모든 입력에 대해 `readMarkdown`을 각각 호출한다
- **결과**:
  - `MDX-RD-7.1` ①과 ②의 모든 케이스가 `code === "BAD_REQUEST"`인 `MontiError`를 던진다
  - `MDX-RD-7.2` ③은 오류 없이 `frontmatter`의 자체 속성으로 `constructor: "ok"`와 `prototype: "safe"`를 보존한다
  - `MDX-RD-7.3` 모든 호출 뒤에도 `Object.prototype`에 어떤 속성도 추가되지 않는다

</details>

---

## 3. MDX 직렬화 (`toMdx`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-WR-1</code></strong> 내장 블록과 인라인 마크, 외부 이미지·파일, 프런트매터를 MDX로 쓰고 다시 읽으면 의미가 그대로 왕복한다</summary>

- **전제**: 프런트매터와 내장 13종 블록(중첩 목록·체크리스트·코드 블록·표·각주·`mediaId` 이미지/파일·`src`/`alt`/`caption` 외부 이미지·`url`/`label` 외부 파일 포함) 및 8종 마크가 담긴 `Doc`이 있다
- **행동**: `toMdx(doc, { frontmatter })`로 직렬화한 뒤 `readMarkdown(output)`으로 다시 읽는다
- **결과**:
  - `MDX-WR-1.1` 직렬화된 문자열 맨 앞에 YAML 프런트매터가 붙고 각 블록이 표준 Markdown/GFM/MDX(외부 파일은 기본 `<File url="..." label="..." />`) 문법으로 출력된다
  - `MDX-WR-1.2` 다시 읽은 문서가 `validateDoc`을 통과하고 원래의 블록 구조·각주 연결·표 셀 서식·외부 이미지 `alt`/`caption`·외부 파일 `url`/`label`·`mediaId`·프런트매터를 보존한다

</details>

<details>
<summary><strong><code>MDX-WR-2</code></strong> 커스텀 블록과 마크를 기본 JSX와 선택 `syntax: "directive"` 양쪽으로 출력하고, 보존 블록과 같은 언어 이름의 일반 코드 펜스를 구분해 왕복한다</summary>

- **전제**: `callout`·`embed` 블록 정의와 `tooltip`·`color` 마크 정의가 있고, ① 기본 JSX 검증용 문서(바깥 `callout`의 문자열·불리언·숫자·배열 속성과 안쪽 `callout` 중첩, `embed`, 커스텀 마크 `tooltip`·`color`, `{ language: KEPT, kept: true }`의 `<Tweet id="1" />`, `{ language: KEPT_HTML, kept: true }`의 `<!-- raw comment -->`·`<div class="raw">원시</div>`, 그리고 `kept` 없는 일반 코드 블록 `language: KEPT`·`KEPT_HTML`)와 ② 지시자 검증용 문서(문자열 속성 `tone: "warning"`과 숫자 속성 `count: 2`가 든 바깥 `callout`과 안쪽 `callout` 중첩, `embed`, 커스텀 마크 `tooltip`·`color`, `KEPT`·`KEPT_HTML` 보존 블록)가 있다
- **행동**: ①에 기본 옵션(`syntax: "jsx"`)으로, ②에 `{ syntax: "directive" }` 옵션으로 각각 `toMdx`를 호출한 뒤, 두 출력 모두에 `{ mdx: true, blocks, marks }` 옵션으로 `readMarkdown`을 호출한다
- **결과**:
  - `MDX-WR-2.1` ① 기본(`"jsx"`) 출력에서는 `<Callout ...>`·`<Embed ... />`·사전순 인라인 `<Color>`/`<Tooltip>` JSX가 생성되고, `kept: true` 블록은 코드 펜스 없이 원문 그대로, `kept` 없는 `language: KEPT`/`KEPT_HTML` 일반 코드 블록은 코드 펜스로 감싸 출력된다
  - `MDX-WR-2.2` ② `"directive"` 출력에서는 바깥 `callout`의 콜론 펜스(`::::`)가 안쪽 `callout`(`:::`)보다 길고, `embed`는 `::embed{...}`, 커스텀 마크는 사전순 `:name[text]{...}` 텍스트 지시자로 출력된다
  - `MDX-WR-2.3` ① 출력을 `readMarkdown`으로 다시 읽었을 때 중첩 `callout`의 JSON 속성 타입(불리언·숫자·배열 포함), `embed`, `color`·`tooltip` 마크, `kept: true` 보존 블록(HTML 주석 포함)이 모두 복원되고, 일반 `monti-mdx-kept`·`monti-html-kept` 코드 펜스는 `kept` 없는 일반 `codeBlock`으로 왕복하며 `kept` 목록에 포함되지 않는다
  - `MDX-WR-2.4` ② 출력을 `readMarkdown`으로 다시 읽었을 때 중첩 `callout`(문자열 속성 `tone: "warning"` 및 지시자 문자열 규칙대로 `"2"`로 복원된 `count`), `embed`, `color`·`tooltip` 마크, `KEPT`·`KEPT_HTML` 보존 원문이 모두 복원된다

</details>

<details>
<summary><strong><code>MDX-WR-3</code></strong> `mediaUrl` 매핑을 주면 이미지와 파일 블록의 `mediaId`가 매핑된 주소로 출력된다</summary>

- **전제**: `mediaId`를 가진 `image` 블록과 `file` 블록이 담긴 `Doc`이 있다
- **행동**: `toMdx(doc, { mediaUrl: (id) => "https://cdn.example/" + id })`와 옵션 없는 `toMdx(doc)`을 각각 호출한다
- **결과**:
  - `MDX-WR-3.1` `mediaUrl`을 넘기면 두 블록 모두 `"https://cdn.example/<uuid>"` 주소로 출력된다
  - `MDX-WR-3.2` `mediaUrl`을 생략하면 `"media:<uuid>"` 주소로 출력된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-WR-4</code></strong> `null`·빈 문서, 코드 안의 백틱, 문단 시작 마크업 특수 문자를 안전하게 처리하고, 잘못된 `syntax`와 다시 읽을 수 없는 NUL·`__proto__`·깊이 초과 입력은 거절한다</summary>

- **전제**: ① `null` 및 `{ blocks: [] }`, ② 백틱 3개가 들어 있는 코드 블록과 백틱이 들어 있는 인라인 코드, ③ `# 제목 아님`, `- 목록 아님`, `1. 번호 아님`, `**별표**` 평문 문단이 담긴 `Doc`, ④ 허용되지 않는 `syntax` 옵션(`"yaml"`), NUL(`\0`)이 든 커스텀 속성, 자체 `__proto__` 키가 든 프런트매터, 65단계 중첩된 `attrs`, 33단계 중첩된 `quote` 블록이 각각 준비되어 있다
- **행동**: ①~③에 `toMdx`를 호출하고 ③의 결과를 `readMarkdown`으로 다시 읽으며, ④의 각 입력으로 `toMdx`를 호출한다
- **결과**:
  - `MDX-WR-4.1` `null`과 빈 문서는 빈 문자열(`""`)을 반환한다
  - `MDX-WR-4.2` 코드 블록은 내부 백틱보다 긴 4개 이상 백틱 펜스로, 인라인 코드는 내부 백틱보다 긴 백틱으로 감싸진다
  - `MDX-WR-4.3` ③을 다시 읽었을 때 제목·목록·굵게 마크가 아니라 원래 평문 텍스트를 가진 `paragraph`로 복원되고, ④의 모든 입력은 `code === "BAD_REQUEST"`인 `MontiError`를 던진다

</details>

---

## 4. 미변환 블록 검사 (`findKeptBlocks`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-KP-1</code></strong> 중첩 블록 트리 안에서 `kept: true`인 미변환 MDX·HTML 블록만 문서 순서대로 돌려주고 같은 언어 이름의 일반 코드 블록은 제외한다</summary>

- **전제**: 최상위에 `id: "k-1"`인 `<Tweet id="1" />`(`{ language: KEPT, kept: true }`), 인용문 안에 `id: "k-2"`인 `:::chart\n내용\n:::`(`{ language: KEPT, kept: true }`)와 `id: "k-3"`인 `<div>raw</div>`(`{ language: KEPT_HTML, kept: true }`), 그리고 `kept` 속성이 없는 일반 `ts`·`monti-mdx-kept`·`monti-html-kept` 코드 블록이 섞인 `Doc`과 일반 블록만 있는 `Doc`이 있다
- **행동**: 두 문서에 각각 `findKeptBlocks`를 호출한다
- **결과**:
  - `MDX-KP-1.1` 첫 문서에서 일반 `ts` 및 `kept` 없는 `monti-mdx-kept`·`monti-html-kept` 코드 블록은 제외하고 `blockId`가 `"k-1"`, `"k-2"`, `"k-3"`인 3건을 문서 순서대로 반환한다
  - `MDX-KP-1.2` 각 항목의 `kind`는 `"mdx"`, `"mdx"`, `"html"`, `name`은 `"Tweet"`, `"chart"`, `null`이고 `raw`가 원래 블록 텍스트와 일치한다
  - `MDX-KP-1.3` 일반 블록만 있는 문서에서는 빈 배열을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-KP-2</code></strong> `null`·비어 있거나 32단계를 초과해 중첩된 비정상 문서에서도 예외 없이 안전하게 반환한다</summary>

- **전제**: `null`, `undefined`, 그리고 40단계 중첩된 `quote` 트리가 준비되어 있다
- **행동**: 각각 `findKeptBlocks`를 호출한다
- **결과**:
  - `MDX-KP-2.1` 모두 예외를 던지지 않고 배열을 반환하며 32단계 초과 깊은 중첩에서 스택 오버플로가 나지 않는다

</details>
