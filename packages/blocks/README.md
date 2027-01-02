# `@monti-cms/blocks`

Extra blocks and marks for Monti documents: 10 block definitions, 5 mark definitions, a code block engine, and ready-made React components and editor UI for them.

| Entry | What it holds |
|---|---|
| `@monti-cms/blocks` | Pure data: the definitions (`type`, `holds`, `children`, `attrs`) and the constants of the values they allow. It needs only `zod`, so `monti.config.ts` and servers can import it |
| `@monti-cms/blocks/chart` | The chart text format on its own: pure functions that parse and check it. No React, no DOM |
| `@monti-cms/blocks/code` | The code block engine: checks line effects and rules, reads and writes code fences, colours code with Shiki, and finds the lines a code link points at. No React, no DOM |
| `@monti-cms/blocks/react` | The definitions and the chart format, plus the components that draw the blocks and code on the site. It needs `react` and `lucide-react`; `katex`, `mermaid` and `shiki` come with the package |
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

### 3. Colour code on the server

`components` already draws code blocks, and colours them in the browser with only the languages the page uses. To send coloured HTML from the server instead, make the components with a highlighter. Do it once, at the top of a module:

```tsx
import { codeHighlighter } from "@monti-cms/blocks/code";
import { createComponents } from "@monti-cms/blocks/react";

const code = await codeHighlighter({
	languages: ["ts", "tsx", "bash"],
	themes: { light: "github-light", dark: "github-dark" },
});
const components = createComponents({ code });
```

`createComponents` also takes `scope`, a name that keeps the code links of several documents on one page apart, and `blockLinks`, which maps a source block's `id` to its translated block's `id`. `createCodeBlock(code, scope)` makes only the code block.

### 4. Localize public labels

Select a component set for each page language. Labels are strings, not callbacks; unspecified labels keep the previous Korean defaults. This does not translate authored titles, tab names, notes or code.

```tsx
import { createComponents, type BlockLabels } from "@monti-cms/blocks/react";
import { MontiDoc } from "@monti-cms/render";

const en: BlockLabels = {
	copy: "Copy code",
	copied: "Copied",
	copyFailed: "Copy failed",
	collapsibleTitle: "Expand",
	tab: "Tab {number}",
	fileTree: "Files",
	expandFileTree: "Show file tree",
	collapseFileTree: "Hide file tree",
	codeNotes: "Code notes",
	expandFold: "Expand folded text",
	collapseFold: "Collapse text",
	linkedCode: "Linked code",
	viewCode: "View full code",
	closePreview: "Close",
	returnToReading: "Return to reading",
	barChart: "Bar chart",
	lineChart: "Line chart",
	areaChart: "Area chart",
	pieChart: "Pie chart",
	emptyChart: "No data to display",
	lineProblem: "Line {line}: {message}",
	chartErrors: { first_line: "Expected chart type" },
	mermaidFailed: "Unable to render diagram",
	mermaidTooLong: "Diagram exceeds 50,000 characters",
};
const localized = { ko: createComponents(), en: createComponents({ labels: en }) };

// locale comes from the page, not from a global browser setting.
<MontiDoc doc={doc} components={localized[locale === "en" ? "en" : "ko"]} />;
```

`chartErrors` can override each Chart DSL error code using the error's existing value placeholders (for example `{type}`). Unspecified error codes retain their Korean messages. The diagram library's own error details are not translated. `createCodeBlock(code, scope, labels)` also accepts the same labels.

### 5. Extend a definition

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

### Code block

`codeBlock` is Monti's own block, and `components` draws it with a title bar, line numbers, line effects and a copy button. Write them in the fence:

````md
```ts title="src/app.ts" showLineNumbers
const old = 1; // [!code --]
const next = 2; // [!code ++]
// @line anchor id="load"
await load(next);
// @line collapse
console.log("start");
console.log("end");
// @line collapse end
```
````

- At the end of a line, `[!code ++]`, `--`, `highlight`, `focus`, `warning` or `error`, with `:<count>` for several lines. `[!code word:<text>]` makes a word bold.
- On a line of its own, `@line <effect>` for the next line, `@line collapse` to `@line collapse end` to fold lines, and `@line anchor id="…"` to name a line for `codeRef`.
- `@char <effect> {<from>-<to>}` marks characters of the next line, and `@document <effect> {re:/…/}` marks every match in the code. The effects are `bold`, `italic`, `strike`, `underline`, `codeFold` and `codeTip`.

In the admin, the same things are set from the bar above the block: language, file name, line numbers, line effects, rules and, on selected text, a tooltip or a fold. Click or drag line numbers to pick lines. A fence stays as written until the first such edit, which turns its comments into data; one undo brings them back.

Use the comment of the code's own language (`#`, `--`, `<!-- -->`, …). A block that already has `lines`, `rules` or marks in its data keeps such comments as code.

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
| `codeRef` | `block`, `anchor`: the code block's `id` and the `id` of its `anchor` line effect |
| `codeTip` | `text` (not empty) |
| `codeFold` | `open?` (only `true`) |

`marks` holds all five. `codeTip` and `codeFold` are put on code in the admin's code editor, and `codeRef` on text. `codeMarks` is the last three alone.

If you register only some of the marks, the code editor does not offer the ones left out, and the first edit of a fence drops its `@char` tooltips or folds when `codeTip` or `codeFold` is not registered.

`codeRef` links text to lines of code. Pointing at it highlights the lines when they are on screen, and shows a preview when they are not. From the preview the reader can go to the code and come back. A link whose lines are gone is plain text.

In the admin, select text, press **코드 연결** and pick the line numbers, or pick **본문 글자와 연결** in a line's menu and select the text. The names of the lines are made for you, and one undo takes back the whole link. A card on the link goes to the code, links it again or removes it. A link whose lines are gone has a red dotted underline, is listed in **확인할 일**, and is asked about before publishing. `createCodeEditor({ tools: { links: false } })` hides the ways to make links.

## Other exports

- `blocks` / `marks` / `codeMarks`: every block definition, every mark definition, and the three of `marks` that go with code blocks, in the order above.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

In `@monti-cms/blocks/chart`, and again in `@monti-cms/blocks/react` and `@monti-cms/blocks/admin`:

- `parseChartDsl(source)`: reads the text as written. `normalizeChartDsl(parsed)` checks it and returns `{ spec }` to draw, or the `errors` with their `line` and `code`.
- `chartErrorMessage(error)`: a Korean sentence for an error.
- `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor(token)`: the chart types, the colour names and the CSS value of a colour.

In `@monti-cms/blocks/code`:

- `codeHighlighter(config?, { lazy? })`: a highlighter with the light and dark themes. It loads its languages first, or one at a time through `load(language)` when `lazy`. `colorsOf` wraps a Shiki highlighter you already have.
- `readFence({ lang, meta, value })` and `writeFence(block)`: code fence to block and back. `readMeta` and `writeMeta` do the words after the language.
- `resolveCodeBlock(block)`: what to draw: the code without its notation, the title, line numbers, effects and rules.
- `CodeBlockAttrsShape` and `codeProblems(block)`: check a code block; the problems are Korean sentences.
- `ruleRegex(rule)` and `ruleRanges(rule, code)`: a rule's pattern and what it matches. Patterns that could take too long are refused.
- `moveLineEffects` and `moveLineRules`: keep effects and rules on their lines through an edit.
- `ensureAnchor(effects, range, reserved?)`, `nextAnchorId(effects, reserved?)` and `removeAnchor(effects, id)`: name lines for a code link (`c1`, `c2`, …) and take a name away.
- `codeBlocksByRef`, `resolveCodeRef`, `brokenCodeRefs`, `codeLineId`: find what a code link points at, and the links that point at nothing.
- `codeBlockSettings(config)`: the site's themes, languages, tools and line effects with the defaults filled in.

In `@monti-cms/blocks/react` and `@monti-cms/blocks/admin`:

- `components`: a component for each of the 10 blocks, 5 marks, and for `codeBlock`. Also one by one: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`, `CodeBlock`, `CodeRef`.
- `createComponents({ code?, blockLinks?, scope?, labels? })` / `createCodeBlock(code?, scope?, labels?)`: the same components with a highlighter, or only the code block.
- `parseColumnWidths(value, count)`: the ratios in `columns`' `widths` (`"60,40"` → `[60, 40]`), or `null` unless it has `count` positive numbers.
- `columnsGridTemplate(widths, count)`: the `grid-template-columns` value of those ratios, or `count` equal columns when they cannot be used.
- `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`: the code explorer's paths and file tree.

Only in `@monti-cms/blocks/admin`:

- `editorComponents`: in-place editors for all 10 blocks. `chart`, `math` and `mermaid` open their source below a live preview.
- `editorMarks`: the icon, name and editor of `tooltip` and `color`, the link button, card and check before publishing of `codeRef`, and the icon and name of `codeTip` and `codeFold`.
- `codeEditor`: the code block editor with the default settings.
- `createCodeEditor(config?)`: the same editor with the site's `languages`, `themes`, `tools` and line effects. Export the result as `codeEditor` from `monti.blocks.tsx`.

With [`@monti-cms/mdx`](../mdx), pass the same definitions to `readMarkdown(source, { blocks, marks })` to read back what `toMdx` wrote. The design is in [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md).
