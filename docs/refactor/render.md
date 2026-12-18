# `@monti-cms/render` 개발 기준

이 문서는 `@monti-cms/render`(`packages/render`)를 개발할 때 따르는 기준이다. 본문 JSON 타입(`Doc`, `Block`, `BlockDefinition`, `MarkDefinition`)과 내장 블록·마크 목록·중첩 깊이 상한(`32`)·링크 허용 스킴은 [core.md](core.md)와 `packages/core/src/rich-text/`를 따른다. 내장 블록 속성 이름(`level`, `language`, `start`, `checked`, `rows`, `header`, `alt`, `caption`, `src`, `label`, `url`)의 기준 규약은 이 문서에서 정하며, 앞으로 `admin` 에디터 등도 같은 속성 이름을 따른다.

## 1. 경계와 원칙

판단 기준은 하나다. **"Monti `Doc` JSON을 안전하고 의미론적인 React 요소로 렌더링하고, 목차(TOC)와 커스텀 컴포넌트를 연결하는 데 필요한가?"**

**`render`가 하는 일**
- **`<MontiDoc />`**: `Doc` JSON을 스타일 없는 순수 시맨틱 HTML 기반 React 요소로 렌더링한다.
- **내장 블록 13종 기본 렌더링**: `core`의 내장 블록(`paragraph`, `heading`, `codeBlock`, `footnote`, `bulletList`, `orderedList`, `checklist`, `listItem`, `quote`, `divider`, `image`, `file`, `table`)을 기본 HTML 태그로 그린다.
- **내장 인라인 3종·마크 8종 기본 렌더링**: `text`(마크 `bold`, `italic`, `underline`, `strike`, `code`, `sup`, `sub`, `link` 중첩), `hardBreak`, `footnoteRef`(문서 하단 각주와 번호·앵커 연결)를 그린다.
- **통합 커스텀 컴포넌트 (`components`)**: MDX처럼 블록과 마크(인라인 서식)를 구분하지 않고 `components` 맵 하나로 내장 요소를 덮어쓰거나 사용자 정의 블록·마크 컴포넌트를 연결한다. `RenderComponentsFor` 타입 유틸로 `monti.config.ts`의 `blocks`·`marks` 정의에서 키와 `attrs` 타입을 추론한다.
- **목차 추출 (`tocOf`)**: 문서의 `heading` 블록에서 `{ id, level, text }` 목록을 추출하며, `<MontiDoc />`가 제목 요소에 부여하는 `id`와 동일한 규칙을 사용한다.
- **미디어 연결 (`media`)**: `attrs.mediaId`와 `attrs.mediaIds`를 호출자가 넘긴 미디어 목록·맵에서 찾아 안전 URL을 통과한 항목을 연결한다(`image`·`file`은 매칭 미디어가 없으면 직접 적힌 `attrs.src`·`attrs.url`을 사용하고, 주소가 없어도 빈 이미지·자리표시 링크로 그대로 그린다).
- **안전 방어 (`isSafeUrl` 등)**: 링크·이미지·파일 URL의 허용 스킴 검증, 같은 마크 중복 중첩 방지, 블록 중첩 32단계 상한 차단, 프로토타입 키 오참조 차단, 표 셀 비정상 인라인 방어를 수행한다.

**`render`가 하지 않는 일**
- CSS 스타일시트, 테마, 디자인 토큰, 꾸며진 UI 컴포넌트 제공(사이트·블로그의 책임).
- Shiki 문법 색칠, 코드 복사 버튼, 줄 강조·접기·코드 링크 등 코드 블록 전용 기능(사이트가 `components={{ codeBlock }}`으로 연결).
- DB 조회, `core` Operation 호출, 저장소 조회, 발행본·작업본 판정.
- 프레임워크 무관 `createElement` 추상화나 비-React 지원.
- Markdown·MDX 변환(`@monti-cms/mdx`), 확장 블록 정의·컴포넌트(`@monti-cms/blocks`).

## 2. 공개 API

```ts
import type { Block, BlockDefinition, Doc, MarkDefinition } from "@monti-cms/core";
import type { ComponentType, ReactNode } from "react";

/** `@monti-cms/core`의 `Block["content"]`에서 도출한 인라인·마크 타입. */
export type Inline = NonNullable<Block["content"]>[number];
export type Mark = NonNullable<Extract<Inline, { type: "text" }>["marks"]>[number];

/** `image`·`file`·다중 미디어 블록이 참조하는 미디어 항목. `core`의 `MediaItem`과 그대로 호환된다. */
export interface RenderMedia {
	id: string;
	url: string;
	filename?: string;
	width?: number | null;
	height?: number | null;
}

/** 목차 항목 하나. */
export interface TocItem {
	id: string;
	level: number;
	text: string;
}

export interface TocOptions {
	/** 한 페이지에 문서를 여러 개 띄울 때 DOM ID 충돌을 피하기 위한 접두어. */
	idPrefix?: string;
}

/** 블록 컴포넌트가 받는 props. */
export interface BlockRenderProps<TAttrs = Record<string, unknown>, TChildren = ReactNode> {
	kind: "block";
	type: string;
	attrs: TAttrs;
	children: TChildren;
	block: Block;
	/** `block.attrs?.mediaId`에 대응하고 안전 URL 검사를 통과한 미디어 항목. */
	media?: RenderMedia;
	/** `block.attrs?.mediaIds`에 대응하고 안전 URL 검사를 통과한 미디어 목록(`mediaIds`가 없으면 `undefined`). */
	mediaList?: RenderMedia[];
	/** `heading` 블록에 할당된 결정적 `id`. */
	headingId?: string;
}

/** 마크 컴포넌트가 받는 props. */
export interface MarkRenderProps<TAttrs = Record<string, unknown>> {
	kind: "mark";
	type: string;
	attrs: TAttrs;
	children: ReactNode;
	mark: Mark;
}

/** 블록과 마크 컴포넌트가 공통으로 받는 판별 유니온 props. */
export type RenderComponentProps<TAttrs = Record<string, unknown>> =
	| BlockRenderProps<TAttrs>
	| MarkRenderProps<TAttrs>;

export type RenderComponents = Readonly<Record<string, ComponentType<RenderComponentProps>>>;

/** `monti.config.ts`의 `blocks`·`marks` 정의(Zod `attrs` 스키마 포함)에서 커스텀 컴포넌트 키와 `attrs` 타입을 추론한다. */
export type RenderComponentsFor<
	TBlocks extends readonly BlockDefinition[] = readonly [],
	TMarks extends readonly MarkDefinition[] = readonly [],
> = ...;

export interface MontiDocProps {
	doc: Doc;
	/** `MediaItem[]` 배열, `Map<string, RenderMedia>`, 또는 `{ [id]: RenderMedia }` 객체. */
	media?: readonly RenderMedia[] | ReadonlyMap<string, RenderMedia> | Readonly<Record<string, RenderMedia>>;
	/** 내장 블록·마크를 덮어쓰거나 사용자 정의 블록·마크를 그릴 통합 React 컴포넌트 맵. */
	components?: RenderComponents;
	/** 한 페이지에 `<MontiDoc />`를 여러 개 띄울 때 제목·각주 ID 앞에 붙일 접두어. */
	idPrefix?: string;
	/** 각주 돌아가기 링크의 `aria-label` 문구(기본 `"본문으로 돌아가기"`). */
	footnoteBackLabel?: string;
}

export function MontiDoc(props: MontiDocProps): ReactNode;
export function tocOf(doc: Doc, options?: TocOptions): TocItem[];
export function isSafeUrl(value: unknown): value is string;
```

- **런타임 의존성 없음**: `react`는 `peerDependencies`, `@monti-cms/core`는 타입 전용 `peerDependencies`이며 `zod` 의존성도 두지 않는다(`RenderComponentsFor`는 `{ parse(data: unknown): infer O }` 구조적 추론 사용).
- **RSC(React Server Components) 호환**: React 훅(`useContext`, `useState` 등)과 `createContext`를 쓰지 않는 순수 함수·컴포넌트로 구현해 Next.js 서버 컴포넌트에서 바로 사용할 수 있다. 부모 상태(`checklist` 여부 등)는 함수 인자로 전달한다.
- **호출 독립성**: `tocOf`와 `<MontiDoc />`는 호출마다 독립된 상태를 사용하며 모듈 전역 가변 상태를 두지 않는다.

## 3. 내장 블록 · 인라인 · 마크 규칙

### 3.1 내장 블록 13종

| 블록 `type` | 기본 HTML 출력 | 주요 속성·세부 규칙 |
|---|---|---|
| `paragraph` | `<p>{inlines}</p>` | `content` 인라인 렌더링. `attrs.align`이 `"left" \| "center" \| "right"`이면 `data-align={align}` 부여 |
| `heading` | `<h1>`~`<h6>` (`id` 포함) | `attrs.level`이 정수 `1`~`6`이면 해당 태그, 그 외는 `<h2>`. `id`는 `tocOf(doc, { idPrefix })`와 동일. `attrs.align`이 `"left" \| "center" \| "right"`이면 `data-align={align}` 부여 |
| `codeBlock` | `<pre><code>{text}</code></pre>` | `content`의 `text`와 `hardBreak`(`"\n"`)를 평문으로 합침(마크·`footnoteRef` 무시). `attrs.language`가 앞뒤 공백 제거 후 `/^[a-zA-Z0-9_+#.-]+$/`이면 `code`에 `className="language-<lang>"` 부여 |
| `bulletList` | `<ul>{children}</ul>` | 자식 블록 렌더링 |
| `orderedList` | `<ol>{children}</ol>` | `attrs.start`가 `2` 이상의 정수이면 `start` 속성 부여(`1`이거나 유효하지 않으면 생략) |
| `checklist` | `<ul data-monti-checklist="">{children}</ul>` | 직계 `listItem` 자식에 체크박스 렌더링 컨텍스트를 인자로 전달 |
| `listItem` | `<li>{children}</li>` | 부모가 `checklist`이면 `<li data-checked="true\|false"><input type="checkbox" checked={...} disabled readOnly />{children}</li>` (`attrs.checked === true`일 때 체크) |
| `quote` | `<blockquote>{children}</blockquote>` | 자식 블록 렌더링. `attrs.align`이 `"left" \| "center" \| "right"`이면 `data-align={align}` 부여 |
| `divider` | `<hr />` | 내용 없음 |
| `image` | `<figure><img ... />{caption}</figure>` | `attrs.mediaId`(소문자 정규화)로 `media` 조회, 없으면 직접 적힌 `attrs.src` 확인. 안전 URL을 통과한 주소가 있으면 `src`·`width`·`height`(양의 정수) 전달, 없거나 위험 URL이면 `src` 속성을 생략한 `<img alt={alt} />`로 그대로 그림(`src=""` 금지). `attrs.decorative === true`이면 `alt=""`, 그 외 `alt`는 문자열일 때만 사용(기본 `""`). `attrs.align`이 `"left" \| "center" \| "right"`이면 `<figure data-align={align}>`, `attrs.widthPercent`가 `1`~`100` 유한 숫자이면 `<figure style={{ width: "${widthPercent}%" }}>` 부여. 비어 있지 않은 문자열 `attrs.caption`이 있으면 `<figcaption>` 포함 |
| `file` | `<div data-monti-file=""><a ...>{label}</a></div>` | `attrs.mediaId`로 `media` 조회, 없으면 직접 적힌 `attrs.url` 확인. 안전 URL을 통과한 주소가 있으면 `href`와 `download`(비어 있지 않은 `media.filename` 또는 `true`) 부여, 없거나 위험 URL이면 `href`·`download` 없이 자리표시 `<a>{label}</a>`로 그림. 문구는 비어 있지 않은 문자열 `attrs.label` → `media.filename` → 안전 주소 → `""` 순 |
| `table` | `<table>...</table>` | `attrs.rows`는 `Inline[][][]`(행 → 셀 → 인라인 배열). 배열이 아닌 행은 건너뛰고, 행 안의 비배열 셀은 빈 칸으로 그린다. 유효한 행이 없으면 `null`. `attrs.colWidths`가 첫 유효 행의 열 개수와 길이가 같은 유한 양수 배열이면 `<thead>`/`<tbody>` 앞에 `<colgroup><col style={{ width: "${w}%" }} />...</colgroup>`을 렌더링한다(비정상 값은 생략). `attrs.header === true`이면 첫 유효 행을 `<thead>`의 `<th>`로, 나머지 유효 행(있을 때만)을 `<tbody>`의 `<td>`로 렌더링. `header`가 `true`가 아니면 모든 유효 행을 `<tbody>`의 `<td>`로 렌더링. 각 셀의 인라인은 일반 인라인·마크·URL 방어·각주 규칙을 동일하게 따른다 |
| `footnote` | 문서 하단 `<section data-monti-footnotes=""><ol>...</ol></section>` | 본문 원래 위치에는 그리지 않는다. 본문(내장 블록 및 `components`에 등록된 블록만 순회하며 `codeBlock`·`footnote` 본문·미등록 블록 제외, `MAX_DEPTH` 내의 중첩 블록·표 셀 포함)의 `footnoteRef`와 `block.id`로 매칭된 각주만 첫 참조 순서대로 `1`부터 번호를 매겨 하단 목록에 그린다. 각 항목은 `<li id={fnId}>{내용}<a href="#{firstRefId}" aria-label={backLabel}>↩</a></li>`로 감싸며, 각주 본문 안의 `footnoteRef`는 수집·출력하지 않는다 |

### 3.2 내장 인라인 3종과 마크 8종

- **인라인**:
  - `text`: `text`가 문자열일 때만 렌더링하며, `marks` 배열의 첫 번째 항목이 가장 바깥쪽, 마지막 항목이 가장 안쪽이 되도록 순서대로 감싼다.
  - `hardBreak`: `<br />`.
  - `footnoteRef`: 본문 흐름(내장·등록 블록·표 셀 포함, `codeBlock`·`footnote` 본문·미등록 블록 제외) 안에서 문서 내 `footnote` 블록(`MAX_DEPTH` 내)의 `id`와 일치할 때만 `<sup><a id={refId} href="#{fnId}">{n}</a></sup>`로 렌더링한다. 같은 각주를 여러 번 참조하면 첫 번째는 기본 참조 ID, 이후는 `-2`, `-3`, ... 을 붙여 고유 ID를 보장한다. 대응하는 `footnote` 블록이 없으면 `null`을 반환한다. 반복 인라인의 React `key`는 배열 인덱스를 포함해 중복을 피한다.
- **내장 마크**:
  - `bold` → `<strong>`, `italic` → `<em>`, `underline` → `<u>`, `strike` → `<s>`, `code` → `<code>`, `sup` → `<sup>`, `sub` → `<sub>`.
  - `link`: 유효한 `link` 마크는 `mark.href`가 `isSafeUrl`을 통과하는 문자열인 경우뿐이다. `href`가 없거나 빈 문자열이거나 위험한 URL이면 기본 `<a>`도 만들지 않고 커스텀 `components.link`도 호출하지 않으며 `{children}`만 그대로 반환한다.
  - **같은 마크 중복 중첩 방지**: 한 `text` 노드의 `marks`에 같은 `type`의 유효한 마크가 둘 이상 들어 있으면(`bold` 중복, `link` 중복 등) 첫 번째(가장 바깥쪽) 유효한 마크 하나만 적용하고 뒤따르는 같은 `type` 마크는 무시한다.

### 3.3 통합 커스텀 컴포넌트 (`components`)와 미등록 항목

- `components` 조회와 내장 블록·마크 렌더러 표 조회는 모두 `Object.hasOwn` 또는 `Map`을 사용해 `toString`, `constructor`, `__proto__` 등 프로토타입 체인 속성이 오인되지 않게 한다.
- `core`는 블록 정의와 마크 정의를 따로 등록한다. 내장 블록 13종 이름은 항상 블록으로, 내장 마크 8종 이름은 항상 마크로만 렌더링해 내장 이름의 교차 충돌을 막는다. 사용자 정의 블록과 사용자 정의 마크가 같은 이름(예: `highlight`)을 공유하면 `components` 맵의 같은 컴포넌트가 블록(`kind: "block"`)과 마크(`kind: "mark"`) 양쪽에서 호출되며, `RenderComponentsFor`가 해당 키를 자동으로 판별 유니온으로 추론한다.
- `components`에 내장 블록·마크와 같은 키(`codeBlock`, `image`, `heading`, `table`, `link`, `code` 등)를 넘기면 내장 렌더러를 대신한다.
  - 블록 컴포넌트에는 `{ kind: "block", type: block.type, attrs: block.attrs ?? {}, children, block, media, mediaList, headingId }`를 넘긴다.
    - `codeBlock`의 `children`은 평문 문자열이다.
    - `table`의 `children`은 안전하게 렌더링된 `<thead>`·`<tbody>` 요소(표의 유효 행이 없으면 `null`)이므로, 커스텀 `components.table`이 `<table className="...">{children}</table>`로 감싸더라도 셀 URL 방어와 각주 연결이 그대로 유지된다.
    - `components.footnote`가 주어지면 `<section data-monti-footnotes=""><ol>`의 각 `<li id={fnId}>` 안에서 인라인 대신 해당 컴포넌트를 렌더링하고, `<li id={fnId}>`와 돌아가기 링크(`<a href="#{firstRefId}" aria-label={backLabel}>↩</a>`)는 렌더러가 유지해 양방향 앵커 계약이 깨지지 않게 한다.
  - 마크 컴포넌트에는 `{ kind: "mark", type: mark.type, attrs, children, mark }`를 넘긴다(`attrs`는 `mark`에서 `type`을 뺀 객체).
  - 단, `mark.type === "link"`이고 `mark.href`가 `isSafeUrl`을 통과하지 못하면 `components.link`도 호출하지 않고 `{children}`만 반환한다.
- 등록되지 않은 블록 `type`은 예외를 던지지 않고 `null`을 반환하며, 그 자식 안의 `footnoteRef`도 수집하지 않는다.
- 등록되지 않은 마크 `type`은 예외를 던지지 않고 `{children}`을 그대로 통과시킨다.

### 3.4 제목 ID · 각주 ID 충돌 방지 · `tocOf(doc, options?)`

- 평문 추출: `heading.content`에서 문자열 `text` 노드의 `text`를 이어 붙이고 `hardBreak`는 공백 `" "`으로 치환한 뒤 앞뒤 공백을 제거한다.
- 슬러그 생성:
  1. 소문자화(`toLowerCase()`).
  2. 공백 문자열을 `"-"`로 치환.
  3. 유니코드 문자(`\p{L}`), 결합 문자(`\p{M}`), 숫자(`\p{N}`), `"-"`, `"_"` 이외의 문자 제거.
  4. 연속된 `"-"`를 하나로 줄이고 앞뒤 `"-"` 제거.
  5. 결과가 빈 문자열이면 `"section"`을 사용.
- 중복 해제(`uniqueId`): `idPrefix`가 주어지면 슬러그 앞에 붙이고(`prefix + slug`), 문서 안에서 이미 사용한 `id` 집합에 있으면 `-2`, `-3`, ... 을 붙여 아직 쓰이지 않은 첫 `id`를 할당한다.
- `tocOf(doc, options?)`는 문서의 모든 `heading` 블록(중첩 블록 포함, `MAX_DEPTH = 32` 이내)을 읽기 순서대로 순회해 `{ id, level, text }[]`를 반환하며, `<MontiDoc doc={doc} idPrefix={options?.idPrefix} />`가 각 `heading`에 붙이는 `id`와 완전히 일치한다. (참고: `tocOf`는 `components`를 받지 않고 전체 트리를 순회하므로, 렌더링되지 않는 미등록 커스텀 블록 안에 중첩된 제목은 목차에 포함될 수 있다.)
- **각주 ID 충돌 방지**: `<MontiDoc />`는 제목에 배정된 `id` 집합을 먼저 채운 뒤, 각주 항목(`${prefix}fn-${n}`)과 각주 참조(`${prefix}fnref-${n}`, 반복 시 `${prefix}fnref-${n}-${k}`)도 같은 `uniqueId` 규칙으로 배정한다.

## 4. 보안 · 경계 방어

1. **안전 URL 검증 (`isSafeUrl`)**: `core`의 `validate-doc.ts`와 동일한 기준을 적용한다.
   - 허용: `http:`, `https:`, `mailto:` 스킴(대소문자 무관), `/` 하나로 시작하는 상대 경로(`//`·`/\` 금지), `#` 조각.
   - 차단: 비문자열, 빈 문자열, 제어 문자(`U+0000`~`U+001F`, `U+007F`) 포함, `javascript:`, `data:`, `vbscript:` 등 그 외 스킴, 스킴 없는 네트워크 경로(`//host`).
   - 적용 대상과 범위:
     - `link` 마크의 `href`(일반 문단·제목·인용·표 셀 포함, 내장·커스텀 `components.link` 모두).
     - `media`·`mediaList` 조회 결과의 `media.url` 및 `image` `attrs.src`·`file` `attrs.url`(안전 URL을 통과하지 못한 미디어는 조회 단계에서 걸러 내장 블록에서 `src`·`href`를 생략하고, 커스텀 컴포넌트의 `props.media`·`props.mediaList`에도 위험 URL을 넘기지 않는다).
     - 커스텀 컴포넌트가 `props.block`·`props.attrs`의 임의 필드를 직접 읽는 경우 공개 `isSafeUrl`을 사용해 동일 기준으로 검증할 수 있다.
2. **중첩 깊이 상한 (`MAX_DEPTH = 32`)**: 최상위 블록을 1단계로 세어 `32`단계까지는 렌더링하고, `33`단계 이상은 스택 오버플로를 막기 위해 렌더링하지 않고 `null`을 반환한다(`tocOf`와 각주 정의·참조 수집에도 동일 적용).
3. **프로토타입 키 격리**: `components`, 내장 렌더러 표, `Record` 형태 `media` 조회는 모두 `Object.hasOwn` 또는 `Map`으로만 접근한다. `media`는 내부에서 소문자 키 `Map<string, RenderMedia>`로 정규화해 조회하며, 프로토타입 체인에서 상속된 속성은 무시한다.
4. **방어적 데이터 해석**: `table.attrs.rows`처럼 `core`가 내부 구조를 검사하지 않는 영역에 비배열 행·비배열 셀·객체가 아닌 인라인·문자열이 아닌 `text`가 섞여 들어와도 예외를 던지지 않고 안전하게 건너뛴다.

## 5. 폴더 구조와 코드 규칙

`core`, `cli`, `http`, `storage-s3`, `ai`와 동일하게 단방향 층 구조, 함수 본문 30줄 제한, `types.ts` 타입 전용 규칙, `agent-guard` 펜스를 적용한다.

```text
packages/render/src/
├── types.ts              [타입] Inline, Mark, RenderMedia, TocItem, TocOptions, BlockRenderProps, MarkRenderProps, RenderComponentProps, RenderComponents, RenderComponentsFor, MontiDocProps
├── safe-url.ts           [함수] 층 0: isSafeUrl, 코드 언어 식별자 검증, Object.hasOwn 조회 도우미, uniqueId
├── heading.ts            [함수] 층 0: 인라인 평문 추출, 제목 레벨 정규화, 슬러그·중복 해제 ID 생성, tocOf
├── footnotes.ts          [함수] 층 0: 문서 내 footnote 정의·footnoteRef 순회(내장·등록 블록만, codeBlock·footnote 본문 제외, 깊이 32 상한), 매칭, 고유 ID 할당
├── inlines.tsx           [함수] 층 1: 인라인 3종·마크 8종·중복 마크 방지·비정상 인라인 방어·커스텀 마크 렌더링
├── blocks.tsx            [함수] 층 2: 내장 블록 13종·다중/단일 미디어 해석·커스텀 블록·깊이 상한 렌더링
├── monti-doc.tsx         [함수] 층 3: <MontiDoc /> 컴포넌트, media 정규화·URL 필터, 본문·각주 조합
└── index.ts              [공개 API] MontiDoc, tocOf, isSafeUrl, 공개 타입 export
```

- **단방향 의존**: `types.ts` ← `safe-url.ts` ← (`heading.ts`, `footnotes.ts`) ← `inlines.tsx` ← `blocks.tsx` ← `monti-doc.tsx` ← `index.ts`. 순환 참조 금지.
- **테스트 방식**: `react-dom/server`의 `renderToStaticMarkup`으로 실제 React 렌더링 출력을 검증한다(React 19는 `<img src>` 앞에 `<link rel="preload" as="image" .../>`를 붙이므로 HTML 요소·속성 단위로 검증).

## 6. 작업 단계

1. **설계·AC 승인**: `docs/refactor/render.md`와 `docs/acceptance/render/`(`blocks.md`, `inlines.md`) 1차·Opus 리뷰 반영 및 소유자 승인 완료.
2. **기반 세팅·구현·테스트**: `packages/render` 패키지 설정(`package.json`, `tsconfig.json`, `biome.json`, `.dependency-cruiser.cjs`, `.jscpd.json`, `knip.jsonc`, `vitest.config.ts`, `stryker.config.mjs`), `commitlint.config.mjs` 스코프(`render`) 추가, 루트 `package.json`·`.github/workflows/ci.yml` 연결, AC 테스트 선작성 → 구현 → `README.md`·`README.ko.md` 작성. (`agent-guard` fence가 디스크의 `docs/acceptance/render/`에 대응 테스트가 있는지 검사하므로 AC 문서와 구현·테스트는 함께 검증·커밋한다.)
3. **검증 마무리**: `agent-guard`·린트·타입체크·테스트·Stryker 4분류 정리 및 최종 리뷰.
