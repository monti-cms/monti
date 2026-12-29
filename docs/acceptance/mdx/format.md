# MDX 전송 형식 (`mdxFormat`) 인수 조건

[`docs/refactor/mdx.md`](../../refactor/mdx.md) 2.4절의 `@monti-cms/transfer` 연동 형식(`mdxFormat`) 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 내보내기 · 가져오기 (`mdxFormat`) | `TransferBundle`을 `manifest.json`(`format: "mdx"`), `folders.json`, `media.json`, `templates.json`, 글·상태·언어별 `.mdx` 파일(`entries/<collection>/<entryId>/<state>/<locale>.mdx`)로 쓰고 다시 읽어 `exportTo` · `importFrom`과 연동한다(`syntax`: 기본 `"jsx"`, `"directive"` 선택 가능, 읽기는 양쪽 모두 자동 인식, `KEPT_HTML` 주석 왕복 지원) | 특수 문자·대소문자 컬렉션 및 같은 글의 마침표 포함 언어(`ko.published` vs `ko` 발행본) 디스크 경로 충돌 방지, 재내보내기 시 잔여 파일 무시, 쓰기 실패 후 시작한 읽기를 `incomplete: true` 매니페스트로 차단, 경로 탈출·잘못된 `entryFiles`·매니페스트↔프런트매터 불일치·일관성 위반·중복 항목·필수 파일 누락·손상 JSON/YAML·지원하지 않는 버전/형식·깊이 64단계 초과·`__proto__`·디코딩 NUL·`maxBytes` 초과/비정상 옵션·오류 원문 비노출 `BAD_REQUEST` |

---

## 1. MDX 형식 (`mdxFormat`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-FMT-1</code></strong> 폴더, 미디어, 템플릿, 다국어와 세 발행 상태, 본문 생략·빈 본문·필드 타입이 섞인 번들을 MDX 파일 묶음으로 쓰고 다시 읽으면 그대로 복원된다</summary>

- **전제**: 폴더(`parent_id` 포함), 미디어 메타데이터, 템플릿, 그리고 ① 초안 전용 언어, ② 발행본과 동일한 작업본(`published.published_at`만 존재), ③ 작업본과 다른 `published.copy`가 있는 변경본, ④ `body: undefined`(본문 없는 컬렉션)와 `body: { blocks: [] }`(빈 본문), ⑤ 문자열 `"001"`·숫자 `1`·불리언·`null`·`constructor` 필드가 포함된 `TransferBundle`과 빈 `memoryStore`가 있다
- **행동**: `mdxFormat().write(bundle, store, { docOptions: {} })` 후 `mdxFormat().read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `MDX-FMT-1.1` `manifest.json`(`version: 1`, `format: "mdx"`, `entryFiles`), `folders.json`, `media.json`, `templates.json`과 상태별 `entries/.../draft/*.mdx` · `entries/.../published/*.mdx` 파일이 생성된다
  - `MDX-FMT-1.2` `published.copy`가 있는 언어만 `published` `.mdx` 파일이 추가로 생성되고, 작업본과 동일한 발행 언어는 `draft` 파일 하나에 `publishedAt`만 기록된다
  - `MDX-FMT-1.3` `read`가 반환한 번들의 `folders`, `media`, `templates`, 글의 `folder_id`·`source_locale`, 언어별 `published.published_at`, 그리고 작업본(`draft`)과 발행본(`published.copy`) 각각의 `slug`·`fields` 타입(`"001"`, `1`, `null`, `constructor`)이 원래 값과 일치한다
  - `MDX-FMT-1.4` 본문 없는 컬렉션 글은 `body: undefined`로, 빈 본문 글은 `body: { blocks: [] }`로 구분되어 복원되고, 작업본과 `published.copy`의 본문은 블록 ID 재발급과 `colWidths` 등 비-MDX 레이아웃 보조 속성을 제외한 의미 구조(블록·마크·`mediaId`·텍스트)가 일치한다

</details>

<details>
<summary><strong><code>MDX-FMT-2</code></strong> `@monti-cms/transfer`의 `exportTo`와 `importFrom`에 `format: mdxFormat()`을 넘겨 미디어 바이너리와 커스텀 블록이 든 사이트를 기본 JSX와 선택 `syntax: "directive"` 양쪽으로 왕복한다</summary>

- **전제**: ① 기본 JSX용 소스(`callout`에 문자열·숫자 속성을 포함한 커스텀 블록, ```` ```mermaid ```` 코드 블록, HTML 주석이 든 `KEPT_HTML` 보존 블록, 실제 PNG 미디어 바이너리와 그 `mediaId`를 참조하는 이미지 블록 글)와 ② `syntax: "directive"`용 소스(문자열 속성의 `callout`, ```` ```mermaid ```` 코드 블록, `KEPT_HTML` 주석, PNG 미디어 이미지 블록), 각 대상 코어/클라이언트(실제 파일 저장소 `storage` 연결)와 빈 `memoryStore`가 준비되어 있다
- **행동**: ①에 기본 `mdxFormat()`(`syntax: "jsx"`)으로, ②에 `mdxFormat({ syntax: "directive" })`로 각각 `exportTo`를 실행한 뒤, 두 저장소 모두 기본 `mdxFormat()`으로 `importFrom`을 호출한다
- **결과**:
  - `MDX-FMT-2.1` 두 `exportTo` 결과의 `format`이 `"mdx"`이고 내보낸 글·미디어·폴더 수가 일치하며, ① 저장소의 `.mdx`에는 `<Callout ...>` JSX가, ② 저장소의 `.mdx`에는 `:::callout` 지시자가 기록되고 둘 다 ```` ```mermaid ````는 표준 코드 블록으로 출력된다
  - `MDX-FMT-2.2` 두 `importFrom` 모두 `callout` 커스텀 블록(①은 숫자 속성 타입 포함), `mermaid` 코드 블록, `KEPT_HTML` 주석 원문을 보존해 대상에 글을 복원하고, 복원된 이미지 블록의 `attrs.mediaId`가 `importResult.idMap.media[원래ID]`의 새 미디어 UUID를 가리킨다
  - `MDX-FMT-2.3` 대상 파일 저장소에서 읽은 새 미디어 파일의 바이트가 원본 PNG 바이너리와 바이트 단위로 일치한다

</details>

<details>
<summary><strong><code>MDX-FMT-3</code></strong> 대소문자만 다른 컬렉션과 마침표가 든 언어(`ko.published` vs `ko` 발행본)도 실제 디스크 디렉터리에서 경로 충돌 없이 왕복한다</summary>

- **전제**: `Posts`와 `posts` 두 컬렉션(특수 문자 포함 컬렉션 포함)이 있고, 같은 글 하나에 `ko`(작업본과 다른 `published.copy` 보유)와 `ko.published`(초안 보유) 두 언어가 함께 든 `TransferBundle`과 임시 디스크 디렉터리(`dirTarget`/`dirSource`)가 준비되어 있다
- **행동**: `mdxFormat().write(bundle, dirTarget(dir), { docOptions: {} })` 후 `mdxFormat().read(dirSource(dir), { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `MDX-FMT-3.1` 생성된 모든 `.mdx` 파일 경로를 소문자로 정규화해도(`Posts`와 `posts`, 같은 글의 `ko` 발행본과 `ko.published` 초안 포함) 중복 없이 서로 다른 경로로 디스크에 기록된다
  - `MDX-FMT-3.2` 다시 읽은 번들에 `Posts`·`posts`·`ko`(작업본과 발행본)·`ko.published`가 모두 손실 없이 복원된다

</details>

<details>
<summary><strong><code>MDX-FMT-6</code></strong> 같은 저장소에 글을 뺀 번들을 다시 내보내면 이전 잔여 `.mdx` 파일이 있더라도 새 번들의 글만 읽힌다</summary>

- **전제**: 글 2개가 담긴 번들을 `memoryStore`에 쓴 뒤, 글 1개만 남은 번들로 같은 저장소에 다시 `mdxFormat().write(...)`를 호출해 이전 `.mdx` 파일이 저장소에 남아 있다
- **행동**: `mdxFormat().read(store, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `MDX-FMT-6.1` 반환된 번들의 `entries`에 두 번째 내보내기의 글 1개만 포함되고 잔여 파일의 글은 포함되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-FMT-4</code></strong> 내보내기 도중 쓰기가 실패하면 미완료 매니페스트가 남아 불완전한 번들을 읽지 못하게 막는다</summary>

- **전제**: 기존 유효 번들이 들어 있는 저장소 위에 3번째 `write` 호출에서 오류를 던지는 `TransferTarget`이 있다
- **행동**: 실패하는 `mdxFormat().write(...)`를 실행한 뒤 해당 저장소에 `mdxFormat().read(...)`를 호출한다
- **결과**:
  - `MDX-FMT-4.1` `write`가 오류를 던진다
  - `MDX-FMT-4.2` 이어진 `read`가 `incomplete` 매니페스트 때문에 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>MDX-FMT-5</code></strong> 경로 탈출, 잘못된 형식·버전, 중복 항목, 필수 파일 누락, 매니페스트·프런트매터 불일치, 번들 일관성 위반, 손상된 JSON·YAML, 64단계 초과 깊이, `__proto__`·디코딩 NUL이 있는 번들은 읽기를 거절한다</summary>

- **전제**: 기본 크기 상한 안의 작은 파일들로 구성된 저장소들 — ① `entryFiles`에 `../escape.mdx`나 잘못된 깊이의 경로가 든 저장소, ② `format: "json"` 또는 `version: 2` 매니페스트, ③ 중복된 `(collection, entryId, locale, state)` 또는 중복 `file` 경로, ④ 필수 `folders.json` 또는 매니페스트가 가리키는 `.mdx` 파일 누락, ⑤ `manifest.json`의 `entryId`/`locale`/`state`와 `.mdx` 프런트매터 값이 다른 저장소, ⑥ `source_locale`이 `locales`에 없거나 `published.copy`에만 `body`가 있는 일관성 위반 저장소, ⑦ 손상된 `folders.json`과 깨진 YAML 프런트매터(비밀 문자열 `"secret-bundle-val"` 포함) 각각, ⑧ JSON 65단계 중첩 저장소와 YAML 65단계 중첩 저장소 각각, ⑨ `__proto__` 키 저장소와 디코딩된 NUL 문자(`\u0000`) 저장소 각각이 준비되어 있다
- **행동**: 각 저장소에 기본 옵션 `mdxFormat().read(source, { schema, docOptions: {} })`를 호출한다
- **결과**:
  - `MDX-FMT-5.1` 아홉 부류의 잘못된 저장소(⑦~⑨ 각 세부 케이스 포함) 모두 `code === "BAD_REQUEST"`인 `MontiError`를 던진다
  - `MDX-FMT-5.2` 깨진 파일 오류 메시지에 `"secret-bundle-val"` 원문이 노출되지 않는다
  - `MDX-FMT-5.3` `Object.prototype`이 오염되지 않는다

</details>

<details>
<summary><strong><code>MDX-FMT-7</code></strong> `maxBytes`를 넘는 파일, 비정상 `maxBytes`·`syntax` 옵션, 다시 읽을 수 없는 NUL·`__proto__`·깊이 초과 번들 쓰기는 저장소에 쓰기 전에 거절한다</summary>

- **전제**: ① `256`바이트를 넘는 유효한 `folders.json`이 든 저장소, ② `256`바이트를 넘는 유효한 `.mdx` 파일이 든 저장소, ③ `maxBytes: 0` 옵션, ④ 허용되지 않는 `syntax` 옵션(`"yaml"`), ⑤ 본문 커스텀 속성에 NUL(`\0`)이 든 번들, 자체 `__proto__` 키가 든 `fields` 번들, 65단계 중첩된 `fields` 번들, 33단계 중첩된 본문(`quote`) 번들 각각이 준비되어 있다
- **행동**: ①과 ②에 `mdxFormat({ maxBytes: 256 }).read(source, { schema, docOptions: {} })`를 호출하고, ③과 ④로 `mdxFormat(...)`을 호출하며, ⑤의 각 번들로 빈 `memoryStore`에 `mdxFormat().write(bundle, store, { docOptions: {} })`를 호출한다
- **결과**:
  - `MDX-FMT-7.1` ①과 ②의 읽기, ③·④의 옵션 호출, ⑤의 모든 쓰기가 `code === "BAD_REQUEST"`인 `MontiError`를 던진다
  - `MDX-FMT-7.2` ⑤의 모든 거절 사례에서 대상 저장소에 `manifest.json`을 포함한 어떤 파일도 기록되지 않는다

</details>
