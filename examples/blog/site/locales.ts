import { notFound } from "next/navigation";
import { schema } from "@/lib/schema";

// 사이트의 언어와 그 주소. 원문 언어(스키마의 첫 언어)에는 접두사가 없고, 번역은 `/en/…`처럼 언어 코드로 시작한다.

export const locales = schema.locales;
export const sourceLocale = locales[0];

/** 언어의 이름을 그 언어로: `한국어`, `English`, `日本語`. */
function nameOf(locale: string): string {
	return new Intl.DisplayNames(locale, { type: "language" }).of(locale) ?? locale;
}

/** 어떤 언어에서의 주소. `path`는 언어를 뺀 주소(`""`, `"/posts"`)다. */
export function pathIn(locale: string, path: string): string {
	const prefix = locale === sourceLocale ? "" : `/${locale}`;
	return `${prefix}${path}` || "/";
}

/** 주소의 언어. 언어가 없으면 원문이고, 사이트에 없는 언어면 404다. 원문은 접두사가 없어 `/ko/…`도 없는 주소다. */
export function localeOf(code?: string): string {
	if (code === undefined) return sourceLocale;
	if (code === sourceLocale || !locales.includes(code)) notFound();
	return code;
}

/**
 * 레이아웃이 문서에 적을 언어. 레이아웃이 404를 내면 Next.js가 사이트의 404 페이지를 그리지 못하므로, 없는 언어는 원문으로 그리고
 * 거절은 그 아래 페이지(`localeOf`)에 맡긴다.
 */
export function frameLocale(code?: string): string {
	return code !== undefined && locales.includes(code) ? code : sourceLocale;
}

/** 언어 전환 링크 하나. */
export interface LanguageLink {
	locale: string;
	name: string;
	href: string;
	current: boolean;
}

/** 언어마다 지금 페이지의 그 언어 주소로, 없으면 그 언어의 첫 페이지로 가는 링크. `paths`는 언어별 주소다. */
export function languageLinks(locale: string, paths: Record<string, string>): LanguageLink[] {
	return locales.map((code) => ({
		locale: code,
		name: nameOf(code),
		href: paths[code] ?? pathIn(code, ""),
		current: code === locale,
	}));
}
