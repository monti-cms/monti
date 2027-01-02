# Monti

English | [한국어](README.ko.md)

A CMS for developer blogs.

The name is short for Montaigne. In Italian, "monti" also means "mountains".

## Status: being rebuilt

Monti is being rebuilt. The previous packages were removed; the last commit with them is `9c69629f`. The core (`packages/core`) is rewritten
first, from [`docs/refactor/core.md`](docs/refactor/core.md); the other packages follow, each from its own document in
[`docs/refactor`](docs/refactor). This README describes the current development workspace.

- The design is in [`docs/refactor`](docs/refactor): `core.md` first, then one document for each package that follows.
- The screens it is built against are the reference stories (`Screens/Reference`) in the design system's Storybook.

## Packages

| Package | What it is |
|---|---|
| [`@monti-cms/core`](packages/core) | Operations (`defineRead`, `defineWrite`, `defineEffect`), their engine (transactions, dry runs and events), and the shared operation specification |
| [`@monti-cms/http`](packages/http) | Framework-agnostic HTTP/REST entry point, session cookie handling, and `MontiError` status mapping |
| [`@monti-cms/cli`](packages/cli) | Command-line interface (operation runner, schema migrations, file cleanup and admin plugin preparation) |
| [`@monti-cms/ui`](packages/ui) | The design system: tokens, the components the admin is built from, and the reference screens |
| [`@monti-cms/admin`](packages/admin) | The admin screens and Next.js App Router integration (`@monti-cms/admin/next`: `AdminPage`, `adminRoute`, `isDraftPreview`, cache revalidation; `withMonti` from `@monti-cms/admin/next/config`) |
| [`@monti-cms/render`](packages/render) | Document traversal and HTML/React rendering |
| [`@monti-cms/transfer`](packages/transfer) | Export and import bundles over public core operations |
| [`@monti-cms/revisions`](packages/revisions) | Entry revision history, diff, and restore |
| [`@monti-cms/inbox`](packages/inbox) | Personal scrapbooking and archiving |
| [`@monti-cms/ai`](packages/ai) | The assistant: it runs a model over the site's operations and hands back proposals to review |
| [`@monti-cms/storage-s3`](packages/storage-s3) | Media files in S3 and what speaks its API (Cloudflare R2, MinIO): files go straight from the browser to the bucket |
| [`@monti-cms/seo`](packages/seo) | SEO: a field preset for the schema, `seoOf` and `pageMetadata` for the site's pages, and a live preview in the editor |
| [`@monti-cms/mdx`](packages/mdx) | Markdown/MDX conversion, `.mdx` export and import, and a "View as MDX" screen in the editor |
| [`@monti-cms/blocks`](packages/blocks) | Data contracts for extra blocks (callout, tabs, columns, collapsible, code explorer, math, Mermaid, chart) and marks (tooltip, text colour) |

[`examples/blog`](examples/blog) is a complete Next.js blog with Monti mounted on it via `@monti-cms/admin/next`.

## Getting started

The packages in this development branch are private workspace packages. Start from source with Node.js 24, pnpm 10.14.0 and PostgreSQL:

```sh
git clone --branch dev https://github.com/monti-cms/monti.git
cd monti
pnpm install --frozen-lockfile
cd examples/blog
```

Follow [the example blog's setup](examples/blog/README.md#run-it) to configure the database, run the site and publish the first post. The
example uses explicit `monti.config.ts`, `monti.schema.ts`, SQL migrations and Next.js routes; these are regular project files you can inspect
and edit. The example's admin uses Tailwind CSS v4, configured in the example.

The [CLI](packages/cli/README.md) runs from the project directory. It reads the environment first, then `.env.local`, then `.env`. Use
`pnpm exec monti --help` inside `examples/blog` to see available commands, and `pnpm exec monti spec` to inspect the operations.

## Development

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm lint                # lint (fix with pnpm lint:fix)
pnpm typecheck           # type check the workspace packages
pnpm --filter @monti-cms/admin exec playwright install --only-shell chromium
TEST_DATABASE_URL=postgres://localhost/postgres pnpm test
pnpm --filter @monti-cms/ui storybook
```

Use a separate PostgreSQL test server and adjust `TEST_DATABASE_URL` to its actual address. The role must be able to create and drop the
temporary test databases. The CI workflow also installs Chromium system dependencies on Linux. UI browser tests use `pnpm test:stories`. To build the live blog, follow
the example's instructions, including its database migrations.

On commit, the code check (lint-staged), dependency rules and the commit message check (commitlint) run automatically. Write commit messages
in English as `type(scope): subject` (for example `feat(core): add thing`); the scopes are in `commitlint.config.mjs`.

## Media storage

Set a `StorageAdapter` on `storage` in the site's `monti.config.ts`. The [example blog](examples/blog/lib/files/storage.ts) provides its own
local-folder adapter, with [a media route](examples/blog/app/media/%5Bkey%5D/route.ts) to serve and accept files. These are example files, not
a built-in core storage adapter.

For S3 or compatible object storage (Cloudflare R2, MinIO), see [`@monti-cms/storage-s3`](packages/storage-s3): its `s3Storage()` adapter
lets files go straight from the browser to the bucket. Configure it explicitly in the site's config. Without `storage`, the site can run but
cannot upload media.

## License

[MIT](LICENSE)
