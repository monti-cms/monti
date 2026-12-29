# `@monti-cms/mdx` 설계

상태: 설계 확정 (2026-12-29). core 내장 방침을 철회하고 외부 변환 · 전송 형식 · 관리자 확장 패키지로 유지한다.

## 1. 책임과 경계

- **순수 Markdown/MDX 변환 (`@monti-cms/mdx`)**: Markdown/MDX 문자열과 Monti 문서 JSON(`Doc`) 사이의 읽기(`readMarkdown`) · 쓰기(`toMdx`) · 미변환 블록 검사(`findKeptBlocks`)를 담당한다. `core`에는 Markdown/MDX 파서나 변환 의존성을 두지 않는다.
- **`@monti-cms/transfer` 형식 연동 (`mdxFormat`)**: `@monti-cms/transfer`의 `TransferFormat`을 구현해 `exportTo` · `importFrom`으로 번들을 `.mdx` 파일 묶음(프런트매터 + 본문)으로 내보내고 다시 가져올 수 있게 한다.
- **표시 플러그인 (`mdx`)과 관리자 화면 확장 (`@monti-cms/mdx/admin`)**:
  - `mdx()`는 `Plugin`(`{ name: "@monti-cms/mdx" }`)을 돌려준다. 서버에 Operation을 추가하지 않고, `monti.config.ts`의 `plugins`에 등록해 `withMonti` · `monti prepare`가 `@monti-cms/mdx/admin`과 `@monti-cms/mdx/admin.css`를 자동 연결하게 한다.
  - `@monti-cms/mdx/admin`은 `@monti-cms/admin`의 `AdminPlugin` 계약으로 편집기의 `"MDX로 보기"` 전체 화면 보기(`editorViews`)와 미변환 블록 글쓰기 진단(`diagnoseEntry`)을 제공한다. 옛 코어의 `attach` · `importers` · `publishChecks` · `documentViews` 슬롯은 복원하지 않는다.
- **의존 방향**:
  - `@monti-cms/mdx`는 `@monti-cms/core`(타입 · `MontiError` · `validateDoc`)와 `@monti-cms/transfer`(`TransferFormat` 타입)만 사용한다. `@monti-cms/admin`이나 `@monti-cms/ui`를 루트 엔트리에서 import하지 않는다.
  - `@monti-cms/mdx/admin`은 브라우저 안전 번들로 유지하며 `@monti-cms/core` 런타임에 의존하지 않는다(`@monti-cms/admin` · `@monti-cms/ui` · 내부 순수 `toMdx` · `findKeptBlocks`만 사용).

---

## 2. 공개 API (`@monti-cms/mdx`)

### 2.1 `readMarkdown(source, options?)`

Markdown 또는 MDX 문자열을 `{ doc: Doc, frontmatter: Record<string, unknown>, kept: KeptBlock[] }`로 변환한다.

- **모드 (`options.mdx`, 기본 `true`)**:
  - `mdx: true`(기본): MDX JSX 요소, MDX 표현식(`{...}`), ESM `import`/`export`, `:::directive` 커스텀 블록/텍스트 지시자, GFM, 프런트매터를 함께 파싱한다.
  - `mdx: false`: 일반 Markdown(GFM + 지시자 + 프런트매터 + 원시 HTML) 모드로 파싱한다.
- **내장 블록 13종 매핑** (`@monti-cms/core` · `@monti-cms/render` · `@monti-cms/admin` 계약 준수):
  - `paragraph`, `heading`(`attrs.level`: 1~6), `quote`(`children`), `divider`
  - `bulletList`, `orderedList`(`attrs.start`), `checklist` → 자식은 `listItem`(`holds: "blocks"`, `children: Block[]`, 체크리스트 항목은 `attrs.checked: boolean`)
  - `codeBlock`(`attrs.language`, `attrs.meta`, `content`)
  - `table`(`attrs.header: true`, `attrs.rows: Inline[][][]` — 행 → 셀 → `Inline[]`)
  - `footnote`(`id`가 인라인 `footnoteRef.id`와 일치하는 블록, `content`) 및 인라인 `footnoteRef`(`id`) — `render/src/footnotes.ts` 계약대로 `footnote.attrs.id`가 아니라 `footnote` 블록 자체의 `id`로 연결한다. 다른 블록 ID와 충돌하지 않게 고유성을 보장한다.
  - `image`(`attrs.mediaId` 또는 `attrs.src`, `attrs.alt`, `attrs.caption` — `media:<uuid>` 주소는 `mediaId`로, 안전한 외부/상대 URL은 `src`로 해석)
  - `file`(`attrs.mediaId` 또는 `attrs.url`, `attrs.label` — 독립 `media:<uuid>` 링크 문단, `<File url="..." label="..." />` JSX 요소(`url` 문자열 속성이 있고 자식이 없을 때), 또는 `::file{url="..." label="..."}` 리프 지시자를 `file` 블록으로 해석. `url` 문자열 속성이 없거나 자식이 있는 `<File>`은 내장 `file`이 아니라 `KEPT`로 보존한다)
- **내장 인라인 마크 8종**: `bold`, `italic`, `underline`(`<u>`), `strike`(`~~`), `code`, `sup`(`<sup>`), `sub`(`<sub>`), `link`(`href`).
- **커스텀 블록 · 마크** (`options.blocks?: readonly BlockDefinition[]`, `options.marks?: readonly MarkDefinition[]`):
  - **읽기는 JSX와 지시자를 모두 지원**한다. 코드 펜스(```` ```mermaid ````, ```` ```ts ```` 등)는 별도 펜스 매핑 없이 항상 표준 `codeBlock`으로 읽는다.
  - **JSX (`mdx: true`)**: 등록된 `blocks`·`marks`의 `type`을 PascalCase 태그명으로 매핑해(`callout` ↔ `<Callout>`, `code-group`/`codeGroup` ↔ `<CodeGroup>`, `color` ↔ `<Color>`) 블록 JSX 요소와 인라인 JSX 요소를 해당 커스텀 블록(`holds` 준수)·마크로 변환한다. 속성은 문자열·불리언(단축 속성 포함)·숫자·`null`·배열·객체 JSON 리터럴을 그대로 복원하며, 스프레드(`{...props}`)·비정적 JS 표현식 속성(`tone={fn()}`)이 있거나 `holds: "nothing"` 블록에 자식이 있는 경우는 데이터 손실 없이 블록이면 해당 블록을, 인라인이면 해당 문단 전체를 `KEPT`로 보존한다. 등록된 `blocks` 안이나 `marks` 안에서 서로 다른 `type`이 같은 JSX 태그명으로 충돌하거나, `type !== "file"`인 커스텀 블록이 내장 `<File>` 태그명으로 충돌하면 `BAD_REQUEST`로 거절한다.
  - **지시자 (`mdx: true` · `false` 모두)**: `:::name{...}` 컨테이너/리프 지시자와 `:name[text]{...}` 텍스트 지시자가 등록된 `blocks`·`marks`의 `type`과 일치하면 해당 커스텀 블록·마크로 변환한다.
  - **허용 자식 제약(`def.children`) 보호**: `holds: "blocks"` 블록이 `children` 허용 목록을 가질 때, 변환된 자식 중 허용 목록에 없는 블록(내부의 `KEPT` `codeBlock` 포함)이 생기면 문서 유효성을 깨지 않도록 해당 상위 블록 전체 원문을 `KEPT`로 승격해 보존한다(필요 시 허용되는 조상이나 루트까지 올린다).
- **미변환 블록 보존 (`KEPT` / `KEPT_HTML`)**:
  - `KEPT = "monti-mdx-kept"`, `KEPT_HTML = "monti-html-kept"` 상수로 공개한다.
  - 보존 블록은 일반 코드 펜스(언어 이름이 우연히 `monti-mdx-kept`·`monti-html-kept`인 ```` ```monti-mdx-kept ```` 등)와 구분되도록 `codeBlock`의 `attrs`에 `{ language: KEPT, kept: true }` 또는 `{ language: KEPT_HTML, kept: true }`를 기록한다. 일반 코드 펜스는 `kept` 속성을 두지 않으므로 진단에 잡히지 않고 `toMdx`에서도 코드 펜스 그대로 왕복한다.
  - 등록되지 않은 MDX JSX 컴포넌트(대문자 시작·멤버 표현식 `<Tweet id="1" />`, `<UI.Box>...</UI.Box>`, 내장 형식에 맞지 않는 `<File id="1" />`), 동적 표현식·스프레드 속성을 가진 커스텀 블록/인라인 JSX(인라인은 포함 문단 전체), MDX 표현식(`{count + 1}`), ESM `import`/`export`, 미등록 지시자(`:::unknown`)는 `{ language: KEPT, kept: true }`로 원문을 보존한다.
  - 원시 HTML 블록(`mdx: false`의 HTML 블록 또는 `mdx: true`에서 내장 인라인 HTML 태그 `u`/`sup`/`sub` 외 소문자 HTML 요소 블록 `<div class="raw">...</div>` · HTML 주석 `<!-- ... -->`)은 `{ language: KEPT_HTML, kept: true }`로 원문을 보존한다. `toMdx`로 출력한 `KEPT_HTML` 블록(HTML 주석 포함)을 `readMarkdown(..., { mdx: true })`로 다시 읽어도 파싱 오류 없이 `KEPT_HTML`로 왕복 보존된다.
- **프런트매터**: 문서 맨 앞 `---` YAML 프런트매터를 객체로 파싱해 `frontmatter`로 반환한다(없으면 `{}`).
- **보존 범위**: 순수 Markdown/MDX 변환은 문서의 의미 구조(블록·마크·텍스트·커스텀 블록/마크·미디어 참조·미변환 원문)를 보존한다. 블록 `id`는 읽기 시 결정적·고유한 문자열로 새로 부여하며(각주 블록은 참조 연결 ID 사용), GFM 표에 없는 레이아웃 보조 속성(`header: false`, `colWidths`, 문단 `align`, 이미지 `widthPercent`)은 순수 Markdown 변환 범위에 포함하지 않는다.
- **보안 · 경계**:
  - 입력 크기 상한(`options.maxBytes`, 기본 `1_048_576` 바이트 = 1 MiB) 초과, NUL(`\0`) 문자 포함(디코딩된 YAML·JSX 리터럴 문자열·키 포함), 잘못된 YAML 프런트매터, YAML·JSX 리터럴 속성 중첩 깊이 64단계 초과, 본문 블록·컨테이너 지시자 32단계 초과 중첩, 문서 전체 표 셀(빈 셀 보완 포함) 1,000,000개 초과는 `BAD_REQUEST`(`MontiError`)로 거절한다.
  - 프런트매터·JSX 속성(블록·인라인 중첩 객체 리터럴 포함)·지시자 속성에서 `__proto__` 키는 항상 `BAD_REQUEST`로 거절한다. 일반 필드명으로 쓰일 수 있는 `constructor` · `prototype` 같은 키는 `Object.prototype`을 오염시키지 않는 안전한 객체 생성으로 보존한다.
  - 안전하지 않은 URL(`javascript:`, `data:`, `vbscript:`, `//host`, 제어 문자 포함)은 본문 문단·표 셀의 `link` 마크와 `image.attrs.src`, `file.attrs.url`(`<File>` 및 `::file` 모두) 어디에도 채택하지 않고 안전하게 제거/평문화한다.
  - 파서 실패 시 던지는 `MontiError` 메시지에는 원본 입력 내용·비밀값·임의 경로를 노출하지 않는다.

### 2.2 `toMdx(doc, options?)`

`Doc | null`을 결정적인 MDX 문자열로 직렬화한다.

- **옵션**: `frontmatter?: Record<string, unknown>`, `mediaUrl?: (id: string) => string`, `syntax?: "jsx" | "directive"` (기본 `"jsx"`, 허용되지 않는 값은 `BAD_REQUEST`).
- 내장 13종 블록과 8종 마크를 표준 Markdown/GFM/MDX로 출력하고, `listItem`의 `children`(문단 · 중첩 목록 · 인용 등)을 들여쓰기로 보존한다.
- `footnote`는 `[^<block.id>]: ...`로, `footnoteRef`는 `[^<ref.id>]`로 출력한다.
- `image`는 `mediaId`가 있으면 `mediaUrl?.(id) ?? "media:" + id`로, 없으면 `attrs.src`로 출력하며 `alt`·`caption`을 보존한다.
- `file`은 `mediaId`가 있으면 `[label](media:<uuid>)`(또는 `mediaUrl`)로 출력한다. 외부 `attrs.url`은 `syntax === "jsx"`(기본)일 때 `<File url="..." label="..." />`로, `syntax === "directive"`일 때 `::file{url="..." label="..."}`로 출력해 `readMarkdown` 시 일반 링크 문단이 아니라 `file` 블록으로 왕복 복원되게 한다.
- 커스텀 블록과 커스텀 마크는 `syntax` 설정을 따른다:
  - `syntax: "jsx"`(기본): 블록 `type`을 PascalCase 태그명(`<Callout tone="warning">...</Callout>`, 자식이 없으면 `<Embed url="..." />`)으로, 속성값은 단순 문자열은 따옴표(`key="..."`), 따옴표·줄바꿈 등 특수 문자가 든 문자열과 불리언·숫자·`null`·배열·객체는 `{JSON.stringify(...)}` 표현식으로 결정적 키 순서대로 출력해 JSON 속성 타입을 손실 없이 왕복한다. 커스텀 마크는 이름 사전순으로 `<Color tone="red">...</Color>` 인라인 JSX로 출력한다.
  - `syntax: "directive"`: 커스텀 블록은 내부 중첩 깊이보다 긴 콜론(`:::`, `::::` ...) 지시자로, 커스텀 마크는 이름 사전순으로 `:type[text]{...}` 텍스트 지시자로 출력한다. 지시자 문법 특성상 속성은 문자열로 직렬화되며 다시 읽을 때도 문자열로 복원된다(숫자·불리언·배열·객체 등 JSON 타입을 그대로 왕복해야 하는 커스텀 블록은 기본 `syntax: "jsx"`를 사용한다).
- `codeBlock`의 `attrs.kept === true`이고 `attrs.language`가 `KEPT` 또는 `KEPT_HTML`이면 원문 텍스트를 코드 펜스 없이 그대로 되돌려 왕복 손실을 막는다. `attrs.kept !== true`인 일반 `codeBlock`은 언어 이름이 `monti-mdx-kept`·`monti-html-kept`여도 코드 펜스로 감싸 출력한다.
- `frontmatter`가 비어 있지 않으면 문서 맨 앞에 YAML 프런트매터로 출력한다(문자열·숫자·불리언·`null`·배열·중첩 객체의 JSON 타입을 손실 없이 보존).
- **쓰기 경계**: 다시 읽을 수 없는 입력 — `doc`·`frontmatter` 어디든 NUL(`\0`) 문자, 자체 `__proto__` 키, `frontmatter`·`attrs`의 64단계 초과 중첩, 또는 32단계 초과 블록 중첩 — 은 `BAD_REQUEST`(`MontiError`)로 거절한다.

### 2.3 `findKeptBlocks(doc)`

문서 트리 전체(중첩 `children` 포함, 깊이 32단계 방어)를 순회해 `codeBlock` 중 `attrs.kept === true && (attrs.language === KEPT || attrs.language === KEPT_HTML)`인 블록을 `{ blockId: string; kind: "mdx" | "html"; name: string | null; raw: string }[]`로 반환한다. `name`은 `<Component ...>` 또는 `:::directive`에서 추출한 식별자이며 없으면 `null`이다.

### 2.4 `mdxFormat(options?)` (`TransferFormat`)

`@monti-cms/transfer`의 `exportTo` / `importFrom`에 전달하는 `TransferFormat`(`name: "mdx"`)을 반환한다.

- **옵션**: `maxBytes?: number` (메타데이터 JSON 및 `.mdx` 파일 1건 읽기 크기 상한, 기본 메타데이터 `50 * 1024 * 1024` / `.mdx` `1_048_576`, `1..2_147_483_647` 정수 외 `BAD_REQUEST`), `syntax?: "jsx" | "directive"` (쓰기 시 커스텀 블록·마크·외부 `file` 출력 문법, 기본 `"jsx"`, 그 외 값은 `BAD_REQUEST`; 읽기는 JSX와 지시자를 모두 자동 인식한다. `syntax: "directive"`는 지시자 특성상 커스텀 블록·마크 속성이 문자열로 왕복하므로 비문자열 커스텀 속성 타입 보존이 필요한 번들은 기본 `"jsx"`를 사용한다).
- **파일 배치 (대소문자 무관 파일시스템·특수 문자·언어 이름 충돌 차단)**:
  - `manifest.json`: `{ version: 1, format: "mdx", exportedAt?, site?, schema?, entryFiles: Array<{ collection, entryId, locale, state: "draft" | "published", file }> }`.
  - `folders.json`, `media.json`, `templates.json`: `jsonFormat`과 동일한 JSON 배열.
  - 글 파일 경로: `entries/<encodedCollection>/<entryId>/<state>/<encodedLocale>.mdx` (`state`는 `"draft"` 또는 `"published"`). `<encodedCollection>`과 `<encodedLocale>` 모두 `/^(?!__)[a-z0-9_-]+$/`만 그대로 쓰고 대문자·마침표(`.`)·특수 문자·`__` 접두사는 `__<sha256-32>`로 인코딩해 `Posts`/`posts`와 `ko.published`/`ko` 발행본 간 충돌을 원천 차단한다.
- **`.mdx` 파일 구조와 보존 규칙**:
  - YAML 프런트매터에 `{ entryId, collection, locale, state, sourceLocale, folderId, slug, publishedAt?, hasBody, fields }`를 기록한다. `hasBody: false`이면 `body: undefined`, `hasBody: true`이고 본문이 비어 있으면 `body: { blocks: [] }`로 정확히 구분한다.
  - `published`가 작업본과 동일하면 `draft` 파일의 `publishedAt`만 기록하고 `published` 파일은 만들지 않는다. `published.copy`가 작업본과 다르면 `published` 상태 파일을 별도로 기록한다.
  - `write` 시 `folders`·`media`·`templates`와 작업본·발행본(`published.copy`) 각각의 메타데이터(`folder_id`·`source_locale`·`slug`·`published_at`)·`fields` 타입(`"001"` vs `1` vs `null` 등)은 원래 값 그대로 보존하고, `draft.body`와 `published.copy.body`는 `toMdx(..., { syntax })`/`readMarkdown(..., { mdx: true, blocks: ctx.docOptions.blocks, marks: ctx.docOptions.marks })`를 거쳐 의미 구조(블록·마크·커스텀 블록/마크·`mediaId`·미변환 원문·`undefined` vs `{ blocks: [] }`)를 왕복 보존한다(블록 ID는 읽기 시 새로 부여되며 GFM 표에 없는 `colWidths` 등 레이아웃 보조 속성은 순수 Markdown 변환 범위에 포함하지 않는다).
- **중단·일관성·경계 규칙**:
  - `write`는 같은 형식으로 다시 읽을 수 없는 번들(NUL 문자, 자체 `__proto__` 키, 메타데이터·`fields`·`attrs` 64단계 초과 깊이, 본문 32단계 초과 블록 중첩)을 쓰기 전에 `BAD_REQUEST`로 거절한다.
  - 단일 쓰기가 중간에 실패한 **이후에 시작한 읽기**가 불완전한 번들을 읽지 못하도록 `manifest.json`에 `{ version: 1, format: "mdx", incomplete: true }`를 먼저 기록하고, 모든 파일 쓰기가 끝난 뒤 최종 `manifest.json`을 기록한다(동일 대상 디렉터리에 대한 동시 겹침 쓰기, 덮어쓰기와 겹쳐 이미 시작된 읽기, 그리고 `exportTo`의 사전 미디어 쓰기 격리는 `jsonFormat`과 마찬가지로 호출자의 책임이다).
  - `read` 시 모든 메타데이터 JSON과 `.mdx` 파일에 `maxBytes` 상한, 경로 정규화(`entries/.../*.mdx` 5단계 형식, 경로 탈출·중복 차단), JSON/YAML/JSX 깊이·NUL·`__proto__` 검사, 매니페스트↔프런트매터(`entryId`, `collection`, `locale`, `state`) 일치 검사, `source_locale` 존재 및 `published.copy.body`↔`draft.body` 일관성 검사를 수행하며 위반 시 `BAD_REQUEST`를 던진다. 오류 메시지에는 파일 본문이나 비밀값을 노출하지 않는다.

---

## 3. 관리자 화면 플러그인 (`@monti-cms/mdx/admin`)

`withMonti` 자동 연결을 위해 기본 내보내기(`export default createMdxAdminPlugin()`)와 팩토리(`createMdxAdminPlugin(options?)`, `options`: `{ syntax?: "jsx" | "directive" }`), 스타일시트(`./admin.css`)를 함께 제공한다.

- **플러그인 이름**: `"mdx"`.
- **편집기 전체 화면 보기 (`editorViews`)**:
  - `id: "source"`, 아이콘 `FileCode2`, `placement: "topbar"`, 라벨 `"MDX"`, 메뉴·툴팁 라벨 `"MDX로 보기"`(호스트 `EditorViewSpec.menuLabel` 계약이 정적 문자열이므로 한국어 기본값 사용; `MdxView` 내부 복사·닫기·안내 문구는 `api.language` `"ko"` | `"en"`에 따라 전환한다). 하단 상태 줄이나 발행 메뉴가 아니라 초안 편집기 우상단 막대(`미리보기` · `글 설정` 옆)에서 원클릭으로 연다.
  - 표시 조건(`when`): `context.screen === "editor" && context.collectionSchema?.body === true`.
  - 화면 구성: `@monti-cms/ui`의 `EditorShell` + `EditorTopbar`(닫기 단추 → `onClose`, `복사` 단추 → 클립보드 복사 및 상태 피드백) + `DocumentCanvas`(`meta`에 조용한 `"MDX"` 표시, `title`에 실제 글 제목(`representativeTextFieldKey` 기준 초안 제목, 비어 있으면 `"제목 없음"`/`"Untitled"`), 본문 영역에 별도 테두리 박스 없이 `toMdx`로 직렬화한 **본문(`context.draft.body`) MDX 원문만** 표시 — 프런트매터는 편집기 필드에서 관리하므로 본문 보기에 포함하지 않는다). 원문은 Bear·Obsidian처럼 산세리프 본문 위에 마크다운/MDX 기호(`#`, `**`, `*`, `>`, `[](url)`, ```` ``` ````, `<Tag>`, `|`, `[^id]`)를 흐리게 표시하고 제목 크기·굵기·기울임·링크 강조·코드 모노스페이스 등 시각 위계를 입히되 DOM 텍스트는 `toMdx` 원문 그대로 유지해 드래그 복사와 복사 단추가 동일하게 동작한다. 본문이 비어 있거나 직렬화에 실패한 안내는 제목 구분선 아래 남은 판의 세로·가로 가운데에 놓는다. 복사 실패 토스트는 하단 상태 줄과 겹치지 않게 표시한다.
- **글쓰기 진단 (`diagnoseEntry`)**:
  - `context.body`에 `findKeptBlocks`를 실행해 미변환 블록마다 고유 ID(`kept:<blockId>`)·라벨·비차단 경고(`tone: "warning"`)·대상(`target: { kind: "block", id: blockId }`)을 반환한다(호스트가 같은 진단 ID를 합치지 않도록 블록별 고유 ID 보장).
  - `body`가 없거나 비정상 구조·32단계 초과 중첩이어도 예외 없이 빈 배열(또는 깊이 내 진단)을 반환한다.
