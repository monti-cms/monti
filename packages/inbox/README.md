# `@monti-cms/inbox`

Personal scrapbooking and archiving plugin for Monti.

Registers the dedicated PostgreSQL `inbox` schema migration (`0001-initial`), automatic `onEvent` entry-link cleanup, and eight standard Monti operations (`inbox.list`, `inbox.get`, `inbox.tags`, `inbox.create`, `inbox.update`, `inbox.delete`, `inbox.promote`, `inbox.fetchLink`). Once registered, `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.transaction`, `monti.dryRun`, and `monti.spec()` expose the same operations automatically.

## Usage

### 1. Register the plugin

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { inbox } from "@monti-cms/inbox";

const config = {
	name: "My Blog",
	plugins: [
		inbox({
			onError(error, event) {
				console.error("Failed to clean up inbox entry links", event.operation, error);
			},
		}),
	],
};

await migrateMonti({ db, schema, config });
const monti = startMonti({ db, schema, config, schemaFile, configFile });
```

### 2. Collect, search, link, and promote scraps

```ts
import { inboxOf } from "@monti-cms/inbox";

const items = inboxOf(monti);

// Fetch Open Graph / HTML <head> preview metadata safely (SSRF-guarded)
const link = await items.fetchLink({ url: "https://example.com/article" });

// Save a scrap (title, link, or Doc body — at least one required)
const saved = await items.create({
	title: link.title ?? "Reading note",
	link,
	tags: ["research", "architecture"],
});

// List and filter scraps
const { items: openItems, total } = await items.list({ status: "inbox", tag: "research" });
const detail = await items.get({ id: saved.id });
const tagCounts = await items.tags({ status: "inbox" });

// Update a single scrap (with optimistic concurrency check) or bulk-archive
await items.update({
	id: saved.id,
	tags: ["research"],
	expected_updated_at: detail.updated_at.toISOString(),
});
// Pin a scrap so it is listed first (archiving or promoting it unpins it)
await items.update({ id: saved.id, pinned: true });
await items.update({ ids: [saved.id], status: "archived" });

// Link it to an entry and record that the entry already uses it; omit `used` to keep the stored mark
await items.update({ id: saved.id, entries: [{ collection: "posts", entry_id: postId, used: true }] });

// Preview or execute promotion of 1..50 scraps into a new draft entry
const preview = await monti.dryRun((tx) =>
	inboxOf(tx).promote({ ids: [saved.id], collection: "posts", locale: "ko" }),
);
const { entry, warnings } = await items.promote({
	ids: [saved.id],
	collection: "posts",
	locale: "ko",
});

// Delete one or many scraps permanently
await items.delete({ ids: [saved.id] });
```

### 3. Mount the Admin UI plugin

```tsx
import "@monti-cms/admin/styles.css";
import "@monti-cms/inbox/admin.css";
import { MontiAdmin } from "@monti-cms/admin";
import inboxAdmin, { createInboxAdminPlugin } from "@monti-cms/inbox/admin";

// Default media folder ("inbox")
<MontiAdmin baseUrl="/api/monti" plugins={[inboxAdmin]} />;

// Or customize the root media folder for inbox uploads
<MontiAdmin baseUrl="/api/monti" plugins={[createInboxAdminPlugin({ mediaFolder: "scraps" })]} />;
```

Run the standalone in-memory preview (`http://localhost:5176`) during development:

```bash
pnpm --filter @monti-cms/inbox dev
```

## Behavior

- **Lightweight scraps (`inbox.items`, `inbox.item_entries`)**: Scraps do not require `slug`, `locale`, or publication state. Body content uses Monti's core `Doc` format and synchronizes media references via `media_uses` (`source_kind: "inbox"`).
- **Pinning (`pinned`, `pinned_at`)**: Pinned scraps come first in `inbox.list`, most recently pinned first, whatever the `sort`. Archiving (single, bulk, or through promotion) unpins a scrap, and pinning an archived one is rejected with `BAD_REQUEST`.
- **Used marks (`entries[].used`, `used_at`)**: Each entry link records when the scrap was used in that entry, independently of its other links. `used: true` keeps the first timestamp, `used: false` clears it, and omitting it leaves the stored mark untouched. The link itself stays either way, and `updated_at` only advances when a mark really changes.
- **Automatic cleanup**: Permanently deleting entries or folders (`trash.delete`) or dropping a collection (`schema.update`) removes stale rows in `inbox.item_entries` via `onEvent` while leaving the scraps themselves intact. Moving entries to trash (`trash.move`) keeps links until permanent deletion.
- **Safe draft promotion (`inbox.promote`)**: Merges 1–50 scraps in caller order into a new draft via `ctx.core.entries.create`, reissues block IDs, remaps footnote IDs per scrap, skips the separate link paragraph when the scrap's body already links to the same URL, strips inactive media references (`dropped_reference`), and skips incompatible custom blocks per scrap (`incompatible_body`, keeping those scraps unarchived).
- **SSRF-guarded link preview (`inbox.fetchLink`)**: Validates DNS answers and pins every HTTP/HTTPS hop (up to 3 redirects) to verified public IPs while preserving original `Host` and TLS SNI/certificate verification, enforces a single cumulative timeout and post-decompression size cap, and parses `<head>` metadata only.

## API

- `inbox(options?)`: Core server plugin (`name: "@monti-cms/inbox"`).
- `inboxOf(monti | tx)`: Type-safe accessor exposing all 8 operations on `Monti`, 7 inside `monti.transaction` (without `fetchLink`), and 4 write operations inside `monti.dryRun` (`create`, `update`, `delete`, `promote`).
- `@monti-cms/inbox/admin`: Default `inboxAdmin` plugin and `createInboxAdminPlugin({ mediaFolder? })` factory registering the sidebar `Inbox` page (masonry/list view with `Pinned` and `Others` groups, omni-bar capture, compact link cards, fixed-height two-zone detail modal with previous/next navigation, multi-select bulk bar, and a draft tray that gathers scraps while you read and turns them into one draft), editor status-bar `References` panel (linked scraps to insert, read, or mark as used, with a collapsible `Used` section; inserting one marks it as used; on an unsaved new entry the links are kept in the browser, written on the first save, and dropped if you leave without saving), `Inbox` slash command, and Media `Used in` resolver. Import `@monti-cms/inbox/admin.css` alongside `@monti-cms/admin/styles.css`.
