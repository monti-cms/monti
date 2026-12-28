import { expect, it, vi } from "vitest";
import { type SeoImage, seoOf } from "./index.ts";

const MEDIA_SEO = "00000000-0000-4000-8000-000000000001";
const MEDIA_COVER = "00000000-0000-4000-8000-000000000002";
const MEDIA_HERO = "00000000-0000-4000-8000-000000000003";

const imageOf = (id: string): SeoImage => ({ src: `/files/${id}.png`, width: 1200, height: 630, alt: "대표 그림" });

it("SEO-3 `seoOf`는 명시적 SEO 필드를 우선 읽고 비어 있으면 `follows` 필드로 폴백하며 단일 미디어 UUID로 공유 이미지를 해석한다", () => {
	const written = {
		fields: {
			seo_title: " 검색 제목 ",
			seo_description: " 검색 설명 ",
			seo_image: MEDIA_SEO,
			seo_canonical: " https://origin.example/p ",
			seo_noindex: true,
			title: "폴백 제목",
			summary: "폴백 요약",
			cover: MEDIA_COVER,
		},
	};
	const followed = {
		fields: {
			seo_title: "",
			seo_description: "  ",
			seo_image: null,
			seo_canonical: "",
			title: "폴백 제목",
			summary: "폴백 요약",
			cover: MEDIA_COVER,
		},
	};
	const custom = { fields: { headline: "머리글", excerpt: "발췌", hero: MEDIA_HERO } };
	const fallback = { title: "폴백 제목", description: "폴백 요약", imageId: MEDIA_COVER, noindex: false };
	// SEO-3.1
	expect(seoOf(written, { media: imageOf })).toStrictEqual({
		title: "검색 제목",
		description: "검색 설명",
		imageId: MEDIA_SEO,
		image: imageOf(MEDIA_SEO),
		canonical: "https://origin.example/p",
		noindex: true,
	});
	// SEO-3.2
	expect(seoOf(followed, { media: imageOf })).toStrictEqual({ ...fallback, image: imageOf(MEDIA_COVER) });
	// SEO-3.2
	expect(
		seoOf(custom, {
			follows: { title: "headline", description: "excerpt", image: "hero" },
			media: new Map([[MEDIA_HERO, imageOf(MEDIA_HERO)]]),
		}),
	).toStrictEqual({
		title: "머리글",
		description: "발췌",
		imageId: MEDIA_HERO,
		image: imageOf(MEDIA_HERO),
		noindex: false,
	});
	const media = vi.fn(imageOf);
	const notIds = [
		"표지 문구",
		"00000000-0000-4000-8000-00000000000",
		`${MEDIA_COVER}0`,
		"00000000-0000-9000-8000-000000000002",
		"00000000-0000-4000-7000-000000000002",
	];
	for (const cover of notIds) {
		// SEO-3.2
		expect(seoOf({ fields: { cover } }, { media })).toStrictEqual({ title: "", noindex: false });
	}
	// SEO-3.2
	expect(media).not.toHaveBeenCalled();
	// SEO-3.2
	expect(seoOf({ fields: { seo_image: "표지 문구", cover: MEDIA_COVER } }).imageId).toBe(MEDIA_COVER);
	// SEO-3.3
	expect(seoOf(followed)).toStrictEqual(fallback);
	// SEO-3.3
	expect(seoOf(followed, { media: () => null })).toStrictEqual(fallback);
});

it("SEO-4 `seoOf`는 위험한 `canonical`·이미지 URL과 프로토타입 상속 속성·비불리언 `seo_noindex`를 안전하게 차단한다", () => {
	const canonicals = [
		"javascript:alert(1)",
		"//evil.example/x",
		"data:text/html,x",
		"https://",
		"\t/posts/a",
		"/ok\nSet-Cookie: a=1",
		"https://exa mple.com/a",
		// 공통 계약: 제어 문자(`<= 0x1f`, `0x7f`)와 `\\`는 어디에 있든, `http(s)`가 아닌 주소와 상대 경로도 거절한다.
		"\thttps://site.example/a",
		"/a\u001f",
		"/a\u007f",
		"/\\evil.example",
		"ftp://site.example/a",
		"posts/a",
	];
	for (const seo_canonical of canonicals) {
		// SEO-4.1
		expect(seoOf({ fields: { seo_canonical } }).canonical).toBeUndefined();
	}
	// SEO-4.1
	expect(seoOf({ fields: { seo_canonical: "http://site.example/a" } }).canonical).toBe("http://site.example/a");
	for (const src of ["javascript:alert(1)", "https://", "\n/img.png"]) {
		const media = vi.fn(() => ({ src, width: 1, height: 1 }));
		const { image } = seoOf({ fields: { seo_image: MEDIA_SEO } }, { media });
		// SEO-4.1
		expect(media).toHaveBeenCalledWith(MEDIA_SEO);
		// SEO-4.1
		expect(image).toBeUndefined();
	}
	const inherited = Object.create({
		title: "상속 제목",
		seo_title: "상속 SEO 제목",
		seo_description: "상속 설명",
		seo_image: MEDIA_COVER,
		seo_noindex: true,
	});
	// SEO-4.2
	expect(seoOf({ fields: inherited }, { media: imageOf })).toStrictEqual({ title: "", noindex: false });
	for (const seo_noindex of ["noindex", 1]) {
		// SEO-4.3
		expect(seoOf({ fields: { seo_noindex } }).noindex).toBe(false);
	}
});
