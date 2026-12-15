# 목차 · 블록 · 미디어 인수 조건

| 영역 | 하는 일 | 경계 · 방어 |
|---|---|---|
| 목차 · 제목 ID | `tocOf`가 읽기 순서대로 제목 목차를 뽑고 중복 제목 번호·`idPrefix`를 적용하며, `<MontiDoc />`가 본문 제목에 같은 앵커 ID와 태그를 붙인다 | 기호만 있는 제목의 기본 ID(`section`), 1~6 밖 단계의 2단계 정규화, 중첩 32단계 상한 |
| 내장 블록 | `paragraph`·`quote`·`divider`·`codeBlock`·`bulletList`·`orderedList`·`checklist`·`listItem`·`table`을 기본 HTML 태그로 그린다 | 잘못된 언어 이름 클래스 차단, 비정상 `start` 생략, 잘못된 표 행·칸·비정상 인라인·위험 링크 방어, 중첩 32단계 상한 차단 |
| 미디어 연결 | `image`·`file` 블록의 `mediaId`(배열·`Map`·객체)나 직접 적은 `src`·`url`로 그리고, 다중 `mediaIds` 블록에 `mediaList`를 넘긴다 | 없는 ID에서 빈 이미지·자리표시 링크 유지, 위험 URL 스킴·제어 문자 차단(커스텀 컴포넌트 포함), 상속된 속성 오참조 차단 |
| 커스텀 블록 · 유틸 | 통합 `components` 맵으로 사용자 정의 블록을 연결하고 내장 블록(`table` 포함)을 덮어쓰며, 공개 `isSafeUrl`을 제공한다 | 미등록 블록 및 그 내부 각주 건너뛰기, `constructor`·`toString` 같은 이름의 블록 호출 차단 |

---

## 1. 목차 · 제목 ID

### 핵심 요구사항

<details>
<summary><strong><code>RND-TOC-1</code></strong> 문서의 제목 블록에서 읽기 순서대로 목차 항목을 뽑아낸다</summary>

- **전제**: 최상위 `heading`(한글·영문·공백·결합 문자 `"e\u0301"` 포함, `level: 1`), `quote` 안에 중첩된 `heading`(`level: 3`), 그리고 `hardBreak`를 포함한 `heading`(`level: 2`)이 순서대로 담긴 문서가 있다
- **행동**: `tocOf(doc)`를 호출한다
- **결과**:
  - `RND-TOC-1.1` 최상위 제목, 인용 안 제목, 줄바꿈 포함 제목 순으로 3개의 `{ id, level, text }` 항목을 반환한다
  - `RND-TOC-1.2` 첫 번째 항목의 `id`에 유니코드 결합 문자(`\p{M}`)가 지워지지 않고 유지된다
  - `RND-TOC-1.3` `hardBreak`가 들어 있던 제목의 `text`는 줄바꿈 자리가 공백 한 칸으로 이어지고 앞뒤 공백이 정리되어 있다

</details>

<details>
<summary><strong><code>RND-TOC-2</code></strong> 같은 제목이 여러 번 나오면 뒤에 나온 제목마다 겹치지 않는 번호를 붙여 ID를 구분한다</summary>

- **전제**: 제목 텍스트가 순서대로 `"소개"`, `"소개-2"`, `"소개"`인 `heading` 블록 셋이 담긴 문서가 있다
- **행동**: `tocOf(doc)`를 호출한다
- **결과**:
  - `RND-TOC-2.1` 세 항목의 `id`가 순서대로 `"소개"`, `"소개-2"`, `"소개-3"`이다

</details>

<details>
<summary><strong><code>RND-TOC-3</code></strong> 본문 제목 요소에 목차와 같은 앵커 ID와 제목 단계 태그를 붙인다</summary>

- **전제**: 제목 텍스트가 `"소개"`, `"소개-2"`, `"소개"`이고 단계가 각각 `1`, `3`, `6`인 `heading` 블록 셋이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-TOC-3.1` 세 제목이 각각 `<h1>`, `<h3>`, `<h6>` 태그로 출력되고 `id` 속성이 `"소개"`, `"소개-2"`, `"소개-3"`으로 `tocOf(doc)` 결과와 일치한다

</details>

<details>
<summary><strong><code>RND-TOC-4</code></strong> 목차 추출에 접두어를 주면 모든 제목 ID 앞에 해당 접두어가 붙는다</summary>

- **전제**: 제목 텍스트가 `"소개"`, `"소개"`인 `heading` 블록 둘이 담긴 문서가 있다
- **행동**: `tocOf(doc, { idPrefix: "ko-" })`를 호출한다
- **결과**:
  - `RND-TOC-4.1` 두 항목의 `id`가 순서대로 `"ko-소개"`, `"ko-소개-2"`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-TOC-5</code></strong> 글자가 없거나 기호만 있는 제목에는 기본 앵커 ID를 부여한다</summary>

- **전제**: 내용이 비어 있는 `heading`과 특수 기호(`"!!!"`)만 있는 `heading` 둘이 담긴 문서가 있다
- **행동**: `tocOf(doc)`를 호출한다
- **결과**:
  - `RND-TOC-5.1` 두 항목의 `id`가 순서대로 `"section"`, `"section-2"`이다

</details>

<details>
<summary><strong><code>RND-TOC-6</code></strong> 제목 단계가 1~6 정수가 아니거나 비어 있으면 목차에서 2단계로 정규화한다</summary>

- **전제**: `attrs.level`이 생략된 제목, `0`인 제목, `7`인 제목, `2.5`인 제목 넷이 담긴 문서가 있다
- **행동**: `tocOf(doc)`를 호출한다
- **결과**:
  - `RND-TOC-6.1` 네 항목 모두 `level`이 `2`이다

</details>

<details>
<summary><strong><code>RND-TOC-7</code></strong> 제목 단계가 1~6 정수가 아니거나 비어 있으면 본문에서 2단계 제목 태그로 그린다</summary>

- **전제**: `attrs.level`이 생략된 제목, `0`인 제목, `7`인 제목, `2.5`인 제목 넷이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-TOC-7.1` 네 제목 모두 `<h2>` 태그로 출력된다

</details>

<details>
<summary><strong><code>RND-TOC-8</code></strong> 목차 추출은 블록 중첩 32단계 안의 제목만 포함하고 33단계부터는 멈춘다</summary>

- **전제**: 최상위(1단계)부터 `quote`를 31단계까지 중첩하고, 그 안의 32단계에 `heading` 하나와 32단계 `quote`를 나란히 둔 뒤, 그 32단계 `quote` 안의 33단계에 또 다른 `heading`을 둔 문서가 있다
- **행동**: `tocOf(doc)`를 호출한다
- **결과**:
  - `RND-TOC-8.1` 32단계 제목만 결과에 포함되고 33단계 제목은 포함되지 않는다

</details>

---

## 2. 내장 텍스트 · 목록 · 인용 · 구분선 · 표 블록

### 핵심 요구사항

<details>
<summary><strong><code>RND-BLK-1</code></strong> 문단, 인용, 구분선 블록을 기본 HTML 태그로 그린다</summary>

- **전제**: `paragraph`, 내부에 `paragraph`를 담은 `quote`, `divider`가 순서대로 들어 있는 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-1.1` `paragraph`가 `<p>` 요소로 출력된다
  - `RND-BLK-1.2` `quote`가 내부 `<p>`를 감싼 `<blockquote>` 요소로 출력된다
  - `RND-BLK-1.3` `divider`가 `<hr/>` 요소로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-2</code></strong> 코드 블록은 안의 글자와 줄바꿈을 서식 해석 없이 그대로 출력하고 유효한 언어 이름을 클래스로 붙인다</summary>

- **전제**: `attrs.language`가 `" ts "`이고 `content`에 `bold` 마크가 붙은 텍스트, `hardBreak`, 일반 텍스트가 들어 있는 `codeBlock`과 `language`가 없는 `codeBlock`이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-2.1` 첫 번째 코드 블록에 `class="language-ts"`가 붙고 두 줄이 `\n`으로 이어진 평문으로 출력된다
  - `RND-BLK-2.2` 첫 번째 코드 블록 안에 `<strong>` 태그가 생기지 않는다
  - `RND-BLK-2.3` 두 번째 코드 블록은 `class` 속성 없는 `<pre><code>`로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-3</code></strong> 글머리 목록과 번호 목록을 기본 목록 태그로 그리고 시작 번호가 2 이상인 번호 목록에는 시작 번호를 붙인다</summary>

- **전제**: `listItem` 안에 중첩된 `bulletList`를 포함한 `bulletList`, `start`가 없는 `orderedList`, `attrs.start`가 `3`인 `orderedList`가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-3.1` 글머리 목록과 `listItem` 안 중첩 목록이 `<ul><li>` 구조로 출력된다
  - `RND-BLK-3.2` `start`가 없는 번호 목록은 `start` 속성 없는 `<ol><li>` 구조로 출력된다
  - `RND-BLK-3.3` `start: 3`인 번호 목록은 `<ol start="3">`으로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-4</code></strong> 체크리스트의 각 항목은 완료 여부에 따라 읽기 전용 체크박스와 함께 그린다</summary>

- **전제**: `attrs.checked`가 `true`인 `listItem`과 `checked`가 생략된 `listItem`을 담은 `checklist` 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-4.1` 바깥 목록이 `<ul data-monti-checklist="">`로 출력된다
  - `RND-BLK-4.2` 완료된 항목은 `data-checked="true"`와 `type="checkbox"`, `disabled`, `readOnly`, `checked` 속성을 가진 `<input>`을 포함한다
  - `RND-BLK-4.3` 완료되지 않은 항목은 `data-checked="false"`와 `type="checkbox"`, `disabled`, `readOnly` 속성을 가지되 `checked`가 없는 `<input>`을 포함한다

</details>

<details>
<summary><strong><code>RND-BLK-5</code></strong> 머리글 행이 있는 표는 첫 행을 머리글로, 나머지 행을 본문으로 그리고 각 칸 안의 서식도 함께 그린다</summary>

- **전제**: `attrs.header`가 `true`이고 `attrs.rows`에 두 행이 들어 있으며, 첫 행 셀에는 `bold` 마크가, 둘째 행 셀에는 안전한 `link` 마크가 포함된 `table` 블록 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-5.1` 첫 행이 `<thead><tr><th>` 안에 `<strong>` 서식과 함께 출력된다
  - `RND-BLK-5.2` 둘째 행이 `<tbody><tr><td>` 안에 `<a href="...">` 링크와 함께 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-6</code></strong> 머리글 행이 없는 표는 모든 행을 본문으로 그린다</summary>

- **전제**: `attrs.header`가 생략되고 `attrs.rows`에 두 행이 들어 있는 `table` 블록 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-6.1` `<thead>` 없이 두 행 모두 `<tbody><tr><td>`로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-7</code></strong> 머리글 행만 있고 본문 행이 없는 표는 빈 본문 영역을 만들지 않는다</summary>

- **전제**: `attrs.header`가 `true`이고 `attrs.rows`에 행이 하나뿐인 `table` 블록 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-7.1` 첫 행이 `<thead><tr><th>`로 출력되고 `<tbody>` 태그는 출력되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-BLK-8</code></strong> 코드 블록 언어 이름에 공백이나 허용되지 않은 기호가 섞여 있으면 언어 클래스를 붙이지 않는다</summary>

- **전제**: `attrs.language`가 `"ts extra-class"`, `"js/bad"`, `"   "`인 세 `codeBlock`이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-8.1` 세 코드 블록 모두 `class` 속성 없는 `<pre><code>`로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-9</code></strong> 번호 목록의 시작 번호가 1이거나 양의 정수가 아니면 시작 번호 속성을 생략한다</summary>

- **전제**: `attrs.start`가 각각 `1`, `0`, `-2`, `1.5`인 네 `orderedList`가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-9.1` 네 번호 목록 모두 `start` 속성 없는 `<ol>`로 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-10</code></strong> 표에 비정상 행·칸·인라인이나 위험 링크가 섞여 있어도 오류 없이 안전한 내용만 그린다</summary>

- **전제**: `attrs.rows`가 빈 배열 `[]`인 표, `attrs.rows`가 배열이 아닌 표, 그리고 `null` 행과 비배열 칸, `{ type: "text", text: {} }` 비정상 인라인 칸, `javascript:` 링크 마크가 붙은 텍스트 칸, 정상 텍스트 칸이 섞인 표가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-10.1` 빈 표와 비배열 표는 출력되지 않고 유효한 표 하나만 `<table>`로 출력된다
  - `RND-BLK-10.2` 비배열 칸과 비정상 인라인 칸이 예외 없이 빈 `<td></td>`로 출력되고 정상 칸이 출력된다
  - `RND-BLK-10.3` 표 셀 안의 위험 링크는 `<a>` 태그 없이 글자만 출력된다

</details>

<details>
<summary><strong><code>RND-BLK-11</code></strong> 본문 렌더링은 블록 중첩 32단계까지는 정상으로 그리고 33단계부터는 각주 참조를 포함해 그리지 않고 멈춘다</summary>

- **전제**: 최상위(1단계)부터 `quote`를 31단계까지 중첩하고, 32단계에 `heading`·`footnoteRef("deep-ok")` 문단과 32단계 `quote`를 나란히 둔 뒤, 32단계 `quote` 안의 33단계에 `heading`·`footnoteRef("deep-cut")` 문단을 두며, 두 `footnote` 블록이 최상위에 선언된 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-11.1` 32단계 제목과 32단계 각주(`deep-ok`)는 출력된다
  - `RND-BLK-11.2` 33단계 제목과 33단계 각주(`deep-cut`)는 본문과 하단 각주 목록 어디에도 출력되지 않는다

</details>

<details>
<summary><strong><code>RND-BLK-12</code></strong> 표 블록에 유효한 열 폭 비율이 있으면 <code>colgroup</code>으로 너비를 지정하고 비정상 값은 무시한다</summary>

- **전제**: `attrs.colWidths`가 `[30, 70]`인 2열 표와 `colWidths`가 비정상(`[-10, 110]`, `[50]`, `[NaN, 50]`)인 세 표가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-12.1` 첫 번째 표는 `<table>` 안에 `<colgroup><col style="width:30%"/><col style="width:70%"/></colgroup>`을 출력한다
  - `RND-BLK-12.2` 비정상 `colWidths`를 가진 세 표는 `<colgroup>` 없이 `<table>`만 안전하게 출력한다

</details>

<details>
<summary><strong><code>RND-BLK-13</code></strong> 문단·제목·인용 블록에 유효한 정렬 속성이 있으면 <code>data-align</code>으로 출력하고 비정상 값은 생략한다</summary>

- **전제**: `attrs.align`이 `"center"`인 `paragraph`, `"right"`인 `heading`(level 2), `"left"`인 `quote`, 그리고 허용되지 않은 `"justify"`인 `paragraph`가 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-BLK-13.1` 앞 세 블록은 각각 `<p data-align="center">`, `<h2 data-align="right">`, `<blockquote data-align="left">`로 출력된다
  - `RND-BLK-13.2` `"justify"`가 적힌 문단은 `data-align` 속성 없이 `<p>`로 출력된다

</details>

---

## 3. 이미지 · 파일 미디어 연결

### 핵심 요구사항

<details>
<summary><strong><code>RND-MED-1</code></strong> 이미지 블록은 전달된 미디어 배열에서 주소를 찾아 이미지와 캡션을 그린다</summary>

- **전제**: 대문자 UUID `mediaId`와 `alt`, `caption`이 있는 `image` 블록과, 소문자 UUID `mediaId`만 있고 `caption`이 없는 `image` 블록이 담긴 문서가 있고, 두 항목(소문자 `id`, `url`, 양의 정수 `width`·`height`)이 담긴 `media` 배열이 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} />`를 렌더링한다
- **결과**:
  - `RND-MED-1.1` 첫 번째 이미지는 대소문자 구분 없이 매칭되어 `<figure>` 안에 해당 `src`, `alt`, `width`, `height`를 가진 `<img>`와 `<figcaption>`이 출력된다
  - `RND-MED-1.2` 두 번째 이미지는 `<figure>` 안에 `alt=""`를 가진 `<img>`가 출력되고 `<figcaption>`은 출력되지 않는다

</details>

<details>
<summary><strong><code>RND-MED-2</code></strong> 파일 블록은 맵 형태의 미디어 정보로 다운로드 링크를 그린다</summary>

- **전제**: `label`이 있고 `filename: "report.pdf"`인 미디어를 가리키는 `file` 블록, `label`이 없고 `filename: "guide.pdf"`인 미디어를 가리키는 `file` 블록, `label`과 `filename`이 모두 없는 미디어를 가리키는 `file` 블록이 담긴 문서와, 세 항목이 담긴 `Map` 형태 `media`가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaMap} />`를 렌더링한다
- **결과**:
  - `RND-MED-2.1` 첫 번째 파일은 `<div data-monti-file="">` 안에 `download="report.pdf"`와 라벨 문구를 가진 `<a>`로 출력된다
  - `RND-MED-2.2` 두 번째 파일은 링크 문구로 `"guide.pdf"`를 사용하고 `download="guide.pdf"` 속성을 가진다
  - `RND-MED-2.3` 세 번째 파일은 링크 문구로 `media.url`을 사용하고 `download=""` 속성을 가진다

</details>

<details>
<summary><strong><code>RND-MED-3</code></strong> 일반 객체 형태로 넘긴 미디어 정보에서도 이미지와 파일을 찾아 그린다</summary>

- **전제**: `mediaId`를 가진 `image` 블록과 `file` 블록이 담긴 문서와, 두 `mediaId`를 키로 가진 일반 객체(`Record`) 형태 `media`가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaRecord} />`를 렌더링한다
- **결과**:
  - `RND-MED-3.1` `image` 블록이 객체에서 찾은 주소로 `<img>`를 출력한다
  - `RND-MED-3.2` `file` 블록이 객체에서 찾은 주소로 다운로드 `<a>`를 출력한다

</details>

<details>
<summary><strong><code>RND-MED-4</code></strong> 미디어 목록에 없어도 블록에 직접 적은 안전한 주소로 이미지와 파일을 그린다</summary>

- **전제**: `mediaId` 없이 안전한 `attrs.src`를 적은 `image` 블록과 안전한 `attrs.url`·`attrs.label`을 적은 `file` 블록이 담긴 문서가 있다
- **행동**: `media` 없이 `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-MED-4.1` `image` 블록이 직접 적은 `src`를 가진 `<img>`로 출력된다
  - `RND-MED-4.2` `file` 블록이 직접 적은 `href`, `download=""`, 라벨을 가진 `<a>`로 출력된다

</details>

<details>
<summary><strong><code>RND-MED-5</code></strong> 다중 미디어를 참조하는 커스텀 블록에는 안전한 미디어 목록을 순서대로 넘긴다</summary>

- **전제**: `attrs.mediaIds`에 유효한 ID 둘, 없는 ID 하나, 위험 URL(`javascript:`)을 가진 ID 하나가 순서대로 담긴 사용자 정의 `gallery` 블록 문서와, 해당 미디어 배열, 그리고 받은 `mediaList`를 출력하는 커스텀 `gallery` 컴포넌트가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} components={{ gallery: Gallery }} />`를 렌더링한다
- **결과**:
  - `RND-MED-5.1` `Gallery` 컴포넌트가 없는 ID와 위험 URL 항목을 제외한 유효 미디어 2건만 원래 순서대로 담은 `mediaList`를 받는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-MED-6</code></strong> 미디어 목록에 없는 ID를 가리키는 이미지와 파일 블록은 주소 없이 빈 이미지와 자리표시 링크로 그린다</summary>

- **전제**: 전달된 `media`에 없는 `mediaId`와 `alt`·`caption`을 가진 `image` 블록, 그리고 없는 `mediaId`와 `label`을 가진 `file` 블록이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} media={[]} />`를 렌더링한다
- **결과**:
  - `RND-MED-6.1` `image` 블록은 `src` 속성이 없는 `<img alt="..."/>`와 `<figcaption>`을 담은 `<figure>`로 출력된다
  - `RND-MED-6.2` `file` 블록은 `href`와 `download` 속성이 없는 `<a>라벨</a>`을 담은 `<div data-monti-file="">`로 출력된다

</details>

<details>
<summary><strong><code>RND-MED-7</code></strong> 미디어 주소나 직접 적은 주소가 허용되지 않은 URL 스킴이거나 제어 문자를 포함하면 주소 속성을 빼고 그린다</summary>

- **전제**: `media.url`이 `"javascript:alert(1)"`, `"data:image/svg+xml,<svg/>"`, `"//evil.example/a.png"`, `"https://cdn.example/\na.pdf"`인 항목들을 참조하는 `image`·`file` 블록과, `attrs.src`가 `"javascript:alert(2)"`인 `image` 블록이 담긴 문서가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} />`를 렌더링한다
- **결과**:
  - `RND-MED-7.1` 출력된 모든 `<img>`에 `src` 속성이 없다
  - `RND-MED-7.2` 출력된 모든 `<a>`에 `href`와 `download` 속성이 없다
  - `RND-MED-7.3` 출력에 `javascript:`, `data:`, `//evil.example` 문자열이 포함되지 않는다

</details>

<details>
<summary><strong><code>RND-MED-8</code></strong> 위험한 미디어 주소는 커스텀 블록 컴포넌트에도 넘기지 않는다</summary>

- **전제**: `media.url`이 `"javascript:alert(1)"`인 항목을 참조하는 `image` 블록 문서와, 전달받은 `props.media`를 기록하는 커스텀 `components.image` 컴포넌트가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} components={{ image: CustomImage }} />`를 렌더링한다
- **결과**:
  - `RND-MED-8.1` `CustomImage` 컴포넌트가 받은 `media` 값이 `undefined`이다

</details>

<details>
<summary><strong><code>RND-MED-9</code></strong> 미디어 객체가 프로토타입에서 상속받은 속성은 유효한 미디어로 취급하지 않는다</summary>

- **전제**: 유효한 UUID `mediaId`를 참조하는 `image` 블록 문서와, 해당 UUID 키와 안전한 `https:` URL을 프로토타입에만 둔 객체(`Object.create({ [uuid]: { id: uuid, url: "https://cdn.example/a.png" } })`)가 `media`로 주어진다
- **행동**: `<MontiDoc doc={doc} media={inheritedMedia} />`를 렌더링한다
- **결과**:
  - `RND-MED-9.1` 상속된 미디어를 무시해 `src` 속성 없는 `<img>`가 출력되고 상속된 URL이 포함되지 않는다

</details>

<details>
<summary><strong><code>RND-MED-10</code></strong> 이미지 블록의 장식 여부, 정렬, 너비 비율을 시맨틱 속성과 스타일로 반영한다</summary>

- **전제**: `decorative: true`와 `alt: "무시할 설명"`이 함께 들어 있는 이미지, `align: "right"`와 `widthPercent: 60`이 들어 있는 이미지, 그리고 비정상 값(`align: "diagonal"`, `widthPercent: 150`)이 들어 있는 이미지 문서가 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} />`를 렌더링한다
- **결과**:
  - `RND-MED-10.1` `decorative: true` 이미지는 `<img alt="" />`로 출력된다
  - `RND-MED-10.2` 유효한 `align`과 `widthPercent`는 `<figure data-align="right" style="width:60%">`로 출력된다
  - `RND-MED-10.3` 허용되지 않은 `align`과 `1..100` 범위를 벗어난 `widthPercent`는 속성과 스타일을 생략하고 안전하게 출력된다

</details>

---

## 4. 커스텀 블록과 유틸

### 핵심 요구사항

<details>
<summary><strong><code>RND-EXT-1</code></strong> 사용자 정의 블록 컴포넌트를 넘기면 해당 블록의 속성과 렌더링된 자식을 받아 그린다</summary>

- **전제**: `attrs.tone`과 자식 `paragraph`를 가진 사용자 정의 `callout` 블록 문서와, `callout`용 React 컴포넌트가 있다
- **행동**: `components={{ callout: Callout }}`을 넘겨 `<MontiDoc doc={doc} components={components} />`를 렌더링한다
- **결과**:
  - `RND-EXT-1.1` `Callout` 컴포넌트가 `kind: "block"`, `type`, `attrs`, `block` 원본과 렌더링된 `<p>` 자식을 `children`으로 받아 그 결과를 출력한다

</details>

<details>
<summary><strong><code>RND-EXT-2</code></strong> 내장 블록과 같은 이름으로 컴포넌트를 넘기면 기본 태그 대신 전달한 컴포넌트로 그리며 제목 ID, 미디어, 표 본문을 함께 넘긴다</summary>

- **전제**: `heading`, `image`, `codeBlock`, `table`(안전·위험 링크 포함)이 담긴 문서와, `media` 배열, 그리고 네 내장 블록을 덮어쓰는 커스텀 컴포넌트 맵이 있다
- **행동**: `<MontiDoc doc={doc} media={mediaList} components={overrides} />`를 렌더링한다
- **결과**:
  - `RND-EXT-2.1` 커스텀 `heading` 컴포넌트가 `tocOf(doc)`와 동일한 `headingId`와 렌더링된 인라인 `children`을 받아 출력한다
  - `RND-EXT-2.2` 커스텀 `image` 컴포넌트가 매칭된 `media` 객체를 받아 출력한다
  - `RND-EXT-2.3` 커스텀 `codeBlock` 컴포넌트가 평문 문자열 `children`과 `attrs`를 받아 기본 `<pre><code>` 대신 출력한다
  - `RND-EXT-2.4` 커스텀 `table` 컴포넌트가 위험 링크가 걸러진 `<thead>`/`<tbody>`를 `children`으로 받아 출력한다

</details>

<details>
<summary><strong><code>RND-EXT-3</code></strong> 공개 안전 주소 검사 함수는 허용된 스킴만 통과시키고 위험한 값과 비문자열을 거절한다</summary>

- **전제**: 허용 주소(`https:`, `http:`, `mailto:`, `/path`, `#id`)와 차단 값(`""`, `null`, `"javascript:alert(1)"`, `"//evil.example"`, `"/\npath"`)이 주어진다
- **행동**: 각 값에 `isSafeUrl`을 호출한다
- **결과**:
  - `RND-EXT-3.1` 허용 주소 다섯 개는 모두 `true`를 반환한다
  - `RND-EXT-3.2` 차단 값 다섯 개는 모두 `false`를 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>RND-EXT-4</code></strong> 등록되지 않은 종류의 블록과 그 안의 각주 참조는 오류를 내지 않고 건너뛴다</summary>

- **전제**: `footnoteRef("inside-unknown")`가 담긴 문단을 자식으로 가진 미등록 `type: "unknownWidget"` 블록 앞뒤로 `paragraph`가 놓이고 `"inside-unknown"` `footnote` 블록이 선언된 문서가 있다
- **행동**: 추가 `components` 없이 `<MontiDoc doc={doc} />`를 렌더링한다
- **결과**:
  - `RND-EXT-4.1` 앞뒤 `paragraph`만 출력되고 미등록 블록은 오류 없이 생략된다
  - `RND-EXT-4.2` 미등록 블록 안의 각주 참조가 수집되지 않아 하단 `<section data-monti-footnotes="">`가 출력되지 않는다

</details>

<details>
<summary><strong><code>RND-EXT-5</code></strong> `constructor`나 `toString` 같은 이름의 블록은 컴포넌트로 잘못 그리지 않는다</summary>

- **전제**: `type`이 `"constructor"`와 `"toString"`인 블록들이 담긴 문서가 있다
- **행동**: `components={{}}`을 넘겨 `<MontiDoc doc={doc} components={{}} />`를 렌더링한다
- **결과**:
  - `RND-EXT-5.1` 오류를 던지지 않고 빈 문자열을 출력한다

</details>
