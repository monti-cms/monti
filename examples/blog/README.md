# The example blog

A complete CMS site on Next.js with Monti: posts (`/posts/:slug`), notes (`/notes/:slug`) and categories (`/categories/:slug`), in Korean
with English and Japanese translations (`/en/…`, `/ja/…`). The admin is at `/admin`. It uses Node.js 24, pnpm and PostgreSQL: media files go
to a folder on this machine.

## Run it

### 1. Get the source

Install Node.js 24 and pnpm 10.14.0, and have a running PostgreSQL server with a role allowed to connect to and set up the site's database.
Clone the workspace and install from its root:

```sh
git clone --branch dev https://github.com/monti-cms/monti.git
cd monti
pnpm install --frozen-lockfile
cd examples/blog
```

If you have already followed the root README and are in `examples/blog`, skip this step. Run the remaining commands in this directory.

### 2. Configure an empty database

Create an empty database named `monti_blog`. For example, with a local PostgreSQL server and a role that can create databases:

```sh
createdb -h localhost monti_blog
cp .env.example .env.local
openssl rand -hex 32
```

Edit `.env.local`: set `DATABASE_URL` to the actual PostgreSQL connection URL (including the correct user, password and port if required),
and paste the generated random value into `MONTI_SECRET`. If you use a database provider, create the empty database there instead of running
`createdb`. If the database is missing or unreachable, create it or correct the URL before starting Monti.

### 3. Run a live-style local site with a first post

When upgrading an existing site to the entry-version storage, stop old Monti server processes, apply the new migrations, then start the new release. Do not let an older Monti binary write to the upgraded database.

First apply the checked-in migrations, create the administrator (the command asks for a password in an interactive terminal), then create a post:

```sh
pnpm db:migrate
pnpm exec monti admin create --email you@example.com
pnpm exec monti entries create --input '{"collection":"post","locale":"ko","slug":"hello","fields":{"title":"Hello Monti","summary":"First post"}}'
```

Copy the `id` and `version` from the newly created draft JSON into `POST_ID` and `DRAFT_VERSION` below. The post has no published copy yet (`published_version: null`), so pass `expected_published_version: null` explicitly. Publish before building: the build reads the database to draw the home page and post list. If the version has changed, review the latest draft instead of automatically retrying.

```sh
pnpm exec monti entries publish --input '{"id":"POST_ID","locale":"ko","expected_version":"DRAFT_VERSION","expected_published_version":null}'
pnpm build
pnpm start --hostname 127.0.0.1
```

Open [the first post](http://localhost:3000/posts/hello) (and [the home page](http://localhost:3000)) to see it. Sign in at
[the admin](http://localhost:3000/admin) with the email and password you chose to edit the site and publish more content. The structure is
locked on a live site. Create the admin before opening the site to others: until there is one, anyone who reaches the API can create it.

### 4. Develop the site

Use a different, empty database, for example `monti_blog_dev`, and set `DATABASE_URL` in `.env.local` to that database. Do not use the
live site's database. From `examples/blog`:

```sh
createdb -h localhost monti_blog_dev
# Edit DATABASE_URL in .env.local to point at monti_blog_dev.
pnpm dev --hostname 127.0.0.1
```

Wait until `http://localhost:3000/` loads successfully (the database tables must be ready), then open a second terminal in the same
`examples/blog` directory:

```sh
pnpm exec monti admin create --email you@example.com
```

The dev server keeps the database's tables in step with `monti.schema.ts`. The admin's settings write `monti.schema.ts` and the site's name
in `monti.config.ts`. Sign in at `http://localhost:3000/admin` to write and publish content.

Use separate databases for development and the live site. `pnpm dev` changes tables directly, so a migration for the same change fails on
that database. After changing the structure, run `pnpm db:generate <name>`, commit the new file in `migrations/`, and run `pnpm db:migrate`
where the site is live.

## Preview a draft

Press `미리보기` (Preview) in the admin's editor. It saves the draft and opens its page in a new tab. The site then shows drafts, only to you,
with a bar at the bottom to leave the preview. `preview` in `monti.config.ts` says where each collection's pages are. Categories open in the
list's side panel, which has no preview button: open `/admin/api/preview?path=/categories/<slug>` for those. Visitors keep seeing what is published. Publishing refreshes the cached pages.

## What is where

| File | What it is |
|---|---|
| `monti.schema.ts` | The site's structure: languages (the first is the source) and collections. Values only: the admin writes it back |
| `monti.config.ts` | How the site runs Monti: its name, the media storage, the preview addresses, the plugins (publication history, export and import). A plugin's admin screen is connected from here too |
| `next.config.ts` | `withMonti` connects the plugins' admin screens and styles, in `.monti/` (generated, not committed) |
| `migrations/` | The SQL that makes the collections' tables on a live site |
| `instrumentation.ts` | Brings the dev database's tables in step when the dev server starts |
| `lib/monti.ts`, `lib/db.ts` | Monti and the database connection, used by the admin API and the pages; publishing refreshes the pages |
| `lib/files/` | The local folder storage: which files it takes, the signed upload addresses, reading and writing |
| `app/media/[key]/route.ts` | Serves the media files, and takes uploads to a signed address |
| `app/admin/` | The admin (`[[...path]]/` answers every `/admin/…` address), its styles (Tailwind CSS v4), and its API (`api/[...path]/`) |
| `app/(site)/…`, `app/[locale]/…` | The site's pages: Korean, and the translations |
| `site/content.ts` | What the pages read from Monti: published entries, or drafts in a preview |
| `site/pages.tsx`, `site/frame.tsx` | What the pages draw, and the document around them |
| `site/paths.ts` | The addresses of entries and languages. `monti.config.ts` reads it outside Next.js too, so it imports nothing from `next` |
| `site/locales.ts`, `site/words.ts` | The language of an address and the links between languages, and the site's own words in each language |
| `app/site.css` | The site's looks, all under `.site` so they do not reach the admin |

## Add a plugin

Install it and add it to `plugins` in `monti.config.ts`, then restart `pnpm dev`. Its admin screen and styles come with it; `app/admin/` does not
change. `pnpm exec monti prepare` writes the same `.monti/admin-plugins.ts` and `.monti/admin.css` without starting Next.js and prints what it found.

## Media files

Files are kept in `.monti/files`. Uploads are JPEG, PNG, WebP, GIF, AVIF, PDF, ZIP, plain text and CSV, up to 10 MiB. The admin gets an upload
address signed with `MONTI_SECRET` for one file of one type and size, good for 10 minutes and for one try. A stored file is never
overwritten, and the address of a removed one does not work again. Images are shown in the page and everything else is a download. SVG and
HTML are refused, since they could run scripts on the site.

`pnpm files:clean` removes files nothing uses any more; run it on a schedule. On a host with no lasting disk, or with several servers, use
[`@monti-cms/storage-s3`](../../packages/storage-s3) in `monti.config.ts` instead.

To back up the site, back up the database (`pg_dump`) and copy the media folder, together: neither is enough without the other.

`pnpm exec monti data export` writes the content as JSON. It has only the details of the media, so `data import` registers no media and takes
them out of the entries, even with the folder copied along. `exportTo` and `importFrom` of
[`@monti-cms/transfer`](../../packages/transfer) carry the files too, but need media and upload addresses that start with `http://` or
`https://`; this storage gives addresses within the site (`/media/…`), so they do not work with it.

## Settings

| Variable | What it does |
|---|---|
| `DATABASE_URL` | The PostgreSQL address. Required |
| `MONTI_SECRET` | At least 32 characters. Signs upload addresses and encrypts stored keys. Without it the site runs, but takes no uploads |
| `SITE_URL` | Where the site is on the web, for the addresses its pages name whole. With `https`, the sign-in cookie is sent over https only |
| `MONTI_FILES` | The folder of the media files, `.monti/files` unless given |
| `MONTI_STORAGE=off` | Runs the site with no storage: the pages draw without media |
