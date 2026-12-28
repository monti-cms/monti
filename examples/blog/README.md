# The example blog

A complete CMS site on Next.js with Monti: posts (`/posts/:slug`), notes (`/notes/:slug`) and categories (`/categories/:slug`), in Korean
with English and Japanese translations (`/en/…`, `/ja/…`). The admin is at `/admin`. All it needs is Node.js 24 and PostgreSQL: media files go
to a folder on this machine.

## Run it

On the dev server:

```sh
createdb monti_blog
cp .env.example .env.local      # DATABASE_URL, and MONTI_SECRET (openssl rand -hex 32)
pnpm dev                        # http://localhost:3000, the admin at /admin
pnpm monti admin create --email you@example.com   # the one admin account; asks for the password
```

`pnpm dev` keeps the database's tables in step with `monti.schema.ts` when it starts, and the admin's settings write `monti.schema.ts` and the
site's name in `monti.config.ts`.

As a live site, on a database of its own:

```sh
pnpm db:migrate                 # the tables, from migrations/*.sql
pnpm monti admin create --email you@example.com
pnpm build                      # draws the first page and the list of posts, so it needs the database
pnpm start
```

Create the admin before the site is open to others: until there is one, anyone who reaches the API can create it. The structure is locked on a
live site.

Use two databases, one for `pnpm dev` and one for the live site. `pnpm dev` changes tables directly, so a migration for the same change fails
on that database. After changing the structure, run `pnpm db:generate <name>`, commit the new file in `migrations/`, and run `pnpm db:migrate`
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
change. `pnpm monti prepare` writes the same `.monti/admin-plugins.ts` and `.monti/admin.css` without starting Next.js and prints what it found.

## Media files

Files are kept in `.monti/files`. Uploads are JPEG, PNG, WebP, GIF, AVIF, PDF, ZIP, plain text and CSV, up to 10 MiB. The admin gets an upload
address signed with `MONTI_SECRET` for one file of one type and size, good for 10 minutes and for one try. A stored file is never
overwritten, and the address of a removed one does not work again. Images are shown in the page and everything else is a download. SVG and
HTML are refused, since they could run scripts on the site.

`pnpm files:clean` removes files nothing uses any more; run it on a schedule. On a host with no lasting disk, or with several servers, use
[`@monti-cms/storage-s3`](../../packages/storage-s3) in `monti.config.ts` instead.

To back up the site, back up the database (`pg_dump`) and copy the media folder, together: neither is enough without the other.

`pnpm monti data export` writes the content as JSON. It has only the details of the media, so `data import` registers no media and takes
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
