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
| `blocks` | none | The site's custom block definitions, the same list as `blocks` in `monti.config.ts` |
| `marks` | none | The site's custom mark definitions, the same list as `marks` in `monti.config.ts` |
| `components` | none | The components that draw them, the same map as `components` of `<MontiDoc />` |
| `editorComponents` | none | Block components for the editor body only, used there instead of `components` |
| `editorMarks` | none | The icon, name and attribute editor of each custom mark |
| `codeEditor` | none | The editor of code blocks, used instead of the built-in one |

A new `fetch`, `headers`, `transport`, `plugins`, `blocks`, `marks`, `components`, `editorComponents`, `editorMarks` or `codeEditor` applies from the next request without signing in again or resetting the screen. A new `baseUrl`, `basePath` or `credentials` isolates the previous session and router: the admin drops the old screens and cache and checks the session again.

`createHttpAdminClient(options)` gives the same client outside the screens. It rejects with `AdminClientError` and never puts the raw text of an unexpected error in the message. A call stopped by its `AbortSignal` rejects with the original abort reason instead, not wrapped in `AdminClientError`.

### Custom blocks

Pass the site's own `blocks`, `marks` and `components` and the editor draws custom blocks with the blog's components:

```tsx
<MontiAdmin blocks={blocks} marks={marks} components={components} />
```

- Registered blocks are in the `/` menu, and their attributes are edited in a form made from the Zod `attrs` schema. A block whose `holds` is `"blocks"` or `"text"` is written in place, inside the component.
- A component must always render `children`: while it does not (`{open && children}`), there is nowhere to write. Hide them with CSS or `<details>` instead.
- A component that throws, or returns a promise, is replaced by a plain card, and its content stays editable.
- The components bring only their markup. Load their CSS on the admin page too.
- Reading views (previews, comparisons, plugin views with `ReadingDoc`) use the same components, except for images, files, links and tables, which stay the admin's.
- Adding or removing a block or a mark, or changing a block's `holds` or `children`, reopens the open editor with the unsaved text kept and the undo history cleared.

Registered `marks` are icon buttons at the end of the formatting bar, with their name in a tooltip. Those that do not fit are under `More`, as icon and name. A mark without attributes toggles; one with attributes opens a form made from its Zod schema, a single line when the only attribute is a string. With the caret inside a mark that has attributes, a card shows its name and values, and edits or removes that mark in place (on a link, the link card comes first). The card of a mark that has neither a form nor an `Editor` can only remove it. A mark with a required attribute the form cannot edit (a nested object, a list) has no button unless it has an `Editor` (below), but one already in the text is kept. A mark whose component is missing, throws or returns a promise shows its text only.

Without settings a mark has a highlighter icon and its `type` as the name. `editorMarks` changes either one, per mark:

```tsx
import type { EditorMarkConfigsFor } from "@monti-cms/admin";
import { Palette } from "lucide-react";

export const editorMarks: EditorMarkConfigsFor<typeof marks> = {
	color: { icon: Palette, label: "Text color" },
};
```

`icon` is a [Lucide](https://lucide.dev) icon component; add `lucide-react` to the site to import one. `EditorMarkConfigsFor` accepts only your mark names when `marks` keeps its literal `type`s (`as const satisfies readonly MarkDefinition[]`).

`Editor` replaces the form, in the formatting bar and in the card. A mark without `attrs` toggles even if it has one:

```tsx
export const editorMarks: EditorMarkConfigsFor<typeof marks> = {
	color: {
		icon: Palette,
		label: "Text color",
		Editor: ({ attrs, apply, remove, close }) => (
			<div>
				{(["red", "yellow"] as const).map((color) => (
					<button key={color} type="button" aria-pressed={attrs.color === color} onClick={() => apply({ color })}>
						{color}
					</button>
				))}
				<button type="button" onClick={remove}>Remove</button>
				<button type="button" onClick={close}>Done</button>
			</div>
		),
	},
};
```

| Prop (`EditorMarkEditorProps`) | |
|---|---|
| `type`, `attrs` | The mark and its attributes. Before the mark is applied, required attributes are blank, and nested objects and lists are missing. A stored attribute that does not match the schema is missing too. So every attribute is typed as optional (`Partial`): check it before use, as in `attrs.target?.id` |
| `active` | Whether all of the text being edited has the mark |
| `apply(patch, options?)` | Applies the mark, or changes only the attributes in `patch` (`undefined` removes one). Returns `false` and changes nothing when any piece of the text would not match the schema. The window stays open, and each call is one undo step.<br>With `{ removeEmpty: true }` and a `patch` that only clears (every value `undefined`), the mark also comes off the pieces that no longer match the schema and have none of its attributes left; attributes outside the schema do not count |
| `remove()` | Removes the mark and closes the window |
| `close()` | Closes the window and returns to the text |

From the moment the window closes, these functions do nothing and `apply` returns `false`. An `Editor` that throws or returns a promise is replaced by the form, or by a short notice when no form can be made.

`scope` says where a mark can be put: `"prose"` (the default), `"code"` for text in code blocks only, or `"both"`. The formatting bar leaves out marks for code only; the `codeEditor` below puts them on.

### Editing a block in place (`editorComponents`)

To edit attributes or children in the body itself, give a block its own editor component. Reading views never use it.

```tsx
import type { EditorBlockComponentsFor } from "@monti-cms/admin";

export const editorComponents: EditorBlockComponentsFor<typeof blocks> = {
	callout: ({ attrs, children, readOnly, setAttrs }) => (
		<aside data-tone={attrs.tone}>
			{readOnly ? null : (
				<select
					value={attrs.tone}
					onChange={(event) => setAttrs({ tone: event.target.value as typeof attrs.tone })}
				>
					<option>info</option>
					<option>warning</option>
				</select>
			)}
			{children}
		</aside>
	),
	tabs: ({ children, addChild }) => (
		<section>
			{children}
			{addChild ? <button type="button" onClick={() => addChild()}>+ Tab</button> : null}
		</section>
	),
};
```

It gets the props of a blog component (`attrs`, `children`, `block`, `media`, `mediaList`) and:

| Prop | |
|---|---|
| `setAttrs(patch)` | Changes only the attributes in `patch` (`undefined` removes one). Returns `false` and changes nothing when the result does not match the schema, or when read-only |
| `childAt` | Index of the direct child that holds the caret or the selection, or `null` |
| `focusChild?(index)` | Moves the caret and the focus into a direct child |
| `addChild?(type?, attrs?, ownPatch?)` | Adds a child at the end; without `type`, the first one that can be added. Without `attrs`, asks for required attributes first and returns `true`; with `attrs` (custom blocks and the built-in `codeBlock`), adds it at once without asking. Returns `false` when nothing can be added, such as a child whose required attributes the form cannot ask for and `attrs` is missing, or one past the nesting limit. Absent when the definition has no `children` |
| `setChildAttrs?(index, patch, ownPatch?)` | Changes the attributes of a direct child, as `setAttrs` does. Custom blocks and the built-in `codeBlock` (`language`, `title` and any other JSON value) |
| `removeChild?(index, ownPatch?)` | Deletes a direct child |
| `remove()` | Deletes the block |
| `selectOuter?()` | Selects the custom block around this one. Absent when there is none, or when read-only |
| `readOnly`, `selected` | Whether the body is read-only (the published view), and whether this block is selected |

`ownPatch` changes the attributes of this block in the same step, such as the default tab when its name changes. Each of these calls checks the child and the block, is one undo step, and returns `false` and changes nothing when either does not match its schema or the index is out of range. `focusChild`, `setChildAttrs` and `removeChild` are given to blocks that hold blocks.

The body redraws after the event, so give a text input its own state and call `setAttrs` from there (or on blur). Otherwise the caret jumps to the end while typing.

In the published view (`readOnly`), hide the controls that write, as above. There `setAttrs` and `remove` do nothing, `childAt` is `null`, and the other functions are absent.

The editor's own attribute form and delete button stay available next to it. Its `+ Add` button does not: a block with `children` needs a button of its own that calls `addChild`. While the component cannot be drawn, the plain card brings `+ Add` back. The rules for `children` and for components that throw or return a promise are the same as above.

### Editing code blocks (`codeEditor`)

`codeEditor` replaces the built-in code block editor, in the draft and in the published view. [`@monti-cms/blocks`](../blocks) has a ready-made one. To write your own, render `children` once; it is where the code is typed:

```tsx
import type { EditorCodeBlockConfig } from "@monti-cms/admin";

export const codeEditor: EditorCodeBlockConfig = {
	Editor: ({ block, readOnly, setAttrs, children }) => (
		<figure>
			{readOnly ? null : (
				<button type="button" onClick={() => setAttrs({ lineNumbers: !block.attrs?.lineNumbers })}>
					Line numbers
				</button>
			)}
			<pre>{children}</pre>
		</figure>
	),
};
```

| Prop | |
|---|---|
| `block`, `code` | The code block and its text |
| `selection`, `activeMarks` | The selected range in the code (`null` outside it) and the marks on it |
| `allowedCodeMarks` | The marks code can have here |
| `setAttrs(patch)` | Changes only the attributes in `patch` |
| `setCodeMark(type, attrs?)` | Puts a mark on the selection; `null` removes it |
| `materialize({ content, attrs })` | Replaces the text and the attributes in one undo step |
| `setDecorations(decorations, expected?)` | Colours the code without changing it. Ignored when the code or language is no longer `expected` |
| `renderMark(mark, children)` | Wraps `children` in `components[mark.type]`, for an editor that draws the code itself when read-only. Only `children` is left when the component is missing or fails |
| `parentType`, `readOnly`, `selected` | The type of the block around it, or `null`; whether the body is read-only; whether the block is selected |

The functions that write return `false` and change nothing when the value cannot be saved or the body is read-only. Two more functions sit next to `Editor`, and what they return is undone together with the edit:

- `onTextEdit({ before, from, to, inserted, attrs })`: called for each change of the code's text. Returns the attributes to change, such as line numbers that moved, or `null`.
- `onFirstMark({ block, allowedCodeMarks })`: called when a code block without marks gets its first one. Returns the `content` and `attrs` to write instead, or `null`.

An `Editor` that throws or returns a promise is replaced by the built-in one.

The demo app (`pnpm dev`) and the catalog stories run on fixtures in memory instead (`MontiAdminDemo`). `?api=<path>` connects the demo app to a server on the same origin; any other value is ignored.

## Next.js (`@monti-cms/admin/next`)

Server-side pieces for an App Router site. Needs Next.js 16.4.6 or later (`>=16.4.6`): 16.0 drops the second of the two revalidations below when both run in one request. Use them from server files only.

```tsx
// next.config.ts
import { withMonti } from "@monti-cms/admin/next/config";
export default withMonti({ /* your Next.js config */ });

// lib/monti.ts: `monti` is what `startMonti` returned
import { attachNextRevalidation } from "@monti-cms/admin/next";
attachNextRevalidation(monti);

// app/admin/api/[...path]/route.ts
import { adminRoute } from "@monti-cms/admin/next";
export const { GET, POST, PATCH, DELETE } = adminRoute(monti, { basePath: "/admin/api" });

// app/admin/layout.tsx: import "@monti-cms/admin/styles.css" here, so public pages do not get the admin's styles

// app/admin/[[...path]]/page.tsx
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
| `<AdminPage baseUrl? basePath? credentials? />` | The admin with `noindex` and the screen mode script. Mount it in `app/admin/[[...path]]/page.tsx` so direct requests to `/admin/...` render the admin while static routes like `app/admin/api/[...path]/route.ts` still match first. It does not import the stylesheet: import `@monti-cms/admin/styles.css` (a Tailwind CSS v4 source, so the site needs `@tailwindcss/postcss`) in the admin's layout only. Its plugins and custom blocks are the ones `withMonti` found (none without `withMonti`) |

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

### Plugins (`@monti-cms/admin/next/config`)

Register a plugin once, in `monti.config.ts`. `withMonti` finds which of those packages export an admin screen (`./admin`) and its styles (`./admin.css`), and connects them to `<AdminPage>` and `@monti-cms/admin/styles.css`. There is no client component, stylesheet or `transpilePackages` list to keep by hand.

`withMonti(config?, { cwd? })` takes what `next.config` may export: an object, or a function (also async). It keeps your settings and:

- writes `.monti/admin-plugins.ts` and `.monti/admin.css`. They are generated: put `.monti` in `.gitignore`. Unchanged files are not rewritten
- points `@monti-cms/admin/plugins` and `@monti-cms/admin/styles.css` at them, for Turbopack and webpack. These two names are reserved: an alias of your own for them is replaced
- adds the Monti packages and the installed plugins to `transpilePackages`, except those in `serverExternalPackages`

`cwd` (default: the working directory) is the folder with `monti.config.ts`; it must be the Next.js project folder. The config is read when Next.js starts, so restart the dev server after adding or removing a plugin. `next start` reads neither `monti.config.ts` nor `.monti`.

A plugin counts when its `name` is the npm name of an installed package whose `exports` has the exact key `./admin` (conditions `import`, `default`; patterns such as `"./*"` are not looked at) or exports `./admin.css` in a way Tailwind finds (conditions `style`, `default`; patterns such as `"./*.css"` count). `./admin` has the plugin (`defineAdminPlugin`) as its default export.

`monti prepare` ([`@monti-cms/cli`](../cli)) writes the same files without Next.js. In code, `prepareAdminPlugins({ cwd?, configFile?, outDir?, loader? })` does it and returns `{ outDir, plugins, css }`; it is also at `@monti-cms/admin/next/prepare`, whose types do not need `next`. `@monti-cms/admin/base.css` is the admin's own stylesheet, never aliased.

### Custom blocks (`monti.blocks.tsx`)

Put `monti.blocks.tsx` (or `monti.blocks.ts`; `.tsx` wins when both exist) next to `monti.config.ts`, and `withMonti` passes it to `<AdminPage>`. The page itself does not change.

```tsx
// monti.blocks.tsx
export const blocks = [callout];
export const marks = [color];
export const components = { callout: Callout, color: Color };
export const editorComponents = { callout: CalloutEditor };
export const editorMarks = { color: { icon: Palette, label: "Text color" } };
```

The ready-made blocks of [`@monti-cms/blocks`](../blocks) take two lines. The site's own pages import `components` from `@monti-cms/blocks/react` instead:

```tsx
// monti.blocks.tsx
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";
```

All six (the five above and `codeEditor`) are optional. One `export default { blocks, marks, components, editorComponents, editorMarks, codeEditor }` works too; a named export wins over the same item there. With this file, `withMonti` and `monti prepare` also write `.monti/admin-blocks.ts`, `withMonti` points the reserved name `@monti-cms/admin/blocks` at it and adds `@monti-cms/blocks` to `transpilePackages`, and `prepareAdminPlugins` returns the file's name as `blocks`. Without it none of this happens, and a generated file left from before is deleted. Restart the dev server after adding or deleting the file. A symbolic link to a file outside the project is refused.

### Wiring by hand

To wire plugins by hand instead, for a plugin that is not a package or one that takes options, use a client component and give it as `children` (a server component cannot pass functions). It replaces the default app, so list every plugin there, and pass the custom blocks too:

```tsx
// app/admin/admin.tsx
"use client";
import { MontiAdmin } from "@monti-cms/admin";
export const Admin = () => <MontiAdmin baseUrl="/admin/api" basePath="/admin" plugins={plugins} />;

// app/admin/[[...path]]/page.tsx
<AdminPage><Admin /></AdminPage>
```

A plugin screen gets `api` (and `search` on sidebar pages, the current query string). It links to another admin screen with `api.href("/tools/keys")` and moves there with `api.navigate("/tools/keys", { replace? })`. Both take the screen's path without `basePath`. An address outside the admin becomes the admin's first screen in `href`, and `navigate` ignores it.

Plugins can also reuse the host's editor, upload transport, leave guard, and media usage list:

- `ReadingDoc` (`{ doc, media?, compact?, … }`): the read-only body with the admin's reading typography; `compact` fits narrow panels (288–340px) with 14px text and Korean words kept whole.
- `DocEditor` (`{ doc, readOnly?, onChange?, uploadFolderId? }`): the same rich-text editor with `MediaWorkspace` and media picker included; `uploadFolderId` accepts a folder ID or async resolver for pasted/dropped files.
- `api.uploadMedia(file, { folderId?, onProgress?, signal? })`: uploads through the host's `UploadTransport`, registers the media item, and invalidates `["media"]` queries.
- `useUnsavedGuard(dirty)`: blocks route navigation and browser unload with the host's confirmation dialog while `dirty` is `true`, and exposes `confirmDiscard()` for in-page checks. If a save finishes while the dialog is open and nothing is left unsaved, the dialog closes and the move goes on.
- `AdminPlugin.mediaUses`: resolves plugin `media_uses` rows (`source_kind` other than `"entry"` / `"template"`) in the Media Library detail panel with titles and safe admin links.
- `AdminPlugin.onEntryCreated(api, { collection, entryId, editorSessionId })`: runs once when an editor's first save creates the entry, even if the person already left the screen. Keep what belongs to an unsaved entry (`context.entryId === "new"`) under `context.editorSessionId`, then write it to the new entry here. The session id stays the same through the first save and is never reused, so an abandoned new entry can't leak into the next one.
- `AdminPlugin.onEditorSessionEnd(api, { editorSessionId })`: runs once after the person leaves an editor and the saves it had already sent are done. No `onEntryCreated` comes for that session id afterwards, so drop what you kept under it here.
- `api.insertBodyBlocks(blocks, { editorSessionId? })`: inserts blocks at the cursor of the open draft. If you insert after waiting for a server response, pass the `context.editorSessionId` from before the wait: when another entry is open by then, nothing is inserted and it returns `false`.

## Layout

- `src/app/`: the router under `basePath` (`/c/:collection?folder&q&page`, `/c/:collection/:id?locale&template`, `/media?folder&file`, `/trash`, `/tools/:tab`, `/settings/:tab`, `/sign-in`; search values checked with zod, wrong values dropped), the minimal React Query `AdminFrame` sidebar shell, and `MontiAdmin`, which wires the HTTP client, the query cache, language and tooltips. `MontiAdminDemo` wires the in-memory client and hash addresses (`#/c/posts`) instead (`?scenario=`, `?delay=<ms>`, `?signedOut=1`, `?dev=0`); the public entry never reaches it or the fixtures (`public-entry-no-demo-code` in `.dependency-cruiser.cjs`).
- `src/pages/`: screen slices built fresh one by one after owner approval of `docs/acceptance/admin/pages/<name>.md` (legacy `src/screens/` has been removed).
- `src/fixtures/`: demo data per scenario (`default`, `extreme`, `empty`; `?scenario=` in the demo app) and helpers (`query.ts`, `docs.ts`).
- `src/shared/`: domain-free layer 0. `api/` holds the async `AdminClient` contract (derived from core's `Monti`), the HTTP adapter (`createHttpAdminClient`), the file transport (`putFile`), the in-memory fixture client (`createMemoryClient` with `scenario`, `delayMs`, `failOn`), and `AdminClientProvider`. `i18n/` holds Korean and English strings, formatters (`format.ts`, `localeName`), and core error codes as messages. `settings/` keeps personal UI preferences in `localStorage` under `monti.admin.`, validated on read and write. `ui/` holds `ReadingDoc` (rendered by `@monti-cms/render` with the reading typography).
- `src/entities/`: layer 1 domain slices (`entry`, `field`, `folder`, `media`, `plugin`, `schema`, `session`, `trash`). `model/` is pure TypeScript (entry title/status/publish checks, block tree edits, folder trees, media uses); `api/` holds the `@tanstack/react-query` keys and `queryOptions`.

## Acceptance conditions

`docs/acceptance/admin/` maps 1:1 to `packages/admin/src/` FSD slices (`agent-guard/fence.mjs`). Each fenced slice enforces `[unit]` (`*.test.ts`) and `[story]` (`*.stories.tsx`) 1:1 matching with zero suppressions.
