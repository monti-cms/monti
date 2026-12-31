# `@monti-cms/blocks`

Monti 문서에 더해 쓰는 확장 블록과 마크입니다. 블록 정의 10종과 마크 정의 2종, 그리고 바로 쓸 수 있는 React 컴포넌트와 편집 UI를 내보냅니다.

| 진입점 | 담긴 것 |
|---|---|
| `@monti-cms/blocks` | 순수 데이터: 정의(`type`, `holds`, `children`, `attrs`)와 허용 값 상수. `zod`만 필요해 `monti.config.ts`와 서버에서 가져올 수 있습니다 |
| `@monti-cms/blocks/react` | 위의 모든 것에 더해, 블록을 사이트에 그리는 컴포넌트. `react`와 `lucide-react`가 필요합니다 |
| `@monti-cms/blocks/admin` | 위의 모든 것에 더해, 블록과 마크를 관리자에서 고치는 편집 UI. `@monti-cms/ui`로 만들어 `monti.blocks.tsx`에서만 가져옵니다 |
| `@monti-cms/blocks/styles.css` | 그 컴포넌트들의 스타일 |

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

### 2. 컴포넌트 연결

`monti.config.ts` 옆의 `monti.blocks.tsx`에 두 줄을 적으면 관리자가 블록을 그리고 본문에서 바로 고칩니다:

```tsx
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";
```

사이트에는 `@monti-cms/ui`를 끌어오지 않는 `@monti-cms/blocks/react`에서 같은 `components`를 가져와 넘깁니다:

```tsx
import { components } from "@monti-cms/blocks/react";
import "@monti-cms/blocks/styles.css";
import { MontiDoc } from "@monti-cms/render";

<MontiDoc doc={doc} components={components} />;
```

`codeExplorer`, `math`, `mermaid`, `chart`는 아직 원문을 평문으로 보여 줍니다.

하나만 바꾸려면 `components`를 펼치고 그 위에 직접 만든 것을 얹습니다. `RenderComponentsFor`가 `attrs` 타입을 추론합니다:

```tsx
import type { blocks, marks } from "@monti-cms/blocks";
import { components as base } from "@monti-cms/blocks/react";
import type { RenderComponentsFor } from "@monti-cms/render";

const components = {
	...base,
	callout: ({ attrs, children }) => <aside data-tone={attrs.tone ?? "note"}>{children}</aside>,
} satisfies RenderComponentsFor<typeof blocks, typeof marks>;
```

스타일은 `.dark`와 `[data-theme="dark"]`를 따르고, 사이트가 이것도 `.light` / `[data-theme="light"]`도 정하지 않았으면 시스템의 화면 모드를 따릅니다. 색은 `--monti-callout-<tone>`, `--monti-color-<이름>`, `--monti-background-<이름>`을 덮어써 바꿉니다.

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

`@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`에 있는 것:

- `components`: 블록 10종과 마크 2종의 컴포넌트. 하나씩도 내보냅니다: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`.
- `parseColumnWidths(value, count)`: `columns`의 `widths`에 적힌 비율(`"60,40"` → `[60, 40]`). 0보다 큰 수가 `count`개가 아니면 `null`입니다.
- `columnsGridTemplate(widths, count)`: 그 비율의 `grid-template-columns` 값. 비율을 쓸 수 없으면 같은 너비의 `count`열입니다.

`@monti-cms/blocks/admin`에만 있는 것:

- `editorComponents`: `callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`을 본문에서 바로 고치는 컴포넌트.
- `editorMarks`: `tooltip`과 `color`의 아이콘, 이름, 편집 UI.

[`@monti-cms/mdx`](../mdx)를 쓸 때는 같은 정의를 `readMarkdown(source, { blocks, marks })`에 넘겨야 `toMdx`가 쓴 것을 그대로 다시 읽습니다. 설계는 [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md)에 있습니다.
