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
| `basePath` | `"/admin"` | Browser URL prefix for the admin screens (`"/"` mounts at the site root) |
| `credentials` | `"same-origin"` | Cookie policy of every request |
| `headers` | none | Headers for every request, or a function (also async) that makes them |
| `fetch` | the browser's `fetch` | Replaces how requests are sent |
| `transport` | `putFile` | Replaces how file bytes are sent to the upload address |
| `plugins` | none | Screen plugins (`defineAdminPlugin`) |

A new `fetch`, `headers`, `transport` or `plugins` applies from the next request without signing in again or resetting the screen. A new `baseUrl`, `basePath` or `credentials` isolates the previous session and router: the admin drops the old screens and cache and checks the session again.

`createHttpAdminClient(options)` gives the same client outside the screens. It rejects with `AdminClientError` and never puts the raw text of an unexpected error in the message. A call stopped by its `AbortSignal` rejects with the original abort reason instead, not wrapped in `AdminClientError`.

The demo app (`pnpm dev`) and the catalog stories run on fixtures in memory instead (`MontiAdminDemo`). `?api=<path>` connects the demo app to a server on the same origin; any other value is ignored.

## Next.js (`@monti-cms/admin/next`)

Server-side pieces for an App Router site. Needs Next.js 16.4.6 or later (`>=16.4.6`): 16.0 drops the second of the two revalidations below when both run in one request. Use them from server files only.

```tsx
// lib/monti.ts: `monti` is what `startMonti` returned
import { attachNextRevalidation } from "@monti-cms/admin/next";
attachNextRevalidation(monti);

// app/admin/api/[...path]/route.ts
import { adminRoute } from "@monti-cms/admin/next";
export const { GET, POST, PATCH, DELETE } = adminRoute(monti, { basePath: "/admin/api" });

// app/admin/[[...path]]/page.tsx
import "@monti-cms/admin/styles.css";
import { AdminPage } from "@monti-cms/admin/next";
export default function Page() {
	return <AdminPage baseUrl="/admin/api" basePath="/admin" />;
}

// app/layout.tsx
import { PreviewBar } from "@monti-cms/admin/next";
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body>
				{children}
				<PreviewBar apiPath="/admin/api" />
			</body>
		</html>
	);
}

// a public page
const entry = await monti.entries.get({ id, locale, draft: await isDraftPreview(monti) });
```

`suppressHydrationWarning` belongs on the root layout's `<html>`: the screen mode script of `<AdminPage>` sets `data-theme` and `color-scheme` there before hydration, and React would otherwise warn that the server's HTML differs. It covers the attributes of that one element only.

| Export | |
|---|---|
| `adminRoute(monti, { basePath?, cookie? })` | The HTTP API (`@monti-cms/http`, same options) plus two addresses: `GET <basePath>/preview?path=/posts/a` turns draft mode on for a signed-in admin and goes to `path`, and `?id=<id>&locale=<locale>` goes to the entry's address from `preview` in `monti.config.ts` (see below); `GET <basePath>/preview/exit` turns it off. Paths that leave the site and requests from other sites are refused |
| `isDraftPreview(monti, { cookieName? })` | Whether this request may see drafts: draft mode is on **and** the admin session is valid. With draft mode off it reads no cookies, so the page stays static. If `adminRoute` got a `cookie.name`, pass the same name |
| `<PreviewBar apiPath? labels? />` | The bar with the exit link, and `noindex`, while draft mode is on. `apiPath` (default `"/api"`) is where `adminRoute` is |
| `attachNextRevalidation(monti, { refresh?, settleMs?, onError? })` | Revalidates the whole site after a write visitors can see, at once and again after `settleMs` (default `2000`, `0` for once). `refresh(event)` replaces that and gets every event. Failures go to `onError` only; without it they are silent. Returns the unsubscribe function |
| `refreshSite({ settleMs? })` | The same two revalidations, called by hand |
| `<AdminPage baseUrl? basePath? credentials? />` | The admin with `noindex` and the screen mode script. Mount it in `app/admin/[[...path]]/page.tsx` so direct requests to `/admin/...` render the admin while static routes like `app/admin/api/[...path]/route.ts` still match first. It does not import the stylesheet: import `@monti-cms/admin/styles.css` (a Tailwind CSS v4 source, so the site needs `@tailwindcss/postcss`) in the admin page only |

### Preview button

`preview` in `monti.config.ts` says where each collection's drafts are on the site. The editor shows the preview button for those collections, with nothing to pass to `<MontiAdmin />`: it opens a new tab, saves the draft, then takes the tab to `<baseUrl>/preview?id=<id>&locale=<locale>`. If the draft cannot be saved, the tab closes. `adminRoute` has to serve `baseUrl`.

```ts
// monti.config.ts
export default {
	name: "My site",
	preview: {
		post: "/:locale/posts/:slug",
		memo: (entry) => (entry.slug === null ? null : `/notes/${entry.slug}`),
	},
} satisfies MontiConfig;
```

In a string, `:slug`, `:locale` and `:id` are replaced with the entry's encoded values. A function gets the draft and returns the path. A draft with no address yet (no slug, or a function that returned nothing) and a path that leaves the site are refused. The `monti` command loads this file outside Next.js, so import nothing from `next/…` here.

Plugins hold functions, which a server component cannot pass. Wire them in a client component and give it as `children`:

```tsx
// app/admin/admin.tsx
"use client";
import { MontiAdmin } from "@monti-cms/admin";
export const Admin = () => <MontiAdmin baseUrl="/admin/api" basePath="/admin" plugins={plugins} />;

// app/admin/[[...path]]/page.tsx
<AdminPage><Admin /></AdminPage>
```

A plugin screen gets `api`. It links to another admin screen with `api.href("/tools/keys")` and moves there with `api.navigate("/tools/keys", { replace? })`. Both take the screen's path without `basePath`. An address outside the admin becomes the admin's first screen in `href`, and `navigate` ignores it.

## Layout

- `src/app/`: the router under `basePath` (`/c/:collection?folder&q&page`, `/c/:collection/:id?locale&template`, `/media?folder&file`, `/trash`, `/tools/:tab`, `/settings/:tab`, `/sign-in`; search values checked with zod, wrong values dropped), the minimal React Query `AdminFrame` sidebar shell, and `MontiAdmin`, which wires the HTTP client, the query cache, language and tooltips. `MontiAdminDemo` wires the in-memory client and hash addresses (`#/c/posts`) instead (`?scenario=`, `?delay=<ms>`, `?signedOut=1`, `?dev=0`); the public entry never reaches it or the fixtures (`public-entry-no-demo-code` in `.dependency-cruiser.cjs`).
- `src/pages/`: screen slices built fresh one by one after owner approval of `docs/acceptance/admin/pages/<name>.md` (legacy `src/screens/` has been removed).
- `src/fixtures/`: demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app) and helpers (`query.ts`, `docs.ts`).
- `src/shared/`: domain-free layer 0. `api/` holds the async `AdminClient` contract (derived from core's `Monti`), the HTTP adapter (`createHttpAdminClient`), the file transport (`putFile`), the in-memory fixture client (`createMemoryClient` with `scenario`, `delayMs`, `failOn`), and `AdminClientProvider`. `i18n/` holds Korean and English strings, formatters (`format.ts`, `localeName`), and core error codes as messages. `settings/` keeps personal UI preferences in `localStorage` under `monti.admin.`, validated on read and write. `ui/` holds `ReadingDoc` (rendered by `@monti-cms/render` with the reading typography).
- `src/entities/`: layer 1 domain slices (`entry`, `folder`, `media`, `plugin`, `schema`, `session`, `trash`). `model/` is pure TypeScript (entry title/status/publish checks, block tree edits, folder trees, media uses); `api/` holds the `@tanstack/react-query` keys and `queryOptions`.

## Acceptance conditions

`docs/acceptance/admin/` maps 1:1 to `packages/admin/src/` FSD slices (`agent-guard/fence.mjs`). Each fenced slice enforces `[unit]` (`*.test.ts`) and `[story]` (`*.stories.tsx`) 1:1 matching with zero suppressions.
