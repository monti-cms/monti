# `@monti-cms/seo`

[English](README.md) | 한국어

Monti의 SEO 패키지입니다. 검색·공유 값을 담는 일반 스키마 필드, 사이트 페이지에서 쓰는 `seoOf`와 `pageMetadata`, 편집기의 실시간 미리보기(`./admin`)를 제공합니다.

루트 엔트리는 React·Next.js·데이터베이스에 의존하지 않는 순수 TypeScript입니다. 값은 컬렉션의 필드에 그대로 저장되므로 별도 테이블이나 마이그레이션이 없습니다.

## 사용법

### 1. 필드 추가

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

| 필드 | 타입 | 비어 있으면 |
|---|---|---|
| `seo_title` | `text` | `title` 필드 |
| `seo_description` | `text` | `summary` 필드 |
| `seo_image` | `media`(하나) | `cover` 필드 |
| `seo_canonical` | `text` | 페이지 자신의 주소 |
| `seo_noindex` | `boolean` | 검색에 나옴 |

권장 길이(60자, 160자)를 넘어도 저장은 막지 않고 편집기가 알려 줍니다.

### 2. 편집기 미리보기 켜기

```ts
// monti.config.ts
import type { MontiConfig } from "@monti-cms/core";
import { seo } from "@monti-cms/seo";

export default {
	name: "내 블로그",
	plugins: [seo()],
} satisfies MontiConfig;
```

`withMonti`(`@monti-cms/admin/next/config`)와 `monti prepare`가 이 등록을 보고 `@monti-cms/seo/admin`과 `@monti-cms/seo/admin.css`를 찾아 연결합니다. 더 할 일은 없습니다.

SEO 필드가 있는 컬렉션의 편집기에서:

- 상태 줄의 `SEO` 단추를 누르면 검색 결과와 공유 카드 미리보기가 열리고, 저장하기 전 초안이 입력하는 대로 반영됩니다.
- `확인할 일`에 권장 길이를 넘긴 제목·설명, 잘못된 `seo_canonical`, 검색 제외 상태가 나옵니다. 이 문구는 한국어로만 표시됩니다.

### 3. 페이지 메타데이터 만들기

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

`monti`는 사이트의 `startMonti(...)`이고 `findPost`는 사이트가 글을 찾는 함수입니다. 경로는 사이트의 `metadataBase`가 온전한 주소로 만듭니다.

## 권장 길이와 필드 이름 바꾸기

`seoFields`, `seoOf`, `createSeoAdminPlugin`에 같은 옵션을 넘깁니다.

```ts
// seo-options.ts
import type { SeoPresetOptions } from "@monti-cms/seo";

export const seoOptions: SeoPresetOptions = {
	limits: { title: 50, description: 140 },
	follows: { title: "headline", description: "excerpt", image: "hero" },
};
```

자동 연결은 기본값을 쓰므로 `monti.config.ts`에 `seo()`를 등록하지 않고, 클라이언트 컴포넌트에서 관리자 플러그인을 직접 등록합니다. 이 컴포넌트가 기본 앱을 대신하므로 다른 관리자 플러그인도 모두 여기에 적습니다.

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
/* 관리자의 스타일 파일 */
@import "@monti-cms/admin/styles.css";
@import "@monti-cms/seo/admin.css";
```

## 공개 API

- `seoFields({ language?, limits?, follows? })`: 필드 다섯. `language`(기본 `"ko"`, 또는 `"en"`)는 라벨과 설명의 언어입니다. 권장 길이가 1 이상의 정수가 아니면 `MontiError("BAD_REQUEST")`를 던집니다.
- `seoOf(entry, { follows?, media? })`: 글의 `title`, `description`, `imageId`, `image`, `canonical`, `noindex`. 비어 있는 값은 키가 없고, `title`은 `""`, `noindex`는 `false`입니다. `media`는 미디어 id를 `{ src, width, height, alt }`로 바꾸는 동기 함수나 `Map`이고, 없으면 `imageId`만 돌려줍니다.
- `pageMetadata(page)`: Next.js `Metadata`에 대입할 수 있는 객체. 제목, 설명, 대표 주소, `hreflang`, robots, OpenGraph, Twitter 카드를 담습니다. 대표 주소가 다른 곳이거나, 검색에서 제외했거나, 자기 주소나 번역이 없으면 `hreflang`을 넣지 않습니다.
- `seo()`: `monti.config.ts`에 등록하는 표시 플러그인. 서버에 더하는 것은 없습니다.
- `SEO_FIELDS`, `SEO_FOLLOWS`, `SEO_LIMITS`: 필드 이름과 기본값.
- `@monti-cms/seo/admin`: `createSeoAdminPlugin({ limits?, follows? })`와, 기본값으로 만든 기본 내보내기. 선택 peer 의존성 `@monti-cms/admin`, `@monti-cms/ui`, `@tanstack/react-query`, `lucide-react`, `react`, `react-dom`이 필요합니다.

주소(`canonical`, `path`, 이미지 `src`)는 `/` 하나로 시작하는 경로이거나 `http(s)` 주소여야 합니다. `javascript:`, `data:`, `//host` 같은 값은 없는 것으로 봅니다.

## 개발

```sh
pnpm --filter @monti-cms/seo test
pnpm --filter @monti-cms/seo test:stories
pnpm --filter @monti-cms/seo typecheck
```
