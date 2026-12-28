import type { AdminDiagnoseContext, AdminPlugin } from "@monti-cms/admin";
import { expect, it } from "vitest";
import { seoFields } from "../fields.ts";
import seoAdmin, { createSeoAdminPlugin } from "./index.ts";

type Schema = AdminDiagnoseContext["collectionSchema"];

const text = { type: "text" } as const;
const posts: Schema = {
	fields: { title: text, headline: text, summary: text, cover: { type: "media" }, ...seoFields() },
};
const tags: Schema = { fields: { title: text } };

/** `fields`가 든 초안의 진단. */
const diagnose = (plugin: AdminPlugin, collection: "posts" | "tags", fields: Record<string, unknown>) =>
	plugin.diagnoseEntry?.({
		collection,
		collectionSchema: { posts, tags }[collection],
		entryId: "e1",
		locale: "ko",
		sourceLocale: "ko",
		slug: null,
		fields,
	});

const warning = (id: string) => expect.objectContaining({ tone: "warning", target: { kind: "field", id } });

it('SEO-ADM-1 `createSeoAdminPlugin`은 `name: "seo"` 플러그인을 반환하고, SEO 필드가 있는 컬렉션의 편집 화면에서만 상태 줄 미리보기 단추를 표시하며 잘못된 `limits`를 거절한다', () => {
	const when = seoAdmin.statusBar?.[0]?.when;
	const shown = [
		when?.({ screen: "editor", collection: "posts", collectionSchema: posts }),
		when?.({ screen: "list", collection: "posts", collectionSchema: posts }),
		when?.({ screen: "editor", collection: "tags", collectionSchema: tags }),
	];
	// SEO-ADM-1.1
	expect(seoAdmin).toMatchObject({
		name: "seo",
		statusBar: [{ label: "SEO" }],
		diagnoseEntry: expect.any(Function),
	});
	// SEO-ADM-1.2
	expect(shown).toEqual([true, false, false]);
	// SEO-ADM-1.3
	expect(() => createSeoAdminPlugin({ limits: { title: 0 } })).toThrow(
		expect.objectContaining({ name: "Error", code: "BAD_REQUEST" }),
	);
});

it("SEO-ADM-2 `diagnoseEntry`는 권장 길이(커스텀 `limits`·`follows` 포함)를 넘긴 제목·설명, 잘못된 `seo_canonical`, 활성화된 `seo_noindex`를 각 필드 대상 진단으로 반환한다", () => {
	const custom = createSeoAdminPlugin({ limits: { title: 20 }, follows: { title: "headline" } });
	// SEO-ADM-2.1
	expect(
		diagnose(seoAdmin, "posts", {
			seo_title: "가".repeat(61),
			seo_description: "가".repeat(161),
			seo_canonical: "javascript:alert(1)",
			seo_noindex: true,
		}),
	).toEqual([
		warning("seo_title"),
		warning("seo_description"),
		warning("seo_canonical"),
		expect.objectContaining({ tone: "neutral", target: { kind: "field", id: "seo_noindex" } }),
	]);
	// SEO-ADM-2.2
	expect(
		diagnose(seoAdmin, "posts", {
			seo_title: "가".repeat(60),
			seo_description: "가".repeat(160),
			seo_canonical: "https://site.example/post",
			seo_noindex: false,
		}),
	).toEqual([]);
	// SEO-ADM-2.3
	expect(diagnose(custom, "posts", { headline: "가".repeat(25) })).toEqual([warning("seo_title")]);
});

it("SEO-ADM-3 `diagnoseEntry`는 SEO 필드가 없는 컬렉션·프로토타입 상속 값·비문자열 값에서 예외 없이 안전하게 동작하고, `seo_title`·`seo_description`이 비어 있으면 폴백 필드의 길이도 검사한다", () => {
	const long = "가".repeat(65);
	const inherited = Object.create({ seo_title: "가".repeat(70), seo_canonical: "javascript:bad", seo_noindex: true });
	// SEO-ADM-3.1
	expect(diagnose(seoAdmin, "tags", { title: long, seo_canonical: "javascript:bad", seo_noindex: true })).toEqual([]);
	// SEO-ADM-3.2
	expect(diagnose(seoAdmin, "posts", { seo_title: "", title: long })).toEqual([warning("seo_title")]);
	// SEO-ADM-3.3
	expect(diagnose(seoAdmin, "posts", inherited)).toEqual([]);
	// SEO-ADM-3.3
	expect(diagnose(seoAdmin, "posts", { seo_title: 1, seo_canonical: 123, seo_noindex: "true" })).toEqual([]);
});
