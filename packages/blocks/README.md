# `@monti-cms/blocks`

Extra blocks and marks for Monti documents: 10 block definitions, 2 mark definitions, and ready-made React components and editor UI for them.

| Entry | What it holds |
|---|---|
| `@monti-cms/blocks` | Pure data: the definitions (`type`, `holds`, `children`, `attrs`) and the constants of the values they allow. It needs only `zod`, so `monti.config.ts` and servers can import it |
| `@monti-cms/blocks/chart` | The chart text format on its own: pure functions that parse and check it. No React, no DOM |
| `@monti-cms/blocks/react` | Both of the above, plus the components that draw the blocks on the site. It needs `react` and `lucide-react`; `katex` and `mermaid` come with the package |
| `@monti-cms/blocks/admin` | Everything above, plus the editor UI that edits the blocks and marks in the admin. It is built with `@monti-cms/ui`, so import it only in `monti.blocks.tsx` |
| `@monti-cms/blocks/styles.css` | The styles of those components, KaTeX's included |

## Usage

### 1. Register the definitions

Import what you need, or the whole `blocks` and `marks`, in `monti.config.ts`:

```ts
import { blocks, marks } from "@monti-cms/blocks";
import type { MontiConfig } from "@monti-cms/core";

export default {
	name: "My Blog",
	blocks,
	marks,
} satisfies MontiConfig;
```

### 2. Connect the components

Put both lines in `monti.blocks.tsx`, next to `monti.config.ts`, and the admin draws and edits the blocks in place:

```tsx
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";
```

On the site, pass the same `components` from `@monti-cms/blocks/react`, which does not bring in `@monti-cms/ui`:

```tsx
import { components } from "@monti-cms/blocks/react";
import "@monti-cms/blocks/styles.css";
import { MontiDoc } from "@monti-cms/render";

<MontiDoc doc={doc} components={components} />;
```

To replace one, spread `components` and put your own over it. `RenderComponentsFor` infers its `attrs`:

```tsx
import type { blocks, marks } from "@monti-cms/blocks";
import { components as base } from "@monti-cms/blocks/react";
import type { RenderComponentsFor } from "@monti-cms/render";

const components = {
	...base,
	callout: ({ attrs, children }) => <aside data-tone={attrs.tone ?? "note"}>{children}</aside>,
} satisfies RenderComponentsFor<typeof blocks, typeof marks>;
```

The styles follow `.dark`, `[data-theme="dark"]` and, when the site sets neither those nor `.light` / `[data-theme="light"]`, the system's mode. Change the colours by overriding `--monti-callout-<tone>`, `--monti-color-<name>`, `--monti-background-<name>` and `--monti-chart-1` to `--monti-chart-5`. Charts use the site's `--chart-1` to `--chart-5` when it has them.

### 3. Extend a definition

Definitions are frozen, so copy one to change it:

```ts
import { callout } from "@monti-cms/blocks";
import { z } from "zod";

const myCallout = { ...callout, attrs: callout.attrs.extend({ badge: z.string().optional() }) };
```

## Blocks

| Export | Holds | `attrs` |
|---|---|---|
| `callout` | any blocks | `tone?` (`CALLOUT_TONES`), `title?` |
| `tabs` | `tab` | `defaultValue?` |
| `tab` | any blocks | `label` |
| `columns` | `column` | `widths?` |
| `column` | any blocks | |
| `collapsible` | any blocks | `title?`, `defaultOpen?` |
| `codeExplorer` | `codeBlock` | `open?` |
| `math` | nothing | `source` |
| `mermaid` | nothing | `source` |
| `chart` | nothing | `source` |

### Code explorer

Each child `codeBlock` is one file, and its `title` is the path (`src/app/page.tsx`). `open` is the file shown first; without a match it is the first file with code. The file tree can be collapsed, and starts collapsed below 640px. Files whose path cannot be used (empty, with `..`, or already taken) are shown below the explorer.

### Chart

`source` is a small text format. The first line is `chart` and a type: `bar`, `line`, `area` or `pie`.

```text
chart bar
x month
series visits | Visits | chart-1
series signups | Sign-ups | chart-2
show-values
data
month | visits | signups
Jan | 120 | 40
Feb | 180 | 62
```

- `x <column>`: the column of the x axis.
- `series <column> | <name> | <colour>`: one per series. The colour is `chart-1` to `chart-5`.
- `show-values`, `hide-grid`, `hide-y-axis`, `y-range <min> <max>`: optional.
- `data`: the table comes after it, the column names first.
- A `pie` takes `label <column>` and `value <column>` instead of `x` and `series`, and none of the options.

A mistake is reported with its line number.

### Math

`source` is LaTeX, drawn with KaTeX. Commands that could make links or load files are off, and the limit is 20,000 characters. What cannot be drawn is shown as written.

### Mermaid

`source` is a Mermaid diagram. Mermaid is downloaded only by pages that have a diagram. It runs with `securityLevel: "strict"` and a limit of 50,000 characters, and follows the site's `--background`, `--foreground`, `--primary` and `--border`, or the colours of the text around it.

## Marks

| Export | `attrs` |
|---|---|
| `tooltip` | `text` (not empty) |
| `color` | `color?`, `background?` (`COLOR_NAMES`), at least one of the two |

## Other exports

- `blocks` / `marks`: every block definition and every mark definition, in the order above.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

In `@monti-cms/blocks/chart`, and again in `@monti-cms/blocks/react` and `@monti-cms/blocks/admin`:

- `parseChartDsl(source)`: reads the text as written. `normalizeChartDsl(parsed)` checks it and returns `{ spec }` to draw, or the `errors` with their `line` and `code`.
- `chartErrorMessage(error)`: a Korean sentence for an error.
- `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor(token)`: the chart types, the colour names and the CSS value of a colour.

In `@monti-cms/blocks/react` and `@monti-cms/blocks/admin`:

- `components`: a component for each of the 10 blocks and 2 marks. Also one by one: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`.
- `parseColumnWidths(value, count)`: the ratios in `columns`' `widths` (`"60,40"` → `[60, 40]`), or `null` unless it has `count` positive numbers.
- `columnsGridTemplate(widths, count)`: the `grid-template-columns` value of those ratios, or `count` equal columns when they cannot be used.
- `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`: the code explorer's paths and file tree.

Only in `@monti-cms/blocks/admin`:

- `editorComponents`: in-place editors for all 10 blocks. `chart`, `math` and `mermaid` open their source below a live preview.
- `editorMarks`: the icon, name and editor of `tooltip` and `color`.

With [`@monti-cms/mdx`](../mdx), pass the same definitions to `readMarkdown(source, { blocks, marks })` to read back what `toMdx` wrote. The design is in [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md).
