---
name: admin-ui
description: Monti-specific architecture, styling, and testing rules for packages/ui and packages/admin. Load before changing Monti admin UI.
---

# Monti Admin UI Rules

Use the installed upstream skills for general patterns (`base-ui`, `shadcn`, `web-design-guidelines`, `emil-design-eng`, `break-ui`, `impeccable`, `component-docs`, `write-stories`, `test-stories`, `ui-review`). Follow these Monti-specific constraints (`docs/refactor/admin.md` §5–§6):

## Architecture

- **Two packages:** `@monti-cms/ui` (Storybook `:6007` — `styles/theme.css` Tailwind v4 tokens, `src/components/ui/`, `src/primitives/`, `src/patterns/`) → `@monti-cms/admin` (Storybook `:6008`, dev `:5174`).
- **`packages/admin` FSD Lite (4 layers, upper layers import lower layers only):**
  - `0층 shared/`: domain-free foundation (HTTP/AI clients, fixture adapter, `i18n`, `localStorage` prefs, toast, shortcuts, `ReadingDoc`)
  - `1층 entities/<name>/`: shared domain slices (`model/` pure TS + `api/` `@tanstack/react-query`)
  - `2층 pages/<name>/`: screen slices (`model/` pure TS + `ui/` thin views; never import another page slice)
  - `3층 app/`: `MontiAdmin` entrypoint and `routes.tsx` wiring only
- **Hard caps (Biome & `depcruise` enforced):** UI source files ≤ **300 non-blank lines**; `**/model/**` has zero React/DOM/`@monti-cms/ui` imports and ≤ **30 non-blank lines per function**; `packages/admin` never imports `@base-ui/react`, `@shadcn/react`, or Radix directly.

## Design, Copy & Exclusions

- Style with semantic token utilities from `packages/ui/styles/theme.css` only. `agent-guard/design-lint.mjs` blocks Tailwind arbitrary design tokens (`bg-[#...]`, `p-[13px]`, `text-[13px]`, `rounded-[...]`, `shadow-[...]`, `z-[...]`), raw JSX inline `style` values, raw HTML controls (`<button>`, `<input>` except `type="file"`, `<select>`, `<textarea>`), and raw CSS colors in `packages/admin/src/`. Public exports of `@monti-cms/ui` never accept external `className` or `style`.
- UI copy, comments, and test titles are Korean (keep `ko.ts` and `en.ts` in lockstep). Korean IME guard: `Enter` / `/` handlers ignore `event.nativeEvent.isComposing || event.keyCode === 229`.
- **Interaction, grid & motion parity:**
  - Right-click (`ContextMenu`) and `…` (`Menu`) for the same entity MUST render one shared menu-items component across grid/sheet and table views. Active context-menu trigger highlight is uniform across screens: tiles/cards use `data-[popup-open]` (or `group-data-[popup-open]/tile`) with `border-primary ring-2 ring-primary/20`, and table rows use `data-[popup-open]:bg-hover`.
  - Grid/sheet views share the same fluid column rhythm (`minmax(184px, 1fr)`, `gap-x-4`, `h-36` preview) for BOTH the top folder shelf AND the card grid below so right edges align flush with the header and vertical axes match pixel-for-pixel across desktop viewports. Card hover uses crisp border/shadow emphasis only — no vertical `-translate-y` lift bounce.
  - View-mode `SegmentedControl` keeps one fixed icon order app-wide (**list left, grid/sheet right**); screens only vary the default selected value (`list` for entries, `grid` for media).
  - Every data table screen wires `useResizableColumns` (`shared/ui/data-table.tsx`) + `<Table fixed>` + `<TableHead interactive>` on sortable/filterable headers by default, so column drag-resizing, double-click width reset, proportional minimum widths, and flush header/cell text alignment work identically across all tables.
  - Reuse shared domain/chrome components (`TileGrid`/`TileCard`, `PaginationFooter`, `HeaderSearchForm`, `FolderHeaderTitle`, `FolderMenuItems`, `ParentFolderRow`/`SharedFolderTableRow`, `FolderShelf`, `FolderDialog`, `MoveFolderDialog`) instead of duplicating per-page variants.
- Never rebuild intentionally excluded features (`docs/refactor/admin.md`): Activity Log / 30-day time machine, separate AI Proposals inbox, editable Settings schema, Media `alt` / AI image descriptions, server-generated API keys, or left sidebar in the Entry Editor.

## Testing & Verification

- **Pure logic:** `**/model/**/*.test.ts` in Vitest Node (`pnpm test`).
- **Browser behavior, layout lint & a11y:** concise Storybook stories (`*.stories.tsx`) with short deterministic `play` functions (`npx storybook tools test run --changed`, full `pnpm test:stories`). Every admin story automatically runs runtime layout lint (`packages/admin/.storybook/layout-lint.ts`: overflow, vertical clip, viewport overflow, 4px page grid / 2px inside `[data-slot]`, 24px min click target including `::after`/`[data-slot="touch-target"]` hit area, tight line-height, font variance, and `console.error`). Browser-API helpers use `*.browser.test.ts` (real Chromium).
- **No fake DOM (Biome enforced):** `happy-dom`, `jsdom`, `react-dom/server`, `react-dom/client`, and `@testing-library/react` are banned in tests and stories.
- **Visual craft & usability:** follow `docs/refactor/admin.md` §6 (AC lock → FSD build → separate-session browser 3-pass audit at `1440×900`, `1152×720` [125% real-world width], and `900×800`, checking live click/hover/scroll transitions AND cross-screen parity against sibling screens such as List table/sheet vs Media grid/table — including folder/grid vertical axis alignment, card sizing, and hover restraint — with `chrome-devtools-mcp`, `break-ui`, `impeccable` `critique`/`distill` + blind task walkthrough, `web-design-guidelines`, `emil-design-eng` → owner `agentation` pin review) instead of writing brittle pointer-drag or `setTimeout` test scripts. When `packages/ui` changes, inspect only the changed component stories in Storybook via `ui-review` (Light + Dark) rather than full-repo screenshot suites.
- **Cross-screen advisory review (참고용):** after implementing a screen or major UI slice, run an advisory cross-screen review comparing the new screen against existing sibling screens (`pages/list/`, `pages/media/`, etc.) for (1) shared component extraction candidates (`shared/ui/`, `entities/*/ui/`, `packages/ui/`) and (2) cross-screen consistency (control order, spacing/grid rhythm, unit/separator copy, default sort/alignment, chrome parity). Treat findings as **advisory (참고용)** for the owner/PM to selectively adopt rather than automatic blocking requirements or blind premature abstraction.
- **Before handoff:** `pnpm lint && pnpm --filter @monti-cms/ui typecheck && pnpm --filter @monti-cms/ui build && pnpm --filter @monti-cms/admin typecheck && pnpm --filter @monti-cms/admin test && pnpm --filter @monti-cms/admin build && pnpm test:stories`.
