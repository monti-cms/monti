# `@monti-cms/render`

Monti 리치 텍스트 `Doc` JSON을 위한 React 렌더러와 목차(TOC) 추출기입니다.

내장 블록과 마크를 스타일 없는 순수 시맨틱 HTML로 렌더링하며, MDX처럼 통합 `components` 맵 하나로 내장·사용자 정의 블록과 마크를 교체·확장할 수 있습니다. React 훅이나 `createContext`를 쓰지 않는 순수 컴포넌트로, React Server Components(RSC)에서 바로 사용할 수 있습니다.

## 사용법

```tsx
import { MontiDoc, tocOf } from "@monti-cms/render";

const toc = tocOf(post.body); // [{ id, level, text }, ...]

<MontiDoc
	doc={post.body}
	media={mediaList}
	components={{
		codeBlock: ({ attrs, children }) => <MyCodeBlock lang={attrs.language}>{children}</MyCodeBlock>,
		callout: ({ attrs, children }) => <aside data-tone={String(attrs.tone ?? "info")}>{children}</aside>,
		link: ({ attrs, children }) => <NextLink href={attrs.href}>{children}</NextLink>,
	}}
/>;
```

## `monti.config.ts` 기반 타입 추론

`RenderComponentsFor` 타입 유틸을 사용하면 `monti.config.ts`에 등록한 `BlockDefinition`·`MarkDefinition` 정의에서 컴포넌트 키와 저장 JSON 기준 `attrs` 입력 타입을 자동으로 추론합니다(`as const satisfies readonly BlockDefinition[]`로 `type` 리터럴을 유지하세요; 런타임 코드 없음, `zod` 의존성 없음):

```tsx
// monti.config.ts
export const customBlocks = [
	{ type: "callout", holds: "blocks", attrs: z.object({ tone: z.enum(["info", "warn"]) }) },
] as const satisfies readonly BlockDefinition[];

export const customMarks = [
	{ type: "tooltip", attrs: z.object({ note: z.string() }) },
] as const satisfies readonly MarkDefinition[];

// monti.components.tsx
import type { RenderComponentsFor } from "@monti-cms/render";
import type { customBlocks, customMarks } from "./monti.config";

export const components = {
	callout: ({ attrs, children }) => <aside data-tone={attrs.tone}>{children}</aside>,
	tooltip: ({ attrs, children }) => <span title={attrs.note}>{children}</span>,
} satisfies RenderComponentsFor<typeof customBlocks, typeof customMarks>;
```

## 공개 API

- `<MontiDoc doc media? components? idPrefix? footnoteBackLabel? />`: `Doc`을 시맨틱 HTML 기반 React 요소로 렌더링합니다.
  - `media`: `RenderMedia[]`(`core`의 `MediaItem[]`과 호환), `ReadonlyMap<string, RenderMedia>`, 또는 `Readonly<Record<string, RenderMedia>>`.
  - `components`: 내장 블록·마크 덮어쓰기와 사용자 정의 블록·마크를 함께 넘기는 통합 컴포넌트 맵(`kind: "block" | "mark"`).
  - `idPrefix`: 한 페이지에 문서를 여러 개 렌더링할 때 제목·각주 ID 충돌을 피하기 위한 선택 접두어.
  - `footnoteBackLabel`: 각주 돌아가기 링크의 `aria-label` 문구(기본 `"본문으로 돌아가기"`).
- `tocOf(doc, { idPrefix? }?)`: `<MontiDoc />`가 붙이는 제목 ID와 동일한 규칙으로 `{ id, level, text }[]` 목차를 추출합니다.
- `isSafeUrl(value)`: 제어 문자가 없는 `http:`, `https:`, `mailto:`, 단일 슬래시 상대 경로 `/`, `#` 조각 주소인지 검사합니다.
