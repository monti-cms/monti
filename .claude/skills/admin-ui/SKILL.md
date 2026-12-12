---
name: admin-ui
description: Monti-specific architecture, styling, and testing rules for packages/ui and packages/admin. Load before changing Monti admin UI.
---

# Monti Admin UI Rules

Use the installed upstream skills for general patterns (`base-ui`, `shadcn`, `web-design-guidelines`, `emil-design-eng`, `break-ui`, `component-docs`, `write-stories`, `test-stories`, `ui-review`). Follow these Monti-specific constraints (`docs/refactor/admin.md` §5–§6):

## Architecture

- **Two packages:** `@monti-cms/ui` (Storybook `:6007` — `styles/theme.css` Tailwind v4 tokens, `src/components/ui/`, `src/primitives/`, `src/patterns/`) → `@monti-cms/admin` (Storybook `:6008`, dev `:5174`).
- **`packages/admin` FSD Lite (4 layers, upper layers import lower layers only):**
  - `0층 shared/`: domain-free foundation (HTTP/AI clients, fixture adapter, `i18n`, `localStorage` prefs, toast, shortcuts, `ReadingDoc`)
  - `1층 entities/<name>/`: shared domain slices (`model/` pure TS + `api/` `@tanstack/react-query`)
  - `2층 pages/<name>/`: screen slices (`model/` pure TS + `ui/` thin views; never import another page slice)
  - `3층 app/`: `MontiAdmin` entrypoint and `routes.tsx` wiring only
- **Hard caps (Biome & `depcruise` enforced):** UI source files ≤ **300 non-blank lines**; `**/model/**` has zero React/DOM/`@monti-cms/ui` imports and ≤ **30 non-blank lines per function**; `packages/admin` never imports `@base-ui/react`, `@shadcn/react`, or Radix directly.

## Design, Copy & Exclusions

- Style with semantic token utilities from `packages/ui/styles/theme.css` only (no raw Tailwind palettes or `#hex`). Public exports of `@monti-cms/ui` never accept external `className` or `style`.
- UI copy, comments, and test titles are Korean (keep `ko.ts` and `en.ts` in lockstep). Korean IME guard: `Enter` / `/` handlers ignore `event.nativeEvent.isComposing || event.keyCode === 229`.
- Never rebuild intentionally excluded features (`docs/refactor/admin.md`): Activity Log / 30-day time machine, separate AI Proposals inbox, editable Settings schema, Media `alt` / AI image descriptions, server-generated API keys, or left sidebar in the Entry Editor.

## Testing & Verification

- **Pure logic:** `**/model/**/*.test.ts` in Vitest Node (`pnpm test`).
- **Browser behavior & a11y:** concise Storybook stories (`*.stories.tsx`) with short deterministic `play` functions (`npx storybook tools test run --changed`, full `pnpm test:stories`). Browser-API helpers use `*.browser.test.ts` (real Chromium).
- **No fake DOM (Biome enforced):** `happy-dom`, `jsdom`, `react-dom/server`, `react-dom/client`, and `@testing-library/react` are banned in tests and stories.
- **Visual craft & drag feel:** follow `docs/refactor/admin.md` §6 (1-page 6-state AC → FSD build → separate-session browser 3-pass audit with `chrome-devtools-mcp`, `break-ui`, `web-design-guidelines`, `emil-design-eng` → owner `agentation` pin review) instead of writing brittle pointer-drag or `setTimeout` test scripts.
- **Before handoff:** `pnpm lint && pnpm --filter @monti-cms/ui typecheck && pnpm --filter @monti-cms/ui build && pnpm --filter @monti-cms/admin typecheck && pnpm --filter @monti-cms/admin test && pnpm --filter @monti-cms/admin build && pnpm test:stories`.
