# `@monti-cms/admin`

Monti's admin screens, drawn with `@monti-cms/shared-ui` and fed plain fixture data. Every value a screen receives has a type taken from `@monti-cms/core` (`src/data/types.ts`: `Entry`, `MediaDetail`, `TrashItem`, `ApiKey`, ... extracted from core's `Monti`, never copied), so a change in core shows up as a compile error in the fixtures and the screens.

```sh
pnpm --filter @monti-cms/admin dev               # the demo app: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # screen stories, light and dark
pnpm --filter @monti-cms/admin test
```

A site mounts `<MontiAdmin />` (from `@monti-cms/admin`) with `@monti-cms/admin/styles.css`; `@monti-cms/admin/screen-mode` gives the script that sets the screen mode before the first paint.

## Layout

- `src/app/`: the hash router (`#/c/:collection?status&locale&folder&q&in&scope&page&sort&order&date&rel`, `#/c/:collection/:id?locale`, `#/media?folder&file`, `#/trash`, `#/settings/:tab`, `#/tools/keys`, `#/sign-in`; search values checked with zod, wrong values dropped), the frame (sidebar from the fixtures, with the open collection's folders) and the demo containers (`list-demo.tsx` turns fixtures into the list's props; `demo.tsx` holds the demo copy that the list's writes change, so sidebar counts follow).
- `src/screens/<name>/view.tsx`: a view takes typed props only; a thin demo container (or a story) feeds it fixtures. Screens not drawn yet show a page header and an empty state.
- `src/fixtures/`: the demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app, the `scenario` control in stories) and small helpers (filter, search with targets, subtree folders, sort, one page, counts).
- `src/i18n/`: Korean and English strings, and core error codes (`MontiError.code`) as messages.
- `src/settings/`: personal UI preferences in `localStorage` under `monti.admin.` (admin language, screen mode, list view, list columns per collection, editor tools, recent models), checked on read and write.
- `src/format/`: dates as every screen writes them (`10. 26`, `25. 10. 26`, `2026. 11. 14 16:54`).
- `src/render/`: `ReadingDoc`, a read-only body drawn by `@monti-cms/render` with the admin's component map and reading typography from the tokens.
- `src/slots/`: places for pieces whose design comes later (assistant chat, tool approval cards, conflict compare, margin suggestions). They render nothing yet.

## Where the dummy data plugs in

| Screen | Props | Fixture |
| --- | --- | --- |
| Frame (sidebar) | `siteName`, `collections` (`name`, `label`, `count`), `trashCount` | `src/fixtures/scenarios.ts`: `siteName`, `schema.collections`, `entries` (counted by collection), `trash` |
| Sign in | `siteName`, `error`, `locked`, `pending`, `onSubmit` | `siteName`; the states are story args |
| Read-only body | `doc`, `media`, `idPrefix` | `entries[n].body`, `media` (`src/fixtures/docs.ts`) |
| Entry list (`#/c/:collection`) | `entries` (one page), `total`, `collectionTotal`, `path`, `folders`, `state` (URL), `columns`, `relationOptions`, `names`, `locales`, `folderTree`, `templates`, `onMove` / `onPublish` / `onUnpublish` / `onTrash` / `onTrashFolder` | `entries` filtered, sorted and paged by `src/fixtures/query.ts` (the place of `entries.list`), `folders` (scope = collection), `schema`, `templates`; writes change the demo copy in `src/app/demo.tsx` |
| Placeholders (entry, media, trash, settings, API keys) | `title`, `note` | `schema.collections[name].label`, `src/i18n` |

## Acceptance conditions

There is no `docs/acceptance/admin` yet, so `agent-guard/fence.mjs` does not check this package. Its tests cover the fixture helpers, the preferences, the route search values, the error messages and the read-only body.
