import { MontiError, snapshotOf } from "@monti-cms/core";
import { expect, it } from "vitest";
import { seoFields } from "./index.ts";

/** `fields`를 `posts` 컬렉션에 펼친 스키마가 만드는 `posts_data`의 열. */
const columnsOf = (fields: ReturnType<typeof seoFields>) =>
	snapshotOf({ locales: ["ko"], collections: { posts: { fields: { title: { type: "text" }, ...fields } } } })
		.collections.posts;

it("SEO-1 `seoFields`는 코어 `snapshotOf` 검증을 통과하는 일반 스키마 필드 5종을 한국어·영어와 사용자 `limits`·`follows`에 맞춰 생성한다", () => {
	const korean = seoFields();
	const english = seoFields({
		language: "en",
		limits: { title: 50, description: 140 },
		follows: { description: "excerpt", image: "hero" },
	});
	// SEO-1.1
	expect(korean).toEqual({
		seo_title: { type: "text", label: "SEO 제목", description: expect.stringMatching(/title.*60/) },
		seo_description: { type: "text", label: "SEO 설명", description: expect.stringMatching(/summary.*160/) },
		seo_image: { type: "media", label: "공유 이미지", description: expect.stringContaining("cover") },
		seo_canonical: { type: "text", label: "대표 주소", description: expect.any(String) },
		seo_noindex: { type: "boolean", label: "검색에서 제외" },
	});
	// SEO-1.2
	expect(korean.seo_title).not.toHaveProperty("max");
	// SEO-1.2
	expect(korean.seo_description).not.toHaveProperty("max");
	for (const fields of [korean, english]) {
		// SEO-1.2
		expect(columnsOf(fields)?.data).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ name: "seo_image", type: "uuid" }),
				expect.objectContaining({ name: "seo_noindex", type: "boolean" }),
			]),
		);
	}
	// SEO-1.3
	expect(english).toEqual({
		seo_title: { type: "text", label: "SEO title", description: expect.stringMatching(/title.*50/) },
		seo_description: { type: "text", label: "SEO description", description: expect.stringMatching(/excerpt.*140/) },
		seo_image: { type: "media", label: "Share image", description: expect.stringContaining("hero") },
		seo_canonical: { type: "text", label: "Canonical URL", description: expect.any(String) },
		seo_noindex: { type: "boolean", label: "Hide from search" },
	});
});

it("SEO-2 `seoFields`는 0 이하·비정수·`NaN`·`Infinity` 권장 길이를 `BAD_REQUEST` 오류로 거절한다", () => {
	const invalid = [
		{ title: 0 },
		{ title: -10 },
		{ title: 12.5 },
		{ description: Number.NaN },
		{ description: Number.POSITIVE_INFINITY },
	];
	for (const limits of invalid) {
		// SEO-2.1
		expect(() => seoFields({ limits })).toThrow(expect.objectContaining({ code: "BAD_REQUEST" }));
		// SEO-2.1
		expect(() => seoFields({ limits })).toThrow(MontiError);
	}
});
