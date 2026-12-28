import { notFound } from "next/navigation";
import { schema } from "@/lib/schema";

// 사이트의 언어와 그 주소. 원문 언어(스키마의 첫 언어)에는 접두사가 없고, 번역은 `/en/…`처럼 언어 코드로 시작한다.

export const locales = schema.locales;
export const sourceLocale = locales[0];

/**
 * 언어 코드의 표준 표기(BCP 47): `en_US`는 `en-US`다. 스키마는 표준이 아닌 코드도 받으므로, 언어로 읽을 수 없는 코드는 `undefined`다.
 * `Intl`과 `lang` · `hreflang` 속성에는 코드 대신 이것을 준다.
 */
export function languageTag(locale: string): string | undefined {
	try {
		return Intl.getCanonicalLocales(locale.replaceAll("_", "-"))[0];
	} catch {
		return undefined;
	}
}

/** 언어의 이름을 그 언어로: `한국어`, `English`, `日本語`. 이름을 알 수 없는 코드는 그대로 적는다. */
function nameOf(locale: string): string {
	const tag = languageTag(locale);
	if (tag === undefined) return locale;
	try {
		return new Intl.DisplayNames(tag, { type: "language" }).of(tag) ?? locale;
	} catch {
		// `en-x-blog`처럼 확장이 붙은 표기는 표준이어도 이름을 찾지 못한다.
		return locale;
	}
}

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

/** 주소의 첫 칸이 가리키는 번역의 언어. 원문은 접두사가 없어 여기 없다. */
function translationAt(segment: string): string | undefined {
	return locales.find((locale) => locale !== sourceLocale && segmentOf(locale) === segment);
}

/** 주소의 언어. 언어가 없으면 원문이고, 사이트에 없는 언어면 404다. `/ko/…`처럼 원문의 코드를 붙인 주소도 없는 주소다. */
export function localeOf(segment?: string): string {
	if (segment === undefined) return sourceLocale;
	return translationAt(segment) ?? notFound();
}

/**
 * 레이아웃이 문서에 적을 언어. 레이아웃이 404를 내면 Next.js가 사이트의 404 페이지를 그리지 못하므로, 없는 언어는 원문으로 그리고
 * 거절은 그 아래 페이지(`localeOf`)에 맡긴다.
 */
export function frameLocale(segment?: string): string {
	return (segment !== undefined && translationAt(segment)) || sourceLocale;
}

/** 언어 전환 링크 하나. */
export interface LanguageLink {
	locale: string;
	/** `lang`과 `hreflang`에 적는 표준 표기. */
	tag: string | undefined;
	name: string;
	href: string;
	current: boolean;
}

/** 언어마다 지금 페이지의 그 언어 주소로, 없으면 그 언어의 첫 페이지로 가는 링크. `paths`는 언어별 주소다. */
export function languageLinks(locale: string, paths: Record<string, string>): LanguageLink[] {
	return locales.map((code) => ({
		locale: code,
		tag: languageTag(code),
		name: nameOf(code),
		href: Object.hasOwn(paths, code) ? paths[code] : pathIn(code, ""),
		current: code === locale,
	}));
}
