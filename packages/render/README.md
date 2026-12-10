# `@monti-cms/render`

React renderer and table-of-contents extractor for Monti rich-text `Doc` JSON.

Renders built-in blocks and marks into unstyled semantic HTML and lets your site override any built-in or custom block/mark through a single MDX-style `components` map. Pure React with no hooks or `createContext` — safe in React Server Components (RSC).

## Usage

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

## Type-safe components from `monti.config.ts`

Use `RenderComponentsFor` to infer component keys and stored-JSON `attrs` input types directly from your `BlockDefinition` and `MarkDefinition` arrays (keep literal `type` names with `as const satisfies readonly BlockDefinition[]`; zero runtime code, no `zod` dependency in `@monti-cms/render`):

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

## API

- `<MontiDoc doc media? components? idPrefix? footnoteBackLabel? />`: Renders a `Doc` into semantic React elements.
  - `media`: Accepts `RenderMedia[]` (compatible with `core`'s `MediaItem[]`), `ReadonlyMap<string, RenderMedia>`, or `Readonly<Record<string, RenderMedia>>`.
  - `components`: Unified map for built-in overrides and custom blocks/marks (`kind: "block" | "mark"`).
  - `idPrefix`: Optional prefix added to heading and footnote IDs when rendering multiple documents on one page.
  - `footnoteBackLabel`: Optional `aria-label` for footnote back-links (default `"본문으로 돌아가기"`).
- `tocOf(doc, { idPrefix? }?)`: Returns `{ id, level, text }[]` in reading order with the same deterministic heading IDs as `<MontiDoc />`.
- `isSafeUrl(value)`: Validates `http:`, `https:`, `mailto:`, single-slash relative `/`, and `#` URLs without control characters.
