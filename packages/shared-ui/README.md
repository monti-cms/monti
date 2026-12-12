# `@monti-cms/shared-ui`

The Monti admin design system (next generation; temporary name, it will replace `@monti-cms/ui`). It contains design tokens and pure base components.

The design system is exempt from `docs/acceptance` (owner decision), so it has no acceptance conditions.

## Tokens

`tokens/tokens.json` is the single source (DTCG-like: `$type`, `$value`, `$description`). A colour value is `{ "light": ..., "dark": ... }`; an alias is written `"{gray-1}"`. `scripts/build-tokens.ts` generates, deterministically:

- `styles/tokens.css`: the `--monti-*` variables, light and dark (only the tokens whose dark value differs go into the dark block).
- `src/tokens.generated.ts`: typed constants (`color`, `space`, `radius`, `text`, ...) with resolved values.

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # regenerate both files
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: outputs are fresh, and blue is AI-only
```

```ts
import { cssVar, color } from "@monti-cms/shared-ui";
import "@monti-cms/shared-ui/tokens.css";

cssVar("bg-page"); // "var(--monti-bg-page)"
```

## Blue is AI-only

Tokens named `ai-*`, `fg-ai` and `bg-ai-muted` (and any token aliasing them) are the AI colours and carry `"$extensions": { "monti": { "ai": true } }`; the flag must be set exactly on those. `scripts/check-ai-color.ts` fails (exit 1, `file:line` and reason) when:

1. a non-AI token aliases an AI token, or has a blue value (hue 200 to 260 degrees, saturation 20% or more, not transparent);
2. a source file scanned by `tokens/ai-usage.json` and not listed in its `allow` globs (`src/ai/**`, `ai-*`, `*.ai.*`) references an AI token (CSS variable, Tailwind class, quoted name, `AiColorName`);
3. any scanned file, allowed or not, holds a raw blue colour literal (hex, `rgb()`, `hsl()`): use the tokens.

## Components

Import `@monti-cms/shared-ui/components.css` once in the app and use semantic component props. Components use Base UI for headless interaction and plain `mt-` CSS backed by the token variables; public APIs do not accept `className` or `style`.

The current base set includes buttons, fields, choices, menus, tabs, popovers, status components, tooltips, layout primitives (Box, Stack, Inline, Grid), semantic text (Text, Heading), icons, and error messages. Status components include `EntryStatus` (an entry's draft / published / changed mark and name) and `LocaleCodes` (a list's language cell: as many codes as fit, the rest counted, a dot on changed languages). `SearchBox` can carry a picker chip for where to search (`targets`) and which folders (`scopes`). These components sit alongside the supporting primitives. Storybook lives in this package, and component behavior tests use Vitest with happy-dom.

## Patterns

`src/patterns/` holds the composed pieces screens are built from. They follow the same rules as the base components (semantic props, labels from props or `UiLabelsProvider`, no `className`/`style`) and fix the layout numbers inside: one start line, 12px inner padding at both ends of a row, rectangular hover and selected rows, labels that wrap and values that truncate (with a tooltip only when cut).

- Table: `Table` (fixed layout, `columns` widths, horizontal scroll for many columns, sticky end column), `TableHeader`, `ColumnHeader` (sort, menu, filter chip in place of the name), `SelectAll`, `HeadEnd`, `TableBody`, `TableRow`, `TableCell`, `RowCheck`, `RowTitle` (row-wide link, address that shrinks first), `RowActions`, `RowMore`, `NoMatchRow`; `CutText` for any truncated value.
- Filters: `FilterButton` and `FilterChip` (one geometry: the label keeps its x and y when the filter turns on; no dot).
- Lists with a title: `ListSection`, `ListSectionRow`.
- Page head and states: `PageHeader` (`ruled`: a 36px title row and the monti ink line 16px under it, at the same height with or without actions; `bar`: the one-line revamp header), `PagePath` (folder path as the title; ancestors are buttons, the open folder's name truncates, deep paths fold into ⋯), `Empty` and `EmptyStep`, `BannerArea` (the live banner place at the top of a screen) and `PageBanner` (a page sends its `Banner` there).
- Settings and properties: `Section` (`flow`, or `grid` with a 200px title column; the last, stacked and dense sections have no rule), `SettingRow` (lead, name, note, control; `tone="danger"` is the bordered danger box), `DescriptionList` / `DescriptionItem` / `CountRow`, `PropertyGroup`.
- Overlays (Base UI dialog and alert dialog): `Dialog` (centred, 420/480/560/680px, form mode where Enter presses the pill, focus on the first text field or the dialog itself), `AlertDialog` (closes only by its buttons or Esc; `wide` 520px for three answers), `DialogFormFooter` (cancel + one pill; `lockWhileBusy` blocks cancel, Esc and outside presses), `Sheet` and `SheetSection` (520px from the right, 48px head, scrolling body, footer with an optional lone danger action at the start). `OverlayStage` lays open overlays inside a box (used by the overview).
- Layout (`src/layout/` with the sidebar in `src/patterns/`): `Sidebar` (232px tool ground, 52px head, `SidebarGroup`, `SidebarItem` with folder rows by `depth`, a 48px rail where names hide and tooltips speak, `SidebarScreenMode`), `NavLink` (the one 32px row shape on the sidebar and on paper), `Frame` (sidebar, the banner place, the scrolling page and the side panel next to it), `PageColumn` (`content` 880, `list` up to 1200, `full`), `SidePanel` (48px head ending on the 24px end line, footer) and `PropertyPanel` (tabs bar instead of a head).
- Page tools: `Toolbar` (`page` 48px or `head` 36px in the column-name row's place), `BulkBar` (`head` takes the header row's place at the same height, `float` floats above the page bottom; Esc clears), `Pagination` (always 7 slots of equal width, so turning pages never changes its width), `PageSizeMenu`, `ListFooter`.

Every pattern has stories for its states and extreme cases (200-character titles, unbroken 120-character slugs, empty, 200 rows, many columns) and an overview story per group (`Overview/*`, 1440px wide, light and dark).

## Typography

The text roles (`display`, `page`, `heading`, `subheading`, `reading`, `title`, `body`, `label`, `note`, `caption`, `micro`, `code`: 12 in all) are built from a primitive scale, as the semantic colours are from the palette. `tokens.json` holds the scale in `font-scale` and each role (`text`) names its steps by alias: `"size": "{size.14}"`, `"line": "{line.20}"`, `"weight": "{weight.400}"`, `"tracking": "{tracking.normal}"`, `"family": "{family.sans}"`. The build fails when a role or variant names a step that does not exist.

- Scale variables (light block, the same in dark): `--monti-font-size-<11|12|13|14|16|17|19|22|32>`, `--monti-font-line-<14|16|18|20|22|24|28|30|40>`, `--monti-font-weight-<400|500|600|700>`, `--monti-font-tracking-<normal|tight|tighter>`, and the families `--monti-font-sans` / `--monti-font-mono`. TS: `fontScale`, `font`.
- Role variables reference the scale: `--monti-text-body-size: var(--monti-font-size-14)`, also `-line`, `-weight`, `-tracking`. TS: `text` keeps the resolved values (`"14px"`).
- Variants (`text-variant`) are fixed, named changes laid over a role, never free line-height overrides: `multiline` (`--monti-text-multiline-line`, line 24px) and `mono` (`--monti-text-mono-family`, the mono family). TS: `textVariant`. The former `prose` is `body` + `multiline` (14/24); the former `editor-code` is `body` + `multiline` + `mono` (mono 14/24).

Removed: the roles `prose` and `editor-code`; the colours `bg-block` (use `bg-muted`), `bg-danger-emphasis` (use `fg-danger`), `fg-disabled` (use `fg-faint`) and the palette step `gray-4`.

## Screens use roles only

`scripts/check-type-usage.ts` (part of `tokens:check`) reads `tokens/type-usage.json`: `screens` (paths whose files may use only roles and the named variants; globs may point outside the package, e.g. `../admin/src/screens/**`), `components` (shared-ui component source, which may use the scale) and `exclude`. A file in neither group is ignored. It fails (exit 1, `file:line` and reason) when:

1. a screen file uses a scale variable (`--monti-font-size-*`, `-line-*`, `-weight-*`, `-tracking-*`) or a raw Tailwind size (`text-xs`, `text-sm`, `text-lg`, ...);
2. any scanned file (screen or component) holds a raw literal size: `text-[15px]`, `leading-[28px]`, `tracking-[0.02em]`, `font-size: 15px`, `fontSize: "15px"`;
3. any scanned file uses a removed role (`text-prose`, `text-editor-code`, `--monti-text-prose-*`, `--monti-text-editor-code-*`).
