# `@monti-cms/blocks`

Extra blocks and marks for Monti documents, as pure data contracts: 10 block definitions, 2 mark definitions and the constants of the values they allow.

The package holds data only (`type`, `holds`, `children`, `attrs`). It has no components, styles or framework code, and depends on nothing but `zod` at run time. How a block looks is up to the site, through the `components` of [`@monti-cms/render`](../render).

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

### 2. Draw them on the site

`RenderComponentsFor` asks for a component for each registered block and mark, and infers its `attrs`:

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

Pass `RenderComponentsFor<typeof blocks, typeof marks>` when registering and implementing all 10 blocks and 2 marks.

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

With [`@monti-cms/mdx`](../mdx), pass the same definitions to `readMarkdown(source, { blocks, marks })` to read back what `toMdx` wrote. The design is in [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md).
