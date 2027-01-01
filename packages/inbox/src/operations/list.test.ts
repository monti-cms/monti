import { afterEach, beforeEach, expect, it } from "vitest";
import { codesOf, gate, holdingAfter } from "../__test__/database";
import {
	block,
	imageDoc,
	inboxDb,
	memoryStorage,
	newEntry,
	newMedia,
	openSite,
	paragraph,
	type Site,
} from "../__test__/site";
import { inboxOf } from "../plugin";
import type { InboxListInput, InboxTagsInput } from "../types";

let site: Site;

beforeEach(async () => {
	site = await openSite(memoryStorage());
});

afterEach(async () => {
	await site.close();
});

/** `input`에 맞는 조각들의 제목(이름 순)과 전체 개수. */
async function found(input: InboxListInput): Promise<{ titles: (string | null)[]; total: number }> {
	const { items, total } = await site.inbox.list(input);
	return { titles: items.map((item) => item.title).sort(), total };
}

/** 제목이 `titles`인 조각만 찾았을 때의 결과. */
const only = (...titles: string[]) => ({ titles: titles.sort(), total: titles.length });

it("INB-LST-1 목록 조회는 본문 대신 앞부분 200자 발췌문과 첫 첨부 이미지 ID만 담은 요약을 돌려준다", async () => {
	const first = await newMedia(site.monti);
	const second = await newMedia(site.monti);
	const lines = [`😀${"가".repeat(99)}`, "나".repeat(49), "다".repeat(99)];
	await site.inbox.create({
		body: {
			blocks: [
				block("paragraph", {
					content: [
						{ type: "footnoteRef", id: "각주" },
						{ type: "text", text: lines[0] },
						{ type: "hardBreak" },
						{ type: "text", text: lines[1] },
					],
				}),
				block("file", { attrs: { mediaId: second } }),
				block("image"),
				block("image", { attrs: { src: "https://example.com/외부.png" } }),
				block("quote", { children: [paragraph(lines[2]), block("image", { attrs: { mediaId: first } })] }),
				block("image", { attrs: { mediaId: second } }),
			],
		},
	});

	const url = `https://example.com/${"a".repeat(230)}`;
	await site.inbox.create({ link: { url }, body: { blocks: [paragraph(url), paragraph("꼭 옮길 메모")] } });

	const [linked, ...items] = (await site.inbox.list()).items;

	// INB-LST-1.1
	expect(items.map((item) => ({ has_body: item.has_body, body: "body" in item }))).toEqual([
		{ has_body: true, body: false },
	]);
	// INB-LST-1.2
	expect(items[0].excerpt).toBe(`${lines[0]} ${lines[1]} ${"다".repeat(49)}`);
	// INB-LST-1.3
	expect(items[0].preview_media_id).toBe(first);
	// INB-LST-1.4
	expect(linked.excerpt).toBe("꼭 옮길 메모");
});

it("INB-LST-2 목록 조회는 정렬 기준·방향·페이지 크기·오프셋과 동률 보조 정렬을 지켜 같은 스냅샷에서 돌려준다", async () => {
	const at = (second: number) => new Date(Date.UTC(2027, 0, 1, 0, 0, second));
	const row = (digit: string, created: number, updated: number) => ({
		id: `${digit.repeat(8)}-0000-4000-8000-000000000000`,
		title: "메모",
		created_at: at(created),
		updated_at: at(updated),
	});
	const first = row("2", 1, 9);
	const second = row("3", 2, 5);
	const third = row("1", 3, 5);
	await inboxDb(site.db).insertInto("inbox.items").values([first, second, third]).execute();
	const held = gate();
	const holding = inboxOf(site.engine({ db: holdingAfter(site.db, /count\(/, held.pass) }));

	const ascending = await site.inbox.list({ sort: "updated_at", order: "asc" });
	const nextPage = await site.monti.transaction((tx) =>
		inboxOf(tx).list({ sort: "created_at", order: "desc", limit: 2, offset: 2 }),
	);
	// 개수를 센 직후에 더 새로운 조각이 끼어들어도 같은 스냅샷의 페이지를 돌려줘야 한다.
	const paging = holding.list({ limit: 2, offset: 0 });
	await Promise.race([held.reached, paging]);
	await inboxDb(site.db)
		.insertInto("inbox.items")
		.values(row("4", 4, 9))
		.execute();
	held.open();
	const page = await paging;

	// INB-LST-2.1
	expect([page, nextPage].map(({ items, total }) => ({ ids: items.map((item) => item.id), total }))).toEqual([
		{ ids: [third.id, second.id], total: 3 },
		{ ids: [first.id], total: 3 },
	]);
	// INB-LST-2.2
	expect({ ids: ascending.items.map((item) => item.id), total: ascending.total }).toEqual({
		ids: [third.id, second.id, first.id],
		total: 3,
	});
});

it("INB-LST-3 상태·태그·링크 유무·미디어 유무·연결된 글 조건으로 조각을 걸러 조회할 수 있다", async () => {
	const mediaId = await newMedia(site.monti);
	const [entry, otherEntry] = [await newEntry(site.monti), await newEntry(site.monti)];
	const url = "https://example.com";
	await site.inbox.create({ title: "보관 링크", status: "archived", link: { url }, tags: ["AI", "설계"] });
	await site.inbox.create({ title: "글 연결", tags: ["설계"], entries: [entry] });
	await site.inbox.create({ title: "다른 글 연결", tags: ["설계안"], entries: [otherEntry] });
	await site.inbox.create({ title: "글자 본문", body: { blocks: [block("quote", { children: [paragraph("글")] })] } });
	await site.inbox.create({ title: "이미지", body: imageDoc(mediaId) });
	await site.inbox.create({ title: "외부 이미지", body: { blocks: [block("image", { attrs: { src: url } })] } });
	await site.inbox.create({ title: "파일", body: { blocks: [block("file", { attrs: { src: url } })] } });
	const nested = [block("quote", { children: [block("paragraph", { attrs: { mediaId } })] })];
	await site.inbox.create({ title: "중첩 미디어", body: { blocks: nested } });
	const gallery = [block("paragraph", { attrs: { mediaIds: [mediaId] } })];
	await site.inbox.create({ title: "여러 미디어", body: { blocks: gallery } });

	const withMedia = await found({ has_media: true });
	const withoutMedia = await found({ has_media: false });
	const filtered = {
		status: await found({ status: "archived" }),
		tag: await found({ tag: "설계" }),
		tags: await found({ tags: ["AI", "설계안"] }),
		withLink: await found({ has_link: true }),
		withoutLink: await found({ has_link: false }),
		entry: await found({ ...entry, entry_id: entry.entry_id.toUpperCase() }),
		otherCollection: await found({ ...entry, collection: "notes" }),
		combined: await found({ status: "inbox", tag: "설계", has_link: false }),
	};

	// INB-LST-3.1
	expect(filtered).toEqual({
		status: only("보관 링크"),
		tag: only("보관 링크", "글 연결"),
		tags: only("보관 링크", "다른 글 연결"),
		withLink: only("보관 링크"),
		withoutLink: only(
			"글 연결",
			"다른 글 연결",
			"글자 본문",
			"이미지",
			"외부 이미지",
			"파일",
			"중첩 미디어",
			"여러 미디어",
		),
		entry: only("글 연결"),
		otherCollection: only(),
		combined: only("글 연결"),
	});
	// INB-LST-3.2
	expect({ withMedia, withoutMedia }).toEqual({
		withMedia: only("이미지", "외부 이미지", "파일", "중첩 미디어", "여러 미디어"),
		withoutMedia: only("보관 링크", "글 연결", "다른 글 연결", "글자 본문"),
	});
});

it("INB-LST-4 검색어는 제목·링크·태그와 본문 인라인 텍스트를 대소문자 무시로 찾고 특수 문자를 일반 문자로 다룬다", async () => {
	const url = "https://example.com/";
	await site.inbox.create({ title: "Design 제목" });
	await site.inbox.create({ title: "주소", link: { url: `${url}Article-Path` } });
	await site.inbox.create({ title: "링크 제목", link: { url, title: "Great Read" } });
	await site.inbox.create({ title: "링크 설명", link: { url, description: "Long Story" } });
	await site.inbox.create({ title: "태그", tags: ["다른 태그", "TypeScript"] });
	const table = block("table", { attrs: { rows: [[{ content: [{ type: "text", text: "표셀전용" }] }]] } });
	const nested = block("quote", { children: [paragraph("서식으로 Na", "nwin 글자")] });
	await site.inbox.create({ title: "본문", body: { blocks: [table, nested] } });
	for (const title of ["100% 달성", "100점 달성", "snake_case", "snake-case", "a\\b", "ab"]) {
		await site.inbox.create({ title });
	}

	const matched = {
		title: await found({ search: "dESIGN" }),
		linkUrl: await found({ search: "article-path" }),
		linkTitle: await found({ search: "great read" }),
		linkDescription: await found({ search: "long story" }),
		tag: await found({ search: "typescript" }),
		body: await found({ search: "서식으로 nanWIN" }),
		percent: await found({ search: "100% 달" }),
		underscore: await found({ search: "snake_case" }),
		backslash: await found({ search: "a\\b" }),
	};
	const unmatched = { blockKey: await found({ search: "paragraph" }), tableCell: await found({ search: "표셀전용" }) };

	// INB-LST-4.1
	expect(matched).toEqual({
		title: only("Design 제목"),
		linkUrl: only("주소"),
		linkTitle: only("링크 제목"),
		linkDescription: only("링크 설명"),
		tag: only("태그"),
		body: only("본문"),
		percent: only("100% 달성"),
		underscore: only("snake_case"),
		backslash: only("a\\b"),
	});
	// INB-LST-4.2
	expect(unmatched).toEqual({ blockKey: only(), tableCell: only() });
});

it("INB-LST-5 잘못된 필터·정렬·페이지·검색 입력이나 글 연결의 한쪽 값만으로는 목록을 조회할 수 없다", async () => {
	const invalid = [
		{ collection: "posts" },
		{ entry_id: "11111111-0000-4000-8000-000000000000" },
		{ status: "draft" },
		{ sort: "title" },
		{ order: "up" },
		{ limit: 0 },
		{ limit: 201 },
		{ limit: 1.5 },
		{ offset: -1 },
		{ offset: 2_147_483_648 },
		{ offset: 1.5 },
		{ search: "" },
		{ search: "가".repeat(201) },
	];

	const codes = await codesOf([
		...invalid.map((input) => () => site.inbox.list(input as InboxListInput)),
		() => site.inbox.tags({ status: "draft" } as unknown as InboxTagsInput),
	]);

	// INB-LST-5.1
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
});
