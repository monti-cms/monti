# `@monti-cms/revisions`

Publication revision history plugin for Monti: a server plugin and an admin screen (`./admin`).

Registers the dedicated PostgreSQL `revisions` schema migration (`0001-initial`), automatic `onEvent` snapshot recording & cleanup, and four standard Monti Operations (`revisions.list`, `revisions.get`, `revisions.delete`, `revisions.restore`). Once registered, `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.dryRun`, and `monti.spec()` expose the same operations automatically.

## Usage

### 1. Register the plugin

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { revisions } from "@monti-cms/revisions";

const config = {
	name: "My Blog",
	plugins: [
		revisions({
			maxPerLocale: 50,
			onError(error, event) {
				console.error("Failed to record revision", event.operation, error);
			},
		}),
	],
};

await migrateMonti({ db, schema, config });
const monti = startMonti({ db, schema, config, schemaFile, configFile });
```

### 2. List, inspect, delete, and restore revisions

```ts
import { revisionsOf } from "@monti-cms/revisions";

const rev = revisionsOf(monti);

// Wait for background onEvent recording in short-lived scripts or tests
// Read and verify the saved draft for an intentional publish; do not replace the versions on conflict.
const reviewed = await monti.entries.get({ id: postId, locale: "ko", draft: true });
await monti.entries.publish({
	id: reviewed.id,
	locale: reviewed.locale,
	expected_version: reviewed.version,
	expected_published_version: reviewed.published_version,
});
await monti.flushEvents();

const { items, total } = await rev.list({ entry_id: postId, locale: "ko" });
const detail = await rev.get({ id: items[0].id });

// Read the current draft and use the same reviewed version for preview and restore.
const currentDraft = await monti.entries.get({ id: detail.entry_id, locale: detail.locale, draft: true });
const restoreInput = { id: detail.id, expected_version: currentDraft.version };

// Preview restore inside a rolled-back transaction (with schema/reference/slug warnings)
const preview = await monti.dryRun((tx) => revisionsOf(tx).restore(restoreInput));

// Restore into the current draft only (published copy stays untouched; do not replace the version on conflict)
const { entry, revision, warnings } = await rev.restore(restoreInput);

// Delete a single revision
await rev.delete({ id: detail.id });
```

### 3. Add the history screen to the admin

Pass the default export of `@monti-cms/revisions/admin` to `<MontiAdmin />` and load its styles after the admin's.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import revisionsAdmin from "@monti-cms/revisions/admin";

export const Admin = () => <MontiAdmin plugins={[revisionsAdmin]} />;
```

```css
@import "@monti-cms/admin/styles.css";
@import "@monti-cms/revisions/admin.css";
```

In the editor of a saved entry, the `이력` button in the status bar (with the number of revisions) or `발행 이력` in the publish menu opens a full-canvas history mode: read any revision as a document, switch between inline changes against the current draft and the original, restore it into the draft, or delete it.

`pnpm --filter @monti-cms/revisions dev` runs the screen on in-memory data (`?scenario=default|extreme|empty`), without a server.

## Behavior

- **When revisions are recorded**: Every committed `entries.publish` records a sequential per-`(entry_id, locale)` snapshot (`version = 1, 2, ...`). Draft edits (`entries.update`), unpublishing (`entries.unpublish`), reference replacement (`entries.replaceReferences`), and entries published before plugin installation do not create revisions.
- **Retention (`maxPerLocale`)**: Unlimited by default. When set (`1..2_147_483_647`), older versions beyond the cap are pruned automatically while version numbers continue to increase.
- **Automatic cleanup**: Removing a locale (`entries.removeLocale`), permanently deleting entries or folders (`trash.delete`), or dropping a collection (`schema.update`) cleans up the corresponding revisions. Moving to trash (`trash.move`) and removing locales from `schema.locales` preserve history.
- **Safe restore (`revisions.restore`)**: Restores only into the active draft via `ctx.core.entries.update`. Drops fields/branches removed from the schema (`dropped_field`), clears values incompatible with the current schema (`incompatible_field`), drops trashed/deleted/mismatched references (`dropped_reference`, keeping body blocks intact without their dead `attrs.mediaId`), and preserves the current draft body/slug when the revision body is invalid/missing (`incompatible_body`, `body_unchanged`) or the slug is taken (`slug_conflict`).

## API

- `revisions(options?)`: Core server plugin (`name: "@monti-cms/revisions"`).
- `revisionsOf(monti | tx)`: Type-safe accessor for `list`, `get`, `delete`, and `restore` (`delete` and `restore` only inside `monti.dryRun`).
- `@monti-cms/revisions/admin` (default export `revisionsAdmin`) and `@monti-cms/revisions/admin.css`: Admin UI plugin and its styles. Needs the optional peers `@monti-cms/admin`, `@monti-cms/ui`, `@tanstack/react-query`, `lucide-react`, `react`, and `react-dom`.
