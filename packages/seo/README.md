# `@monti-cms/seo`

English | [한국어](README.ko.md)

SEO for Monti: ordinary schema fields for search and share values, `seoOf` and `pageMetadata` for the site's pages, and a live preview in the editor (`./admin`).

The root entry is plain TypeScript with no React, Next.js or database dependency. The values live in the collection's own fields, so there is no extra table or migration.

## Usage

### 1. Add the fields

```ts
// monti.schema.ts
import type { Schema } from "@monti-cms/core";
import { seoFields } from "@monti-cms/seo";

export default {
	locales: ["ko", "en"],
	collections: {
		posts: {
			body: true,
			fields: {
				title: { type: "text", required: true },
				summary: { type: "text" },
				cover: { type: "media" },
				...seoFields(),
			},
		},
	},
} satisfies Schema;
```

| Field | Type | When empty |
|---|---|---|
| `seo_title` | `text` | the `title` field |
| `seo_description` | `text` | the `summary` field |
| `seo_image` | `media` (one) | the `cover` field |
| `seo_canonical` | `text` | the page's own address |
| `seo_noindex` | `boolean` | shown in search |

The recommended lengths (60 and 160 characters) never block saving; the editor points them out.

### 2. Turn on the editor preview

```ts
// monti.config.ts
import type { MontiConfig } from "@monti-cms/core";
import { seo } from "@monti-cms/seo";

export default {
	name: "My Blog",
	plugins: [seo()],
} satisfies MontiConfig;
```

`withMonti` (`@monti-cms/admin/next/config`) and `monti prepare` find `@monti-cms/seo/admin` and `@monti-cms/seo/admin.css` from this registration and connect them. Nothing else is needed.

In the editor of a collection with SEO fields:

- The `SEO` button in the status bar opens a preview of the search result and the share card, drawn from the draft as you type.
- `확인할 일` (issues) lists a title or description over the recommended length, an invalid `seo_canonical`, and a page hidden from search. These messages are in Korean only.

### 3. Write the page's metadata

```ts
// app/posts/[slug]/page.tsx
import { pageMetadata, type SeoImage, seoOf } from "@monti-cms/seo";
import type { Metadata } from "next";

async function shareImage(id: string | undefined): Promise<SeoImage | null> {
	if (id === undefined) return null;
	const { url, width, height } = await monti.media.get({ id });
	return { src: url, width: width ?? undefined, height: height ?? undefined };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const entry = await findPost((await params).slug);
	const image = await shareImage(seoOf(entry).imageId);
	return pageMetadata({
		...seoOf(entry, { media: () => image }),
		locale: entry.locale,
		path: `/posts/${entry.slug}`,
		translations: [{ locale: "en", path: `/en/posts/${entry.slug}` }],
	});
}
```

`monti` is your site's `startMonti(...)` and `findPost` is your own lookup. The paths become full addresses through the site's `metadataBase`.

## Custom lengths and field names

Give the same options to `seoFields`, `seoOf` and `createSeoAdminPlugin`.

```ts
// seo-options.ts
import type { SeoPresetOptions } from "@monti-cms/seo";

export const seoOptions: SeoPresetOptions = {
	limits: { title: 50, description: 140 },
	follows: { title: "headline", description: "excerpt", image: "hero" },
};
```

The automatic connection uses the defaults, so leave `seo()` out of `monti.config.ts` and register the admin plugin yourself in a client component. It replaces the default app: list every other admin plugin there too.

```tsx
// app/admin/admin.tsx
"use client";
import { MontiAdmin } from "@monti-cms/admin";
import { createSeoAdminPlugin } from "@monti-cms/seo/admin";
import { seoOptions } from "../../seo-options";

const plugins = [createSeoAdminPlugin(seoOptions)];

export const Admin = () => <MontiAdmin baseUrl="/admin/api" basePath="/admin" plugins={plugins} />;
```

```tsx
// app/admin/[[...path]]/page.tsx
import { AdminPage } from "@monti-cms/admin/next";
import { Admin } from "../admin";

export default function Page() {
	return (
		<AdminPage>
			<Admin />
		</AdminPage>
	);
}
```

```css
/* the admin's stylesheet */
@import "@monti-cms/admin/styles.css";
@import "@monti-cms/seo/admin.css";
```

## API

- `seoFields({ language?, limits?, follows? })`: The five fields. `language` (`"ko"` by default, or `"en"`) sets their labels and descriptions. A limit that is not a positive integer throws `MontiError("BAD_REQUEST")`.
- `seoOf(entry, { follows?, media? })`: `title`, `description`, `imageId`, `image`, `canonical` and `noindex` of an entry. Empty values are left out, except `title` (`""`) and `noindex` (`false`). `media` is a synchronous function or a `Map` from a media id to `{ src, width, height, alt }`; without it only `imageId` is returned.
- `pageMetadata(page)`: An object assignable to Next.js `Metadata`: title, description, canonical address, `hreflang`, robots, OpenGraph and Twitter card. `hreflang` is left out when the page points to another canonical address, is hidden from search, has no address, or has no translation.
- `seo()`: The marker plugin for `monti.config.ts`. It adds nothing to the server.
- `SEO_FIELDS`, `SEO_FOLLOWS`, `SEO_LIMITS`: The field names and the defaults.
- `@monti-cms/seo/admin`: `createSeoAdminPlugin({ limits?, follows? })`, and a default export made with the defaults. Needs the optional peers `@monti-cms/admin`, `@monti-cms/ui`, `@tanstack/react-query`, `lucide-react`, `react` and `react-dom`.

Addresses (`canonical`, `path`, image `src`) must be a path starting with a single `/` or an `http(s)` address. Anything else, such as `javascript:`, `data:` or `//host`, is treated as missing.

## Development

```sh
pnpm --filter @monti-cms/seo test
pnpm --filter @monti-cms/seo test:stories
pnpm --filter @monti-cms/seo typecheck
```
