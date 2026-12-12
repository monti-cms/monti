import { describe, expect, it } from "vitest";
import { countByCollection, filterEntries, folderPath, folderSubtree, pageOf, sortEntries, titleOf } from "./query.ts";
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

	it("제목이나 슬러그를 대소문자 없이 찾고, 빈 말은 거르지 않는다", () => {
		expect(filterEntries(entries, { q: "휴지통" }).map((e) => e.fields.title)).toEqual(["휴지통에서 되살리기"]);
		expect(filterEntries(entries, { q: "POST-12" })).toHaveLength(1);
		expect(filterEntries(entries, { q: "  " })).toHaveLength(entries.length);
	});

	it("찾을 곳 · 관계 · 수정한 날 · 하위 폴더로 거른다", () => {
		const { folders } = fixturesOf("default");
		expect(filterEntries(entries, { q: "post-1", in: "title" })).toEqual([]);
		expect(filterEntries(entries, { q: "post-12", in: "slug" })).toHaveLength(1);
		expect(filterEntries(entries, { q: "인용한 말", in: "body" }).map(titleOf)).toEqual(["Monti를 시작하며"]);
		const tag = entries.find((e) => e.collection === "tags")?.id ?? "";
		expect(filterEntries(entries, { rel: { tags: tag } }).every((e) => (e.fields.tags as string[]).includes(tag))).toBe(
			true,
		);
		const from = new Date(Date.UTC(2026, 11, 10));
		expect(filterEntries(entries, { from }).every((e) => e.updated_at >= from)).toBe(true);
		const guide = folders[0].id;
		expect(folderSubtree(folders, guide)).toEqual(new Set([guide, folders[1].id]));
		expect(filterEntries(entries, { folders: folderSubtree(folders, guide) })).toHaveLength(6);
		expect(folderPath(folders, folders[1].id).map((f) => f.name)).toEqual(["안내", "국내"]);
	});

	it("정렬: 값이 없는 글은 방향과 상관없이 맨 뒤다", () => {
		const posts = filterEntries(entries, { collection: "posts" });
		for (const order of ["asc", "desc"] as const) {
			const sorted = sortEntries(posts, "published_at", order, "ko");
			const firstDraft = sorted.findIndex((e) => e.published_at === null);
			expect(sorted.slice(firstDraft).every((e) => e.published_at === null)).toBe(true);
		}
		const newest = sortEntries(posts, "updated_at", "desc", "ko");
		expect(newest[0].updated_at >= newest[1].updated_at).toBe(true);
		// 제목은 관리자 화면 언어의 순서: 한국어에서는 한글이 먼저, 영어에서는 라틴 글자가 먼저다.
		expect(sortEntries(posts, "title", "asc", "ko").map(titleOf)[0]).toBe("각주 달기");
		expect(sortEntries(posts, "title", "asc", "en").map(titleOf)[0]).toBe("API 키 넣기");
	});

	it("한 쪽을 자르고 전체 수와 쪽 수를 센다", () => {
		const posts = filterEntries(fixturesOf("extreme").entries, { collection: "posts" });
		expect(pageOf(posts, 2, 50).items[0]).toBe(posts[50]);
		expect(pageOf(posts, 20, 50)).toMatchObject({ total: 1000, pages: 20 });
		expect(pageOf(posts, 21, 50).items).toEqual([]);
		expect(pageOf([], 1, 50)).toEqual({ items: [], total: 0, pages: 1 });
	});

	it("컬렉션마다 센다", () => {
		expect(countByCollection(entries)).toEqual({ posts: 26, tags: 8, people: 6 });
		expect(countByCollection(fixturesOf("empty").entries)).toEqual({});
	});

	it("?scenario=로 시나리오를 고르고, 모르는 값은 default다", () => {
		expect([scenarioOf("?scenario=extreme"), scenarioOf("?scenario=x"), scenarioOf("")]).toEqual([
			"extreme",
			"default",
			"default",
		]);
	});

	it("사이드바 아이콘: 태그 · 사람은 제 아이콘, 나머지는 문서", async () => {
		const { collectionRows } = await import("../app/demo.tsx");
		const rows = collectionRows(fixturesOf("default"));
		expect(rows.map((row) => [row.name, row.icon])).toEqual([
			["posts", "document"],
			["tags", "tag"],
			["people", "person"],
		]);
	});

	it("extreme은 극단 사례를 갖는다", () => {
		const extreme = fixturesOf("extreme");
		const posts = extreme.entries.filter((e) => e.collection === "posts");
		expect([extreme.schema.locales.length, posts.length, extreme.keys.length, extreme.trash.length]).toEqual([
			18, 1000, 30, 500,
		]);
		expect([String(posts[0].fields.title).length, posts[0].slug?.length, posts[1].fields.title]).toEqual([
			200,
			120,
			"",
		]);
	});
});
