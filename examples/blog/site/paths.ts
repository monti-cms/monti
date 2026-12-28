import type { PreviewEntry } from "@monti-cms/core";
import { schema } from "../lib/schema";

// 글과 언어의 주소. 원문 언어(스키마의 첫 언어)에는 접두사가 없고, 번역은 `/en/…`처럼 언어 코드로 시작한다. `monti` 명령도
// `monti.config.ts`를 거쳐 Next.js 밖에서 이 파일을 읽으므로 `next/…`나 `@/…`는 가져오지 않는다.

export const locales = schema.locales;
export const sourceLocale = locales[0];

export type Collection = "post" | "memo" | "category";

/** 컬렉션마다 글의 주소가 시작하는 곳. */
const FOLDERS: Record<Collection, string> = { post: "/posts", memo: "/notes", category: "/categories" };

/** 주소에 그대로 쓰는 언어 코드: `en`, `en_US`처럼 두세 글자의 언어로 시작한다. 그래서 `/posts`나 `/admin` 같은 이 사이트의 길과 겹치지 않는다. */
const PLAIN_CODE = /^[a-z]{2,3}([-_][a-z0-9]+)*$/i;

/**
 * 주소의 첫 칸에 쓰는 언어. 그대로 쓸 수 없는 코드(`..`, `posts`, `a?b`)는 `~`와 그 코드의 UTF-16 바이트를 16진수로 적은 것이다(`..`은
 * `~2e002e00`). 어느 쪽이든 브라우저나 Next.js가 바꾸는 글자가 없고, 코드마다 다르다. UTF-8은 짝이 없는 서로게이트를 모두 같은 글자로
 * 바꿔서 쓰지 않는다.
 */
export function segmentOf(locale: string): string {
	return PLAIN_CODE.test(locale) ? locale : `~${Buffer.from(locale, "utf16le").toString("hex")}`;
}

/** 어떤 언어에서의 주소. `path`는 언어를 뺀 주소(`""`, `"/posts"`)다. */
export function pathIn(locale: string, path: string): string {
	const prefix = locale === sourceLocale ? "" : `/${segmentOf(locale)}`;
	return `${prefix}${path}` || "/";
}

/** 글의 주소. 슬러그를 아직 정하지 않은 초안은 주소가 없다. */
export function entryPath({ collection, locale, slug }: PreviewEntry): string | null {
	const folder = FOLDERS[collection as Collection];
	return slug === null ? null : pathIn(locale, `${folder}/${slug}`);
}
