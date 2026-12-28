import { isSafeLocale, safeUrl, withoutEmpty } from "./constants.ts";
import type { PageMeta, PageMetadata } from "./types.ts";

/** 이 페이지(`path`)와 다른 언어 페이지들의 주소(`hreflang`). 쓸 수 있는 번역이 하나도 없으면 `undefined`다. */
function languagesOf({ locale, translations = [] }: PageMeta, path: string): Record<string, string> | undefined {
	const others = translations.flatMap((translation) => {
		const url = safeUrl(translation.path);
		return url !== undefined && isSafeLocale(translation.locale) ? [[translation.locale, url] as const] : [];
	});
	if (!isSafeLocale(locale) || others.length === 0) return undefined;
	return Object.fromEntries([...others, [locale, path]]);
}

/** 대표 주소와 다른 언어의 주소. 검색 엔진은 대표가 아니거나 숨긴 페이지의 언어 묶음을 버리므로 그런 페이지에는 적지 않는다. */
function alternatesOf(page: PageMeta, url: string | undefined): PageMetadata["alternates"] {
	if (url === undefined) return undefined;
	const isOwnPage = url === safeUrl(page.path) && !page.noindex;
	return withoutEmpty({ canonical: url, languages: isOwnPage ? languagesOf(page, url) : undefined });
}

/** 공유 카드에 싣는 이미지. 주소가 안전하지 않으면 `undefined`다. */
function imagesOf({ image }: PageMeta): PageMetadata["openGraph"]["images"] {
	const url = safeUrl(image?.src);
	if (!image || url === undefined) return undefined;
	const { width, height, alt } = image;
	return [withoutEmpty({ url, width, height, alt })];
}

/**
 * 페이지의 메타데이터를 만든다(Next.js의 `generateMetadata`가 그대로 돌려줄 수 있다). 안전하지 않은 주소는 없는 것으로 보고,
 * 경로는 사이트의 `metadataBase`가 온전한 주소로 만든다.
 */
export function pageMetadata(page: PageMeta): PageMetadata {
	const { title, description } = page;
	const url = safeUrl(page.canonical) ?? safeUrl(page.path);
	const images = imagesOf(page);
	return withoutEmpty({
		title,
		description,
		alternates: alternatesOf(page, url),
		robots: page.noindex ? { index: false } : undefined,
		openGraph: withoutEmpty({ title, description, url, images }),
		twitter: withoutEmpty({ card: images ? "summary_large_image" : "summary", title, description, images }),
	});
}
