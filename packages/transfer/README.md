# `@monti-cms/transfer`

Content export and import plugin for Monti, plus thin file, media, and format helpers.

Registers `data.export` (`read`) and `data.import` (`write`) as standard Monti Operations via `transfer()`, so CLI (`monti data export`, `monti data import --input - --dry-run`), HTTP (`POST /api/data/export`, `POST /api/data/import?dryRun=true`), `monti.dryRun`, and `monti.spec()` work automatically through the same pipeline without direct database access.

## Usage

### 1. Register the plugin

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { transfer } from "@monti-cms/transfer";

const config = {
	name: "My Blog",
	plugins: [transfer()],
};

await migrateMonti({ db, schema, config });
const monti = await startMonti({ db, schema, config });
```

### 2. Run Operations directly (JSON bundle)

```ts
import { dataOf } from "@monti-cms/transfer";

// Entry concurrency versions are not included in the bundle; import uses fresh target DB versions.
const bundle = await dataOf(monti).export({ collections: ["posts"] });

// Preview import inside a rolled-back transaction
const preview = await monti.dryRun((tx) => dataOf(tx).import({ bundle }));

// Apply import atomically
const result = await dataOf(monti).import({ bundle });
```

Once `transfer()` is registered, `@monti-cms/cli` and `@monti-cms/http` expose the same operations automatically:

```bash
monti data export > bundle.json
jq '{ bundle: . }' bundle.json | monti data import --input - --dry-run
```

> Note: `@monti-cms/http` caps JSON request bodies at 1 MiB. Use the CLI, `importFrom`, or `collections` filtering for large full-site imports.

### 3. Directory & binary media backup (`exportTo` / `importFrom`)

```ts
import { dirSource, dirTarget, exportTo, importFrom } from "@monti-cms/transfer";

// Export content + download media binaries into a local directory
await exportTo(monti, dirTarget("./backup"), { maxMediaBytes: 25 * 1024 * 1024 });

// Preview file import without uploading media or committing DB changes
await importFrom(monti, dirSource("./backup"), { dryRun: true });

// Upload media and restore content atomically
const imported = await importFrom(monti, dirSource("./backup"));
```

## API

- `transfer()`: Core server plugin registering `data.export` (read) and `data.import` (write). Uses only `ctx.core` public operations; never exports sensitive resources (`admin`, `session`, `api_keys`, `config.storage`, `config.plugins`).
- `dataOf(monti)` / `dataOf(tx)`: Type-safe accessor for `data.export` and `data.import` (exposes `import` only on `monti.dryRun` clients).
- `exportTo(monti, target, options?)`: Exports via `data.export`, downloads media binaries (validating `http:`/`https:`, disabling redirects, enforcing `maxMediaBytes`), and writes the bundle through `format` (default: `jsonFormat`).
- `importFrom(monti, source, options?)`: Reads a bundle through `format` (default: `jsonFormat`), verifies referenced media files, uploads media via `media.startUpload` (skipped when `dryRun: true`), and imports via `data.import`.
- `jsonFormat`: Built-in `TransferFormat` storing `manifest.json`, `folders.json`, `media.json`, `templates.json`, and per-collection `entries/*.json`.
- `dirTarget(rootDir)` / `dirSource(rootDir)`: Local directory adapters that reject path traversal, symlink escapes outside `rootDir`, and pre-read `maxBytes` overflows.
- `memoryStore(initial?)`: In-memory `TransferTarget & TransferSource` adapter for tests and custom pipelines.
- `TransferFormat`: Pluggable format interface (`write` / `read`) for external formats such as `@monti-cms/mdx`.
