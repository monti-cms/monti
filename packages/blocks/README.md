# `@monti-cms/blocks`

Extra blocks and marks for Monti documents: 10 block definitions, 2 mark definitions, and ready-made React components and editor UI for them.

| Entry | What it holds |
|---|---|
| `@monti-cms/blocks` | Pure data: the definitions (`type`, `holds`, `children`, `attrs`) and the constants of the values they allow. It needs only `zod`, so `monti.config.ts` and servers can import it |
| `@monti-cms/blocks/react` | Everything above, plus the components that draw the blocks on the site. It needs `react` and `lucide-react` |
| `@monti-cms/blocks/admin` | Everything above, plus the editor UI that edits the blocks and marks in the admin. It is built with `@monti-cms/ui`, so import it only in `monti.blocks.tsx` |
| `@monti-cms/blocks/styles.css` | The styles of those components |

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

`codeExplorer`, `math`, `mermaid` and `chart` show their source as plain text for now.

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

The styles follow `.dark`, `[data-theme="dark"]` and, when the site sets neither those nor `.light` / `[data-theme="light"]`, the system's mode. Change the colours by overriding `--monti-callout-<tone>`, `--monti-color-<name>` and `--monti-background-<name>`.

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

## Marks

| Export | `attrs` |
|---|---|
| `tooltip` | `text` (not empty) |
| `color` | `color?`, `background?` (`COLOR_NAMES`), at least one of the two |

## Other exports

- `blocks` / `marks`: every block definition and every mark definition, in the order above.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

In `@monti-cms/blocks/react` and `@monti-cms/blocks/admin`:

- `components`: a component for each of the 10 blocks and 2 marks. Also one by one: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`.
- `parseColumnWidths(value, count)`: the ratios in `columns`' `widths` (`"60,40"` → `[60, 40]`), or `null` unless it has `count` positive numbers.
- `columnsGridTemplate(widths, count)`: the `grid-template-columns` value of those ratios, or `count` equal columns when they cannot be used.

Only in `@monti-cms/blocks/admin`:

- `editorComponents`: in-place editors for `callout`, `collapsible`, `tabs`, `tab`, `columns` and `column`.
- `editorMarks`: the icon, name and editor of `tooltip` and `color`.

With [`@monti-cms/mdx`](../mdx), pass the same definitions to `readMarkdown(source, { blocks, marks })` to read back what `toMdx` wrote. The design is in [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md).
