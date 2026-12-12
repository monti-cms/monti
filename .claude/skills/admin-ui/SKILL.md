---
name: admin-ui
description: Rules for building or changing Monti admin UI (packages/shared-ui, packages/ui, packages/admin). Load before writing, reviewing, or delegating any Monti admin component, style, story, or screen.
---

# Building Monti Admin UI

Monti's admin UI is built in three strict layers:

1. **`packages/shared-ui` (`@monti-cms/shared-ui`)** — Locked design tokens (`tokens/base.json`, `tokens/semantic.json`, `tokens/tokens.json`), Base UI primitives (`Button`, `Input`, `Select`, `Switch`, `Checkbox`, `Menu`, `Popover`, `Tabs`, `Table`, `Card`, `Chip`, `SegmentedControl`, `Field`, `SecretInput`, `Textarea`), and Monti brand motion (`MontiLogo`, `MontiEyes`, `MontiMotion`, `ThinkingIndicator`).
2. **`packages/ui` (`@monti-cms/ui`)** — Composed admin parts (`Sidebar`, `FloatingPanel`, `EditorTopbar`, `AiChatPanel`, `ChatInput`, `ChatThread`, `ToolApprovalCard`, `InlineDiff`, `MontiLauncher`, `MontiPet`, `LocaleBadge`, `BulkActionBar`, `EmptyState`, `Banner`, `Dialog`, `ConfirmDialog`, `Toast`, `SearchInput`, `ToggleButton`, `Tooltip`).
3. **`packages/admin` (`@monti-cms/admin`)** — Screens, routes, i18n (`src/i18n/ko.ts`, `src/i18n/en.ts`), and browser `localStorage` preferences (`src/settings/prefs.ts`).

## Hard Rules

- **Design tokens are locked.** Never add or invent tokens in `packages/shared-ui/tokens/` without explicit owner approval. Style strictly with existing semantic token utilities (`bg-surface-0/1/2`, `bg-primary`, `bg-primary-soft`, `bg-field`, `bg-hover`, `bg-selected`, `text-ink`, `text-label`, `text-muted`, `border-border`, `border-divider`). Never use raw Tailwind palettes (`bg-gray-100`, `text-red-500`, `text-sm`, `#hex`).
- **No external `className` or `style` props** on public exports of `packages/shared-ui` and `packages/ui`. Expose semantic props instead.
- **No custom CSS** in `packages/ui` or `packages/admin`. Represent states with `data-*` attributes and Tailwind variants.
- **Package boundaries (`depcruise`).** `packages/admin` composes `@monti-cms/shared-ui` and `@monti-cms/ui`; never import `@base-ui/react` directly in `packages/admin`.
- **No duplicated code (`jscpd` 0% in `packages/admin`), no unused exports (`knip`), no Biome issues.** Extract shared helpers instead of copying blocks across screens or stories.
- **Language rules.** UI copy, docs, code comments, and test titles are written in Korean (update `ko.ts` and `en.ts` together). Commit messages and PR titles are English Conventional Commits (`type(scope): subject`).
- **Respect intentional exclusions (`docs/refactor/admin.md`).** Do NOT rebuild:
  - Activity Log or 30-day snapshot time machine
  - Separate persistent AI Proposals inbox (approvals live inside chat + editor margin)
  - Editable collection schema in Settings (`monti.schema.ts` owns schema → read-only)
  - Media `alt` text or AI image description generation (belongs in entries)
  - Server-generated API keys (admins paste external provider keys)
  - Left sidebar inside the Entry Editor

## UI & Accessibility Essentials

- Every icon-only button has an `aria-label`; every input has a `<Field label>` or `aria-label`.
- Every interactive control has a visible `:focus-visible` indicator (never bare `outline-none` without a replacement).
- Use `<button type="button">` for actions (never clickable `<div>`/`<span>` without keyboard handling).
- Korean IME guard: any Enter / `/` key handler must ignore `event.nativeEvent.isComposing || event.keyCode === 229`.
- Destructive actions (deleting published/changed entries, deleting in-use media, permanent trash deletion, structural language/URL changes) require confirmation or an undo window.
- Keep `Table` fixed-width proportional (`overflow-x-clip` so `sticky` headers work without horizontal scroll).
- Use `text-label` (not `text-muted`) for small metadata, timestamps, and status captions to maintain crisp contrast.

## Verification Gate

Run all checks before handing off:

```bash
pnpm exec biome check packages/shared-ui packages/ui packages/admin
pnpm --filter @monti-cms/shared-ui tokens:check
pnpm --filter @monti-cms/shared-ui typecheck && pnpm --filter @monti-cms/shared-ui test && pnpm --filter @monti-cms/shared-ui lint:unused && pnpm --filter @monti-cms/shared-ui lint:deps
pnpm --filter @monti-cms/ui typecheck && pnpm --filter @monti-cms/ui test && pnpm --filter @monti-cms/ui build
pnpm --filter @monti-cms/admin typecheck && pnpm --filter @monti-cms/admin test && pnpm --filter @monti-cms/admin build && pnpm --filter @monti-cms/admin lint:deps && pnpm --filter @monti-cms/admin lint:unused && pnpm --filter @monti-cms/admin lint:dup
```
