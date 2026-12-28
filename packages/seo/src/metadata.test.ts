import type { Metadata } from "next";
import { expect, it } from "vitest";
import { type PageMeta, pageMetadata } from "./index.ts";

const FORBIDDEN_LOCALES = ["__proto__", "constructor", "prototype", "toString"];

it("SEO-5 `pageMetadata`는 Next.js `Metadata`에 대입 가능한 제목·설명·대표 주소·다국어 `hreflang`·OpenGraph·Twitter 카드 메타데이터를 생성한다", () => {
	// 타입 검사(`tsc`)가 Next.js의 `Metadata`에 대입할 수 있는지 확인한다.
	const translated: Metadata = pageMetadata({
		title: "안녕",
		description: "첫 글",
		image: { src: "/files/hello.png", width: 1200, height: 630, alt: "인사" },
		locale: "ko",
		path: "/posts/hello",
		translations: [{ locale: "en", path: "/en/posts/hello" }],
	});
	const republished: Metadata = pageMetadata({
		title: "옮긴 글",
		description: "다른 곳에 먼저 실은 글",
		canonical: "https://origin.example/hello",
		locale: "ko",
		path: "/posts/hello",
	});
	const images = [{ url: "/files/hello.png", width: 1200, height: 630, alt: "인사" }];
	// SEO-5.1
	expect(translated).toStrictEqual({
		title: "안녕",
		description: "첫 글",
		alternates: { canonical: "/posts/hello", languages: { ko: "/posts/hello", en: "/en/posts/hello" } },
		openGraph: { title: "안녕", description: "첫 글", url: "/posts/hello", images },
		twitter: { card: "summary_large_image", title: "안녕", description: "첫 글", images },
	});
	// SEO-5.2
	expect(republished).toStrictEqual({
		title: "옮긴 글",
		description: "다른 곳에 먼저 실은 글",
		alternates: { canonical: "https://origin.example/hello" },
		openGraph: {
			title: "옮긴 글",
			description: "다른 곳에 먼저 실은 글",
			url: "https://origin.example/hello",
		},
		twitter: { card: "summary", title: "옮긴 글", description: "다른 곳에 먼저 실은 글" },
	});
});

it("SEO-6 `pageMetadata`는 비정규(`canonical` 덮어쓰기)·`noindex`·자체 경로 없음·유효 번역 없음 상태에서는 `alternates.languages`를 생략하고 `noindex` 시 `robots: { index: false }`를 설정한다", () => {
	const page: PageMeta = {
		title: "글",
		locale: "ko",
		path: "/posts/a",
		noindex: false,
		translations: [{ locale: "en", path: "/en/posts/a" }],
	};
	const hidden = pageMetadata({ ...page, noindex: true });
	const others = [
		pageMetadata({ ...page, canonical: "https://origin.example/a" }),
		pageMetadata({ ...page, path: null }),
		pageMetadata({ ...page, path: undefined }),
		pageMetadata({ ...page, translations: [] }),
		pageMetadata({ ...page, translations: undefined }),
	];
	for (const metadata of [hidden, ...others]) {
		// SEO-6.1
		expect(metadata.alternates ?? {}).not.toHaveProperty("languages");
	}
	// SEO-6.2
	expect(hidden.robots).toStrictEqual({ index: false });
	for (const metadata of others) {
		// SEO-6.2
		expect(metadata).not.toHaveProperty("robots");
	}
});

it("SEO-7 `pageMetadata`는 위험한 주소·이미지 URL과 금지 로케일 키를 제외하고, 잘못된 `canonical`은 무시해 유효한 자체 `path`로 폴백하며, 필터링 뒤 유효 번역이 0건이면 `languages`를 생략한다", () => {
	const page: PageMeta = { title: "글", locale: "ko", path: "/posts/a", noindex: false };
	const english = { locale: "en", path: "/en/posts/a" };
	// 공통 계약: 비어 있거나 제어 문자가 있거나 문자열이 아닌 로케일도 키로 쓰지 않는다.
	const forbidden = [...FORBIDDEN_LOCALES, "", "d\te", 1 as never].map((locale) => ({ locale, path: "/polluted" }));
	const dangerous = [{ locale: "ja", path: "\t/ja/a" }, { locale: "fr", path: "javascript:x" }, ...forbidden];
	const builtins = Object.getOwnPropertyNames(Object.prototype);
	const unsafe = pageMetadata({
		...page,
		path: "//evil.example/p",
		canonical: "javascript:alert(1)",
		image: { src: "data:image/svg+xml,<svg/>" },
	});
	const mixed = pageMetadata({ ...page, canonical: "https://", translations: [english, ...dangerous] });
	const withoutLanguages = [
		...FORBIDDEN_LOCALES.map((locale) => pageMetadata({ ...page, locale, translations: [english] })),
		pageMetadata({ ...page, translations: dangerous }),
	];
	// SEO-7.1
	expect(unsafe).toStrictEqual({ title: "글", openGraph: { title: "글" }, twitter: { card: "summary", title: "글" } });
	// SEO-7.2
	expect(mixed.alternates).toStrictEqual({
		canonical: "/posts/a",
		languages: { ko: "/posts/a", en: "/en/posts/a" },
	});
	// SEO-7.2
	expect(mixed.openGraph.url).toBe("/posts/a");
	// SEO-7.2
	expect(Object.getPrototypeOf(mixed.alternates?.languages)).toBe(Object.prototype);
	// SEO-7.2
	expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(builtins);
	for (const metadata of withoutLanguages) {
		// SEO-7.3
		expect(metadata.alternates).toStrictEqual({ canonical: "/posts/a" });
	}
});
