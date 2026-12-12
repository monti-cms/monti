# `@monti-cms/admin`

Monti's admin screens, drawn with `@monti-cms/ui` and `@monti-cms/shared-ui` and fed plain fixture data. Every value a screen receives has a type taken from `@monti-cms/core` (`src/data/types.ts`: `Entry`, `MediaDetail`, `TrashItem`, `ApiKey`, ... extracted from core's `Monti`, never copied), so a change in core shows up as a compile error in the fixtures and the screens.

```sh
pnpm --filter @monti-cms/admin dev               # the demo app: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # screen stories, light and dark
pnpm --filter @monti-cms/admin test
```

A site mounts `<MontiAdmin />` (from `@monti-cms/admin`) with `@monti-cms/admin/styles.css`; `@monti-cms/admin/screen-mode` gives the script that sets the screen mode before the first paint.

## Layout

- `src/app/`: the hash router (`#/c/:collection?status&locale&folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/settings/:tab`, `#/tools/keys`, `#/sign-in`; search values checked with zod, wrong values dropped), the frame (floating sidebar from the fixtures) and the demo containers. The outer layout is always the page workspace on the left plus, when open, the Monti AI dock on the right (`ai-context.tsx`, `ai-dock.tsx`, toggled with ⌘J / Ctrl+J). The dock sits above the routes, so its conversation stays while moving between the list, the editor and settings; the sign-in screen hides it. With the personal preference `showPet` on, a full-body Monti pet sits in the bottom-right corner while the dock is closed and opens it. Media, trash, API keys and settings change one app-wide copy of the demo data (`FixturesProvider`), so the sidebar counts and site name follow. The entry editor uses the whole workspace without the sidebar.
- `src/screens/<name>/view.tsx`: a view takes typed props only; a thin demo container (or a story) feeds it fixtures. `src/screens/page.tsx` holds what the framed screens share: the page header (title, count, actions, Monti AI), the empty state with Monti, the count filter and the toast.
- `src/fixtures/`: the demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app, the `scenario` control in stories) and small helpers (filter, title search, one page, counts).
- `src/i18n/`: Korean and English strings, and core error codes (`MontiError.code`) as messages.
- `src/settings/`: personal UI preferences in `localStorage` under `monti.admin.` (admin language, screen mode, list view, editor tools, recent models, Monti pet), checked on read and write.
- `src/render/`: `ReadingDoc`, a read-only body drawn by `@monti-cms/render` with the admin's component map and reading typography from the tokens.
- `src/slots/`: earlier placeholders that render nothing. The assistant chat, tool approvals, margin suggestion and conflict compare are now drawn by the AI dock and the entry editor; only the date column slot is still unbuilt.

## Where the dummy data plugs in

| Screen | Props | Fixture |
| --- | --- | --- |
| Frame (sidebar) | `siteName`, `collections` (`name`, `label`, `icon`, `count`, `folders`), `mediaCount`, `trashCount`, `onNavigate` | `src/fixtures/scenarios.ts`: `siteName`, `schema.collections`, `entries` (counted by collection), `folders`, `media`, `trash` |
| Sign in | `siteName`, `error`, `locked`, `pending`, `onSubmit` | `siteName`; the states are story args |
| Collection list | `title`, `total`, `query`, `status`, `statusCounts`, `path`, `folders`, `columns`, `rows`, `templates`, `moveTargets`, `range`, `page`, `pageSize`, `headerEnd` | `entries`, `folders`, `templates` (`src/app/list-route.tsx`) |
| Entry editor | `title`, `status`, `locales`, `blocks`, `preview`, `media`, `settings`, `suggestion`, `conflict`, `headerEnd` | `entries[n]`, `media`, `folders`, `people` (`src/app/editor-route.tsx`) |
| Monti AI dock | (app state) | `src/fixtures/conversation.ts` |
| Read-only body | `doc`, `media`, `idPrefix` | `entries[n].body`, `media` (`src/fixtures/docs.ts`) |
| Media | `items`, `total`, `folders`, `counts`, `folder`, `query`, `layout`, `selected`, `uses`, `toast`, `headerEnd` | `media`, `folders` (`scope: "media"`), `entries` for the uses (`src/app/media-route.tsx`) |
| Settings | `tab`, `site`, `locales`, `addable`, `collections`, `dirty`, `prefs`, `toast`, `headerEnd` | `siteName`, `siteRules`, `schema` (`src/app/settings-route.tsx`); `prefs` from `localStorage` |
| API keys | `keys`, `toast`, `headerEnd` | `keys` (`src/app/keys-route.tsx`) |
| Trash | `items`, `selected`, `toast`, `headerEnd` | `trash` (`src/app/trash-route.tsx`) |

## Acceptance conditions

There is no `docs/acceptance/admin` yet, so `agent-guard/fence.mjs` does not check this package. Its tests cover the fixture helpers, the preferences, the route search values, the messages, the read-only body, the AI dock state, the media filter and the settings change count.
