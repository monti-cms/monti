# `@monti-cms/mdx`

English | [한국어](README.ko.md)

Markdown and MDX for Monti: conversion between Markdown/MDX and a Monti document (`readMarkdown`, `toMdx`), an `.mdx` file format for [`@monti-cms/transfer`](../transfer) (`mdxFormat`), and a "View as MDX" screen in the editor (`./admin`).

Monti stores a body as a JSON document. MDX is a way in and a way out, not what is stored.

## Convert

```ts
import { readMarkdown, toMdx } from "@monti-cms/mdx";

const { doc, frontmatter, kept } = readMarkdown(source, { blocks, marks });
const mdx = toMdx(doc, { frontmatter });
```

`blocks` and `marks` are the ones in your `monti.config.ts`. A custom block or mark is read from both syntaxes:

| | JSX | Directive |
|---|---|---|
| Block `callout` | `<Callout tone="info">…</Callout>` | `:::callout{tone="info"}` … `:::` |
| Block `embed` that holds nothing | `<Embed url="…" />` | `::embed{url="…"}` |
| Mark `color` | `<Color tone="red">text</Color>` | `:color[text]{tone="red"}` |

`toMdx` writes JSX, which keeps the type of every attribute. With `syntax: "directive"` it writes directives, whose attributes are always strings: `2` comes back as `"2"`. Inside the `[…]` of a directive, a bracket without its pair in inline code is written as `\[` or `\]`, and read back the same way. A mark right after a footnote reference that starts a line is written as JSX, because `[^1]:` would define the footnote.

### What cannot be read

An unknown component (`<Tweet id="1" />`), an expression, an `import` or `export`, an unknown directive or a chunk of HTML is kept exactly as written, in a code block whose `attrs` are `{ language: KEPT, kept: true }` (`KEPT_HTML` for HTML). A component with a computed attribute (`tone={fn()}`) or a spread is kept the same way. `toMdx` writes the original text back. `kept` lists these blocks; `findKeptBlocks(doc)` finds them in any document.

### What changes on a round trip

- Block ids are new on every read. A footnote keeps the id that links it to its reference.
- `colWidths`, `header: false`, `align` and `widthPercent` have no Markdown form and are lost, as are empty paragraphs. A line feed inside a text becomes a space.
- Links, images and files keep only `http(s):`, `mailto:`, `#…` and `/…` addresses, and `media:<uuid>` for the media library. Anything else, such as `javascript:` or `./a.png`, is dropped and its text stays.

## Files

```ts
import { mdxFormat } from "@monti-cms/mdx";
import { dirSource, dirTarget, exportTo, importFrom } from "@monti-cms/transfer";

await exportTo(monti, dirTarget("./content"), { format: mdxFormat() });
await importFrom(monti, dirSource("./content"), { format: mdxFormat() });
```

```text
manifest.json
folders.json  media.json  templates.json
entries/<collection>/<entry id>/draft/<locale>.mdx
entries/<collection>/<entry id>/published/<locale>.mdx   only when it differs from the draft
media/…
```

- Each `.mdx` file holds one locale of one entry: its fields in the front matter, its body below.
- A collection or locale name with anything but `a-z`, `0-9`, `_` and `-` becomes a hash in the path. The real name is in the front matter.
- Only the files `manifest.json` lists are read. A file left over from an earlier export is ignored, and a file you add by hand must be listed there.
- `mdxFormat().write` marks the manifest incomplete first and completes it last, so a write that stops midway leaves a manifest that refuses to be read. Writing to the same directory from two exports at once is not guarded.
- `mdxFormat().write` refuses a bundle that `importFrom` could not read back, including an entry larger than `maxBytes`, before it writes anything.
- `exportTo` copies the media files before it calls `write`. An export that is refused, or that stops while copying media, may leave new files in `media/`, and the manifest of an earlier export there stays as it was.

## Editor

```ts
// monti.config.ts
import type { MontiConfig } from "@monti-cms/core";
import { mdx } from "@monti-cms/mdx";

export default {
	name: "My Blog",
	plugins: [mdx()],
} satisfies MontiConfig;
```

`withMonti` (`@monti-cms/admin/next/config`) and `monti prepare` find `@monti-cms/mdx/admin` and `@monti-cms/mdx/admin.css` from this registration and connect them.

- `MDX로 보기` ("View as MDX"), a button at the top right of the draft editor, shows the body of the current draft as MDX under the entry's title, unsaved changes included, with a button to copy it. Fields stay in the editor: neither the screen nor the copied text has frontmatter.
- `확인할 일` (issues) lists every block kept as written. It does not block publishing. These messages and the button label are in Korean only.

To show directives instead of JSX, register `createMdxAdminPlugin({ syntax: "directive" })` from `@monti-cms/mdx/admin` yourself, as in [`@monti-cms/seo`](../seo#custom-lengths-and-field-names).

## API

- `readMarkdown(source, { mdx?, blocks?, marks?, maxBytes? })`: `{ doc, frontmatter, kept }`. `mdx: false` reads plain Markdown, without JSX, expressions and ESM. `maxBytes` is 1 MiB by default.
- `toMdx(doc, { frontmatter?, mediaUrl?, syntax? })`: The document as MDX, or `""` for `null` and an empty document. `mediaUrl` turns a media id into an address; without it media are written as `media:<uuid>`.
- `findKeptBlocks(doc)`: `{ blockId, kind, name, raw }[]`, in document order.
- `mdxFormat({ maxBytes?, syntax? })`: A `TransferFormat`. `maxBytes` limits each file read; by default 50 MiB for the JSON files and 1 MiB for an `.mdx` file.
- `mdx()`: The marker plugin for `monti.config.ts`. It adds nothing to the server.
- `KEPT`, `KEPT_HTML`: The languages of the kept blocks.
- `@monti-cms/mdx/admin`: `createMdxAdminPlugin({ syntax? })`, and a default export made with the defaults. Needs the optional peers `@monti-cms/admin`, `@monti-cms/ui`, `lucide-react`, `react` and `react-dom`.

Input that is too large, broken, nested too deeply (32 blocks or directives, 64 levels of values), has more than 1,000,000 table cells once short rows are filled up, or holds a NUL character or a `__proto__` key throws `MontiError("BAD_REQUEST")`. The message never quotes the input. The size limit does not bound the time: thousands of nested lists, quotes or directives in one file can take many seconds, so do not read files from strangers in a request.

## Development

```sh
pnpm --filter @monti-cms/mdx test
pnpm --filter @monti-cms/mdx test:stories
pnpm --filter @monti-cms/mdx typecheck
```

`test` needs PostgreSQL, like `@monti-cms/transfer`.
