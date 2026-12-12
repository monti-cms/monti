# `@monti-cms/admin`

Monti's admin screens, built with `@monti-cms/ui` on typed fixture data. Every value a screen receives has a type taken from `@monti-cms/core` (`src/data/types.ts`: `Entry`, `MediaDetail`, `TrashItem`, `ApiKey`, ... extracted from core's `Monti`, never copied), so a change in core shows up as a compile error in the fixtures and the screens.

```sh
pnpm --filter @monti-cms/admin dev               # demo app: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # stories, light and dark
pnpm --filter @monti-cms/admin test
```

A site mounts `<MontiAdmin />` (from `@monti-cms/admin`) with `@monti-cms/admin/styles.css`; `@monti-cms/admin/screen-mode` gives the script that sets the screen mode before the first paint.

## Layout

- `src/app/`: the hash router (`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`; search values checked with zod, wrong values dropped), and `MontiAdmin`, which wires the query cache, the data client (`?scenario=`, `?delay=<ms>` in the demo app), the AI dock state, language and tooltips.
- `src/screens/`: screen implementations (`frame.tsx`, `ai-dock.tsx`, `list.tsx`, `editor.tsx`, `editor-proposals.tsx`, `editor-settings.tsx`, `media.tsx`, `tools.tsx`, `trash.tsx`, `settings.tsx`, `sign-in.tsx`). The outer layout keeps the page workspace on the left and the persistent `Monti AI` dock on the right across route changes (hidden on sign-in). When `showPet` is on and no right panel is open, a full-body `MontiPet` sits in the bottom-right corner and opens the AI dock. The entry editor uses the full workspace without the sidebar, with inline body proposals, version switching, and an independent `글 설정` panel.
- `src/fixtures/`: demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app) and helpers (`query.ts`, `docs.ts`, `conversation.ts`).
- `src/shared/`: domain-free layer 0. `api/` holds the async `AdminClient` contract (derived from core's `Monti`), the in-memory fixture client (`createMemoryClient` with `scenario`, `delayMs`, `failOn`), and its provider with a temporary bridge (`useFixtures` / `useUpdateFixtures`) for the screens not yet moved to queries. `i18n/` holds Korean and English strings, formatters (`format.ts`, `localeName`), and core error codes as messages. `settings/` keeps personal UI preferences in `localStorage` under `monti.admin.`, validated on read and write. `ui/` holds `ReadingDoc` (rendered by `@monti-cms/render` with the reading typography) and `useToast`.
- `src/entities/`: layer 1 domain slices (`entry`, `folder`, `media`, `schema`, `ai`). `model/` is pure TypeScript (entry title/status/publish checks, block tree edits, folder trees, media uses, AI dock state transitions); `api/` holds the `@tanstack/react-query` keys and `queryOptions`, and the `AiDockProvider` (toggled with ⌘J / Ctrl+J).

## Acceptance conditions

There is no `docs/acceptance/admin` yet, so `agent-guard/fence.mjs` does not check this package. Tests cover fixture queries, personal preferences, i18n messages, `ReadingDoc`, AI dock state, and full app screen smoke flows.
