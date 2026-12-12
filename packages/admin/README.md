# `@monti-cms/admin`

Monti's admin screens, built with `@monti-cms/ui` and `@monti-cms/shared-ui` on typed fixture data. Every value a screen receives has a type taken from `@monti-cms/core` (`src/data/types.ts`: `Entry`, `MediaDetail`, `TrashItem`, `ApiKey`, ... extracted from core's `Monti`, never copied), so a change in core shows up as a compile error in the fixtures and the screens.

```sh
pnpm --filter @monti-cms/admin dev               # demo app: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # stories, light and dark
pnpm --filter @monti-cms/admin test
```

A site mounts `<MontiAdmin />` (from `@monti-cms/admin`) with `@monti-cms/admin/styles.css`; `@monti-cms/admin/screen-mode` gives the script that sets the screen mode before the first paint.

## Layout

- `src/app/`: the hash router (`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`; search values checked with zod, wrong values dropped), app-wide demo store (`demo.tsx`), and persistent AI dock state (`ai-context.tsx`, toggled with ⌘J / Ctrl+J).
- `src/screens/`: screen implementations (`frame.tsx`, `ai-dock.tsx`, `list.tsx`, `editor.tsx`, `editor-proposals.tsx`, `editor-settings.tsx`, `media.tsx`, `tools.tsx`, `trash.tsx`, `settings.tsx`, `sign-in.tsx`). The outer layout keeps the page workspace on the left and the persistent `Monti AI` dock on the right across route changes (hidden on sign-in). When `showPet` is on and no right panel is open, a full-body `MontiPet` sits in the bottom-right corner and opens the AI dock. The entry editor uses the full workspace without the sidebar, with inline body proposals, version switching, and an independent `글 설정` panel.
- `src/fixtures/`: demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app) and helpers (`query.ts`, `docs.ts`, `conversation.ts`).
- `src/i18n/`: Korean and English strings, date/size formatters (`format.ts`), and core error codes (`MontiError.code`) as messages.
- `src/settings/`: personal UI preferences in `localStorage` under `monti.admin.` (admin language, screen mode, list view, editor tools, recent models, Monti pet), validated on read and write.
- `src/render/`: `ReadingDoc`, rendered by `@monti-cms/render` with the admin's reading typography and optional editable paragraph override.

## Acceptance conditions

There is no `docs/acceptance/admin` yet, so `agent-guard/fence.mjs` does not check this package. Tests cover fixture queries, personal preferences, i18n messages, `ReadingDoc`, AI dock state, and full app screen smoke flows.
