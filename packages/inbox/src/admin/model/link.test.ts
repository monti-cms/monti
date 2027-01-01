import { expect, it } from "vitest";
import { isLinkOnly, memoOf } from "./link.ts";
import { pinGroups, withoutItems } from "./list.ts";
import { neighborsOf } from "./neighbors.ts";

const link = { url: "https://typesafe.ai/jev", title: "JEV", description: null, image: null, site_name: null };

it("INB-ADM-39 링크뿐인 조각과 목록에서의 앞뒤 조각, 고정 묶음, 삭제한 조각을 뺀 목록을 계산한다", () => {
	// INB-ADM-39.2
	expect([neighborsOf(["a", "b", "c"], "b"), neighborsOf(["a", "b"], "a"), neighborsOf(["a", "b"], "b")]).toEqual([
		{ position: 2, total: 3, previous: "a", next: "c" },
		{ position: 1, total: 2, previous: undefined, next: "b" },
		{ position: 2, total: 2, previous: "a", next: undefined },
	]);
	// INB-ADM-39.3
	expect([neighborsOf(["a"], "a"), neighborsOf(["a", "b"], "z"), neighborsOf([], "a")]).toEqual([
		undefined,
		undefined,
		undefined,
	]);

	const long = { ...link, url: `https://typesafe.ai/${"a".repeat(300)}` };
	// INB-ADM-39.4
	expect([
		memoOf({ link, excerpt: link.url }),
		memoOf({ link, excerpt: `앞 메모 ${link.url} 뒷 메모` }),
		memoOf({ link, excerpt: `${link.url}/other` }),
		memoOf({ link: long, excerpt: long.url.slice(0, 200) }),
		memoOf({ link: long, excerpt: `메모 ${long.url}`.slice(0, 200) }),
		memoOf({ link, excerpt: null }),
		memoOf({ link: null, excerpt: link.url }),
	]).toEqual([null, "앞 메모 뒷 메모", `${link.url}/other`, null, "메모", null, link.url]);

	const bare = { link, title: null, excerpt: link.url, preview_media_id: null };
	// INB-ADM-39.5
	expect(
		[
			bare,
			{ ...bare, excerpt: null },
			{ ...bare, title: "제목" },
			{ ...bare, excerpt: `${link.url} 메모` },
			{ ...bare, preview_media_id: "m1" },
			{ ...bare, link: null },
		].map(isLinkOnly),
	).toEqual([true, true, false, false, false, false]);

	const [plain, pinned, later] = [
		{ id: "a", pinned_at: null },
		{ id: "b", pinned_at: "2027-01-01" },
		{ id: "c", pinned_at: null },
	];
	// INB-ADM-39.6
	expect([pinGroups([pinned, plain, later]), pinGroups([plain, later])]).toEqual([
		{ pinned: [pinned], rest: [plain, later] },
		{ pinned: [], rest: [plain, later] },
	]);
	const pages = [
		{ items: [pinned, plain], total: 5 },
		{ items: [later], total: 5 },
	];
	// INB-ADM-39.7
	expect([withoutItems(pages, ["b", "c"]), withoutItems(pages, ["z"])]).toEqual([
		[
			{ items: [plain], total: 3 },
			{ items: [], total: 3 },
		],
		pages,
	]);
});
