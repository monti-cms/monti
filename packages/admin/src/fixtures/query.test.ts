import { validateDoc } from "@monti-cms/core";
import { describe, expect, it } from "vitest";
import { countByCollection, filterEntries, pageOf } from "./query.ts";
import { fixturesOf, scenarioOf } from "./scenarios.ts";

const { entries } = fixturesOf("default");

describe("데모 도우미", () => {
	it("컬렉션 · 상태 · 언어 · 폴더로 거른다", () => {
		const posts = filterEntries(entries, { collection: "posts" });
		expect(posts).toHaveLength(26);
		expect(filterEntries(posts, { status: "changed" }).every((e) => e.locales[e.source_locale] === "changed")).toBe(
			true,
		);
		expect(filterEntries(posts, { locale: "ja" }).every((e) => "ja" in e.locales)).toBe(true);
		expect(filterEntries(posts, { folder: null }).every((e) => e.folder_id === null)).toBe(true);
	});

	it("제목·슬러그·본문·텍스트 필드를 대소문자 없이 찾고, 빈 말은 거르지 않는다", () => {
		const { schema } = fixturesOf("default");
		expect(filterEntries(entries, { q: "휴지통", schema }).map((e) => e.fields.title)).toContain("휴지통에서 되살리기");
		expect(filterEntries(entries, { q: "POST-12", schema })).toHaveLength(1);
		expect(filterEntries(entries, { q: "  ", schema })).toHaveLength(entries.length);
		const sample = [
			{
				...entries[0],
				fields: { title: "다른 제목", summary: "핵심요약문장", tags: ["tag-secret-id"] },
				body: {
					blocks: [
						{
							id: "b1",
							type: "paragraph" as const,
							content: [
								{ type: "text" as const, text: "안녕" },
								{ type: "text" as const, text: "하세요", marks: [{ type: "bold" as const }] },
							],
						},
					],
				},
			},
		];
		expect(filterEntries(sample, { q: "안녕하세요", schema })).toHaveLength(1);
		expect(filterEntries(sample, { q: "tag-secret-id", schema })).toHaveLength(0);
		const conditionalSchema = {
			...schema,
			collections: {
				...schema.collections,
				posts: {
					...schema.collections.posts,
					fields: {
						...schema.collections.posts.fields,
						source: {
							type: "conditional" as const,
							options: {
								link: { fields: { caption: { type: "text" as const } } },
							},
						},
					},
				},
			},
		};
		const withConditional = [
			{
				...sample[0],
				fields: { ...sample[0].fields, source: { option: "link", fields: { caption: "조건부텍스트" } } },
			},
		];
		expect(filterEntries(withConditional, { q: "조건부텍스트", schema: conditionalSchema })).toHaveLength(1);
	});

	it("한 쪽을 자르고 전체 수와 쪽 수를 센다", () => {
		const posts = filterEntries(fixturesOf("extreme").entries, { collection: "posts" });
		expect(pageOf(posts, 2, 50).items[0]).toBe(posts[50]);
		expect(pageOf(posts, 20, 50)).toMatchObject({ total: 1000, pages: 20 });
		expect(pageOf(posts, 21, 50).items).toEqual([]);
		expect(pageOf([], 1, 50)).toEqual({ items: [], total: 0, pages: 1 });
	});

	it("컬렉션마다 센다", () => {
		expect(countByCollection(entries)).toEqual({ posts: 26, tags: 8 });
		expect(countByCollection(fixturesOf("empty").entries)).toEqual({});
	});

	it("?scenario=로 시나리오를 고르고, 모르는 값은 default다", () => {
		expect([scenarioOf("?scenario=extreme"), scenarioOf("?scenario=x"), scenarioOf("")]).toEqual([
			"extreme",
			"default",
			"default",
		]);
	});

	it("extreme은 극단 사례를 갖는다", () => {
		const extreme = fixturesOf("extreme");
		const posts = extreme.entries.filter((e) => e.collection === "posts");
		expect([extreme.schema.locales.length, posts.length, extreme.keys.length, extreme.trash.length]).toEqual([
			18, 1000, 30, 500,
		]);
		const counts = countByCollection(extreme.entries);
		const folderCount = (scope: string) => extreme.folders.filter((folder) => folder.scope === scope).length;
		expect([folderCount("posts"), folderCount("media"), Object.keys(extreme.schema.collections).length]).toEqual([
			100, 20, 16,
		]);
		expect(counts.tags).toBe(250);
		expect(new Set(extreme.entries.map((e) => e.id)).size).toBe(extreme.entries.length);
		expect(posts[0].fields.tags).toHaveLength(14);
		expect(validateDoc(posts[0].body)).toEqual([]);
		expect([String(posts[0].fields.title).length, posts[0].slug?.length, posts[1].fields.title]).toEqual([
			200,
			120,
			"",
		]);
	});
});
