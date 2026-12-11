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

The current base set includes buttons, fields, choices, menus, tabs, popovers, status components, tooltips, layout primitives (Box, Stack, Inline, Grid), semantic text (Text, Heading), icons, and error messages. These components sit alongside the supporting primitives. Storybook lives in this package, and component behavior tests use Vitest with happy-dom.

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
