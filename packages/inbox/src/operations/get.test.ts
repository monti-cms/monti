import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf } from "../__test__/database";
import { newEntry, openSite, paragraph, type Site } from "../__test__/site";

let site: Site;

beforeEach(async () => {
	site = await openSite();
});

afterEach(async () => {
	await site.close();
});

it("INB-GET-1 단건 조회는 본문과 글 연결을 포함한 전체 조각을 돌려주고 본문이 없으면 키를 생략한다", async () => {
	const entry = await newEntry(site.monti);
	const body = { blocks: [paragraph("본문 메모")] };
	const link = {
		url: "http://example.com/post",
		title: "링크 제목",
		description: "링크 설명",
		image: "https://example.com/og.png",
		site_name: "예시",
	};
	const withBody = await site.inbox.create({ title: "본문 조각", link, body, tags: ["설계"], entries: [entry] });
	const withLink = await site.inbox.create({ link: { url: "https://example.com" } });

	const foundBody = await site.inbox.get({ id: String(withBody.id).toUpperCase() });
	const foundLink = await site.inbox.get({ id: withLink.id });

	// INB-GET-1.1
	expect(foundBody).toStrictEqual({
		id: withBody.id,
		title: "본문 조각",
		link,
		excerpt: "본문 메모",
		preview_media_id: null,
		has_body: true,
		tags: ["설계"],
		status: "inbox",
		pinned_at: null,
		entries: [entry],
		created_at: expect.any(Date),
		updated_at: expect.any(Date),
		body,
	});
	// INB-GET-1.2
	expect(foundLink).not.toHaveProperty("body");
});

it("INB-GET-2 없는 조각을 조회하거나 잘못된 ID 형식으로 조회할 수 없다", async () => {
	const missing = await codeOf(site.inbox.get({ id: randomUUID() }));
	const malformed = await codeOf(site.inbox.get({ id: "not-a-uuid" }));

	// INB-GET-2.1
	expect(missing).toBe("NOT_FOUND");
	// INB-GET-2.2
	expect(malformed).toBe("BAD_REQUEST");
});
