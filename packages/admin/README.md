# `@monti-cms/admin`

Monti's admin screens, built with `@monti-cms/ui` and connected to a site's HTTP API (`@monti-cms/http`). Every value a screen receives has a type taken from `@monti-cms/core` (`src/data/types.ts`: `Entry`, `MediaDetail`, `TrashItem`, `ApiKey`, ... extracted from core's `Monti`, never copied), so a change in core shows up as a compile error in the screens and the demo fixtures.

```sh
pnpm --filter @monti-cms/admin dev               # demo app on fixture data, no server: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # stories, light and dark
pnpm --filter @monti-cms/admin test
```

A site mounts `<MontiAdmin />` (from `@monti-cms/admin`) with `@monti-cms/admin/styles.css`; `@monti-cms/admin/screen-mode` gives the script that sets the screen mode before the first paint.

## Connecting to a server

`<MontiAdmin />` talks to the HTTP API at `/api` unless told otherwise, and sends files to the issued upload address with `PUT`.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import "@monti-cms/admin/styles.css";

export const Admin = () => <MontiAdmin baseUrl="/cms/api" />;
```

| Prop | Default | |
|---|---|---|
| `baseUrl` | `"/api"` | Address of the API. No `?` or `#` |
| `credentials` | `"same-origin"` | Cookie policy of every request |
| `headers` | none | Headers for every request, or a function (also async) that makes them |
| `fetch` | the browser's `fetch` | Replaces how requests are sent |
| `transport` | `putFile` | Replaces how file bytes are sent to the upload address |
| `plugins` | none | Screen plugins (`defineAdminPlugin`) |

A new `fetch`, `headers`, `transport` or `plugins` applies from the next request without signing in again or resetting the screen. A new `baseUrl` or `credentials` is another server: the admin drops the old screens and cache and checks the session again.

`createHttpAdminClient(options)` gives the same client outside the screens. It rejects with `AdminClientError` and never puts the raw text of an unexpected error in the message. A call stopped by its `AbortSignal` rejects with the original abort reason instead, not wrapped in `AdminClientError`.

The demo app (`pnpm dev`) and the catalog stories run on fixtures in memory instead (`MontiAdminDemo`). `?api=<path>` connects the demo app to a server on the same origin; any other value is ignored.

## Layout

- `src/app/`: the hash router (`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`; search values checked with zod, wrong values dropped), the minimal React Query `AdminFrame` sidebar shell, and `MontiAdmin`, which wires the HTTP client, the query cache, language and tooltips. `MontiAdminDemo` wires the in-memory client instead (`?scenario=`, `?delay=<ms>`, `?signedOut=1`, `?dev=0`); the public entry never reaches it or the fixtures (`public-entry-no-demo-code` in `.dependency-cruiser.cjs`).
- `src/pages/`: screen slices built fresh one by one after owner approval of `docs/acceptance/admin/pages/<name>.md` (legacy `src/screens/` has been removed).
- `src/fixtures/`: demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app) and helpers (`query.ts`, `docs.ts`).
- `src/shared/`: domain-free layer 0. `api/` holds the async `AdminClient` contract (derived from core's `Monti`), the HTTP adapter (`createHttpAdminClient`), the file transport (`putFile`), the in-memory fixture client (`createMemoryClient` with `scenario`, `delayMs`, `failOn`), and `AdminClientProvider`. `i18n/` holds Korean and English strings, formatters (`format.ts`, `localeName`), and core error codes as messages. `settings/` keeps personal UI preferences in `localStorage` under `monti.admin.`, validated on read and write. `ui/` holds `ReadingDoc` (rendered by `@monti-cms/render` with the reading typography).
- `src/entities/`: layer 1 domain slices (`entry`, `folder`, `media`, `plugin`, `schema`, `session`, `trash`). `model/` is pure TypeScript (entry title/status/publish checks, block tree edits, folder trees, media uses); `api/` holds the `@tanstack/react-query` keys and `queryOptions`.

## Acceptance conditions

`docs/acceptance/admin/` maps 1:1 to `packages/admin/src/` FSD slices (`agent-guard/fence.mjs`). Each fenced slice enforces `[unit]` (`*.test.ts`) and `[story]` (`*.stories.tsx`) 1:1 matching with zero suppressions.
