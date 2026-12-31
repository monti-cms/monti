import { afterEach, beforeEach, expect, it } from "vitest";
import { openSite, type Site } from "../__test__/site";

let site: Site;

beforeEach(async () => {
	site = await openSite();
});

afterEach(async () => {
	await site.close();
});

it("INB-TAG-1 태그 목록 조회는 전체 또는 상태별 태그 사용 횟수를 많은 순으로 돌려준다", async () => {
	await site.inbox.create({ title: "첫 조각", tags: ["설계", "AI"] });
	await site.inbox.create({ title: "둘째 조각", tags: ["설계"] });
	await site.inbox.create({ title: "보관 조각", tags: ["AI", "회고"], status: "archived" });

	const all = await site.inbox.tags();
	const inInbox = await site.inbox.tags({ status: "inbox" });

	// INB-TAG-1.1
	expect(all).toEqual([
		{ tag: "AI", count: 2 },
		{ tag: "설계", count: 2 },
		{ tag: "회고", count: 1 },
	]);
	// INB-TAG-1.2
	expect(inInbox).toEqual([
		{ tag: "설계", count: 2 },
		{ tag: "AI", count: 1 },
	]);
});
