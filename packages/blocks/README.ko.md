# `@monti-cms/blocks`

Monti 문서에 더해 쓰는 확장 블록과 마크의 순수 데이터 계약입니다. 블록 정의 10종, 마크 정의 2종, 허용 값 상수를 내보냅니다.

이 패키지에는 데이터(`type`, `holds`, `children`, `attrs`)만 있습니다. 컴포넌트, 스타일, 프레임워크 코드는 없고 런타임 의존성은 `zod`뿐입니다. 블록의 모양은 사이트가 [`@monti-cms/render`](../render)의 `components`로 정합니다.

## 사용법

### 1. 정의 등록

`monti.config.ts`에서 필요한 정의만, 또는 `blocks`와 `marks` 전체를 import합니다:

```ts
import { blocks, marks } from "@monti-cms/blocks";
import type { MontiConfig } from "@monti-cms/core";

export default {
	name: "내 블로그",
	blocks,
	marks,
} satisfies MontiConfig;
```

### 2. 사이트에서 그리기

`RenderComponentsFor`는 등록한 블록과 마크마다 컴포넌트를 요구하고 각 `attrs` 타입을 추론합니다:

```tsx
import type { callout, color } from "@monti-cms/blocks";
import { MontiDoc, type RenderComponentsFor } from "@monti-cms/render";

const components = {
	callout: ({ attrs, children }) => <aside data-tone={attrs.tone ?? "note"}>{children}</aside>,
	color: ({ attrs, children }) => (
		<span data-color={attrs.color} data-bg={attrs.background}>
			{children}
		</span>
	),
} satisfies RenderComponentsFor<readonly [typeof callout], readonly [typeof color]>;

<MontiDoc doc={doc} components={components} />;
```

10종 블록과 2종 마크를 모두 등록해 구현할 때는 `RenderComponentsFor<typeof blocks, typeof marks>`를 넘깁니다.

### 3. 정의 확장

정의는 동결되어 있으므로 복사해서 바꿉니다:

```ts
import { callout } from "@monti-cms/blocks";
import { z } from "zod";

const myCallout = { ...callout, attrs: callout.attrs.extend({ badge: z.string().optional() }) };
```

## 블록

| export | 담는 것 | `attrs` |
|---|---|---|
| `callout` | 모든 블록 | `tone?`(`CALLOUT_TONES`), `title?` |
| `tabs` | `tab` | `defaultValue?` |
| `tab` | 모든 블록 | `label` |
| `columns` | `column` | `widths?` |
| `column` | 모든 블록 | |
| `collapsible` | 모든 블록 | `title?`, `defaultOpen?` |
| `codeExplorer` | `codeBlock` | `open?` |
| `math` | 없음 | `source` |
| `mermaid` | 없음 | `source` |
| `chart` | 없음 | `source` |

## 마크

| export | `attrs` |
|---|---|
| `tooltip` | `text`(빈 문자열 불가) |
| `color` | `color?`, `background?`(`COLOR_NAMES`), 둘 중 하나는 필수 |

## 그 밖의 export

- `blocks` / `marks`: 위 순서대로 담은 블록 정의 전체와 마크 정의 전체.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

[`@monti-cms/mdx`](../mdx)를 쓸 때는 같은 정의를 `readMarkdown(source, { blocks, marks })`에 넘겨야 `toMdx`가 쓴 것을 그대로 다시 읽습니다. 설계는 [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md)에 있습니다.
