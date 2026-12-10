# 인라인 · 마크 · 각주 인수 조건

| 영역 | 하는 일 | 경계 · 방어 |
|---|---|---|
| 인라인 · 내장 마크 | `text`·`hardBreak`와 내장 마크 8종(`bold`·`italic`·`underline`·`strike`·`code`·`sup`·`sub`·`link`)을 배열 순서대로 감싸 그린다 | `link`의 빈 주소·위험 URL 스킴·스킴 없는 경로·제어 문자 차단, 같은 마크(`bold`·`link` 등) 중복 중첩 방지 |
| 커스텀 마크 | 통합 `components` 맵으로 사용자 정의 마크를 연결하고 내장 마크를 덮어쓴다 | `href` 누락·위험 URL `link`는 커스텀 컴포넌트도 미호출, 미등록·`constructor`·`toString` 같은 이름의 마크는 텍스트 통과 |
| 각주 | 본문·인용·표 안 `footnoteRef`와 `footnote`를 첫 참조 순서대로 매칭해 문서 하단 목록과 양방향 앵커로 연결하고 커스텀 `components.footnote`·`footnoteBackLabel`·`idPrefix`를 지원한다 | 중복 참조 시 고유 `fnref` ID, 제목 ID 충돌 회피, 코드·각주 본문 안 참조 무시, 고아 참조·미참조 각주 생략 |

---

## 1. 인라인과 내장 마크

### 핵심 요구사항

<details>
<summary><strong><code>RND-INL-1</code></strong> 일반 텍스트와 강제 줄바꿈을 순서대로 그린다</summary>

- **전제**: `paragraph` 안에 첫 번째 `text`, `hardBreak`, 두 번째 `text`가 순서대로 들어 있는 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-INL-1.1` `<p>` 안에 첫 번째 텍스트, `<br/>`, 두 번째 텍스트가 순서대로 출력된다

</details>

<details>
<summary><strong><code>RND-INL-2</code></strong> 내장 서식 마크 7종을 각각 기본 HTML 태그로 감싸고 여러 마크가 겹치면 배열 순서대로 중첩한다</summary>

- **전제**: `bold`, `italic`, `underline`, `strike`, `code`, `sup`, `sub` 마크를 하나씩 가진 텍스트들과, `[bold, italic]` 순으로 두 마크가 겹친 텍스트가 들어 있는 `paragraph` 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-INL-2.1` 7종 마크가 각각 `<strong>`, `<em>`, `<u>`, `<s>`, `<code>`, `<sup>`, `<sub>` 태그로 출력된다
  - `RND-INL-2.2` `[bold, italic]`이 겹친 텍스트는 `<strong><em>...</em></strong>` 순서로 중첩되어 출력된다

</details>

<details>
<summary><strong><code>RND-INL-3</code></strong> 안전한 주소의 링크 마크를 링크 태그로 그린다</summary>

- **전제**: `href`가 각각 `"https://example.com"`, `"http://example.com"`, `"mailto:a@example.com"`, `"/posts/hello"`, `"#section"`인 `link` 마크 텍스트들이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-INL-3.1` 다섯 링크 모두 각각의 `href`를 가진 `<a href="...">` 요소로 출력된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-INL-4</code></strong> 링크 마크의 주소가 비어 있거나 위험한 스킴, 스킴 없는 네트워크 경로, 제어 문자가 들어 있으면 링크 태그를 만들지 않고 글자만 남긴다</summary>

- **전제**: `href`가 생략된 링크, `href`가 빈 문자열 `""`인 링크, 그리고 `href`가 각각 `"javascript:alert(1)"`, `"JAVASCRIPT:alert(1)"`, `"data:text/html,<script>"`, `"//evil.example/x"`, `"/\\evil.example"`, `"/\t/evil.example"`인 `link` 마크 텍스트들이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-INL-4.1` `<a` 태그가 하나도 출력되지 않는다
  - `RND-INL-4.2` 모든 텍스트 노드의 글자 자체는 손실 없이 그대로 출력된다

</details>

<details>
<summary><strong><code>RND-INL-5</code></strong> 같은 글자에 같은 종류의 마크가 여러 번 겹쳐 있으면 중복 감싸지 않고 첫 번째 유효한 마크 하나만 적용한다</summary>

- **전제**: `[bold, bold]`가 붙은 텍스트와 `[{ type: "link", href: "https://first.example" }, { type: "link", href: "https://second.example" }]`가 붙은 텍스트가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-INL-5.1` `bold` 중복 텍스트는 `<strong>` 태그가 한 번만 감싸진다
  - `RND-INL-5.2` `link` 중복 텍스트는 첫 번째 주소(`https://first.example`)의 `<a>` 태그 하나만 출력되고 두 번째 주소의 중첩 `<a>` 태그는 생성되지 않는다

</details>

---

## 2. 커스텀 마크와 미등록 마크

### 핵심 요구사항

<details>
<summary><strong><code>RND-MRK-1</code></strong> 사용자 정의 마크나 내장 마크 덮어쓰기 컴포넌트를 넘기면 해당 컴포넌트로 글자를 감싼다</summary>

- **전제**: 사용자 정의 `tooltip` 마크(`note` 속성 포함)와 안전한 `href`를 가진 내장 `link` 마크 텍스트가 담긴 문서와, `tooltip`·`link`용 커스텀 컴포넌트 맵이 있다
- **행동**: `components={{ tooltip: Tooltip, link: CustomLink }}`을 넘겨 `<MontiDoc doc={doc} components={components} />`를 렌더링한다
- **결과**:
  - `RND-MRK-1.1` `Tooltip` 컴포넌트가 `kind: "mark"`, `type`, `attrs`, `mark` 원본과 텍스트 `children`을 받아 출력한다
  - `RND-MRK-1.2` 기본 `<a>` 대신 `CustomLink` 컴포넌트가 호출되어 출력한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-MRK-2</code></strong> 주소가 없거나 위험한 주소가 든 링크 마크는 커스텀 링크 컴포넌트가 있어도 호출하지 않고 글자만 남긴다</summary>

- **전제**: `href`가 생략된 `link` 마크 텍스트와 `href`가 `"javascript:alert(1)"`인 `link` 마크 텍스트가 담긴 문서와, 호출 횟수를 기록하는 커스텀 `components.link` 컴포넌트가 있다
- **행동**: `<MontiDoc doc={doc} components={{ link: CustomLink }} />`를 렌더링한다
- **결과**:
  - `RND-MRK-2.1` 커스텀 `CustomLink` 컴포넌트가 한 번도 호출되지 않는다
  - `RND-MRK-2.2` 두 텍스트 글자만 그대로 출력된다

</details>

<details>
<summary><strong><code>RND-MRK-3</code></strong> 등록되지 않은 마크나 `constructor`·`toString` 같은 이름의 마크는 오류 없이 글자만 통과시킨다</summary>

- **전제**: 등록되지 않은 `type: "highlight"` 마크와 `type: "toString"`, `type: "constructor"` 마크가 붙은 텍스트들이 담긴 문서가 있다
- **행동**: `components={{}}`을 넘겨 `<MontiDoc doc={doc} components={{}} />`를 렌더링한다
- **결과**:
  - `RND-MRK-3.1` 오류를 던지지 않고 모든 텍스트 글자를 그대로 출력한다

</details>

---

## 3. 각주

### 핵심 요구사항

<details>
<summary><strong><code>RND-FTN-1</code></strong> 본문에서 참조된 각주는 본문 위치에 나타나지 않고 문서 맨 아래 각주 목록에 첫 참조 순서대로 번호를 매겨 서로 앵커로 연결한다</summary>

- **전제**: 문서 앞쪽에 `id: "second"` `footnote` 블록, 가운데 `paragraph`에 `footnoteRef("first")` 뒤이어 `footnoteRef("second")`, 뒤쪽에 `id: "first"` `footnote` 블록이 배치된 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-1.1` 본문 문단 안에 `<sup><a id="fnref-1" href="#fn-1">1</a></sup>`과 `<sup><a id="fnref-2" href="#fn-2">2</a></sup>`가 순서대로 출력된다
  - `RND-FTN-1.2` `footnote` 블록은 문서 앞쪽·본문 중간에 출력되지 않고 문서 맨 아래 `<section data-monti-footnotes=""><ol>` 안에 `first`(`id="fn-1"`), `second`(`id="fn-2"`) 순서로 출력된다
  - `RND-FTN-1.3` 각주 항목마다 본문으로 돌아가는 `<a href="#fnref-1" aria-label="본문으로 돌아가기">↩</a>`, `<a href="#fnref-2" aria-label="본문으로 돌아가기">↩</a>` 링크가 포함된다

</details>

<details>
<summary><strong><code>RND-FTN-2</code></strong> 같은 각주를 본문에서 여러 번 참조하면 같은 번호를 쓰되 각 참조마다 겹치지 않는 앵커 ID를 붙인다</summary>

- **전제**: 하나의 `footnote` 블록(`id: "note"`)을 본문에서 두 번 참조(`footnoteRef("note")`)하는 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-2.1` 첫 번째 참조는 `id="fnref-1"`, 두 번째 참조는 `id="fnref-1-2"`를 가지며 둘 다 `href="#fn-1"`과 번호 `1`을 출력한다
  - `RND-FTN-2.2` 하단 각주 목록에는 `id="fn-1"` 항목이 한 번만 출력된다

</details>

<details>
<summary><strong><code>RND-FTN-3</code></strong> 표 칸이나 인용 블록 안에 있는 각주 참조도 본문과 같은 순서 규칙으로 번호를 매겨 연결한다</summary>

- **전제**: `quote` 안 `paragraph`에서 첫 번째 각주를 참조하고, 뒤이은 `table` 셀 안에서 두 번째 각주를 참조하며, 두 `footnote` 블록이 선언된 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-3.1` 인용 안 참조가 `id="fnref-1"`·`href="#fn-1"`(번호 `1`)로, 표 셀 안 참조가 `id="fnref-2"`·`href="#fn-2"`(번호 `2`)로 출력된다
  - `RND-FTN-3.2` 하단 각주 목록에 첫 번째 각주(`id="fn-1"`)와 두 번째 각주(`id="fn-2"`)가 순서대로 출력된다

</details>

<details>
<summary><strong><code>RND-FTN-4</code></strong> 커스텀 각주 블록 컴포넌트와 돌아가기 라벨을 넘기면 각주 앵커는 유지한 채 내용과 돌아가기 라벨을 반영한다</summary>

- **전제**: 본문에서 참조된 `footnote` 블록이 담긴 문서와 커스텀 `components.footnote` 컴포넌트가 있다
- **행동**: `<MontiDoc doc={doc} components={{ footnote: CustomFootnote }} footnoteBackLabel="Back to content" />`를 렌더링한다
- **결과**:
  - `RND-FTN-4.1` 하단 `<section data-monti-footnotes=""><ol><li id="fn-1">` 안에 `CustomFootnote`가 `kind: "block"`, `type`, `attrs`, `block` 원본과 렌더링된 인라인 `children`을 받아 출력된다
  - `RND-FTN-4.2` 같은 `<li>` 안에 `<a href="#fnref-1" aria-label="Back to content">↩</a>` 링크가 유지된다

</details>

<details>
<summary><strong><code>RND-FTN-5</code></strong> 본문 렌더링에 ID 접두어를 주면 제목과 각주 앵커 모두 접두어가 붙어 서로 연결된다</summary>

- **전제**: `"소개"` `heading` 하나와 본문에서 참조되는 `footnote` 하나가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} idPrefix="en-" />`를 렌더링한다
- **결과**:
  - `RND-FTN-5.1` 제목 요소의 `id`가 `"en-소개"`로 출력된다
  - `RND-FTN-5.2` 본문 참조는 `id="en-fnref-1"`·`href="#en-fn-1"`로, 하단 각주는 `id="en-fn-1"`·돌아가기 `href="#en-fnref-1"`로 연결된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-FTN-6</code></strong> 대응하는 각주 블록이 없는 각주 참조나 본문에서 참조되지 않은 각주 블록은 그리지 않는다</summary>

- **전제**: 존재하지 않는 `id: "missing"`을 가리키는 `footnoteRef`와, 어디에서도 참조되지 않은 `id: "unused"` `footnote` 블록이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-6.1` 본문에 각주 참조 `<sup>`가 출력되지 않는다
  - `RND-FTN-6.2` 하단 `<section data-monti-footnotes="">` 자체가 출력되지 않는다

</details>

<details>
<summary><strong><code>RND-FTN-7</code></strong> 문서 제목에 각주 기본 ID와 같은 ID가 이미 쓰였으면 각주에 겹치지 않는 다른 ID를 배정해 연결한다</summary>

- **전제**: 제목 텍스트가 `"fn-1"`과 `"fnref-1"`인 `heading` 블록 둘과, 본문에서 참조되는 `footnote` 블록 하나가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-7.1` 두 제목 요소의 `id`는 `"fn-1"`, `"fnref-1"` 그대로 유지된다
  - `RND-FTN-7.2` 본문 각주 참조와 하단 각주 항목은 제목과 겹치지 않는 고유 `id`(`fnref-1-2`, `fn-1-2`)로 배정되어 `href`로 서로 정확히 연결된다

</details>

<details>
<summary><strong><code>RND-FTN-8</code></strong> 코드 블록이나 각주 본문 안에 들어 있는 각주 참조는 수집하거나 출력하지 않는다</summary>

- **전제**: `codeBlock` 안에 `footnoteRef("in-code")`가 들어 있고, 본문에서 참조되는 각주(`id: "outer"`)의 본문 안에 `footnoteRef("nested")`가 들어 있으며, `"in-code"`·`"outer"`·`"nested"` 세 `footnote` 블록이 선언된 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-FTN-8.1` 하단 각주 목록에는 본문에서 참조된 `"outer"` 항목 하나만 출력되고 `"in-code"`와 `"nested"`는 출력되지 않는다
  - `RND-FTN-8.2` 코드 블록과 각주 본문 안에 각주 참조 `<sup>` 링크가 출력되지 않는다

</details>
