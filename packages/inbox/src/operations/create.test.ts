import { randomUUID } from "node:crypto";
import type { Doc } from "@monti-cms/core";
import { afterEach, expect, it } from "vitest";
import { codesOf } from "../__test__/database";
import {
	block,
	imageDoc,
	itemRows,
	linkRows,
	memoryStorage,
	newEntry,
	newMedia,
	openSite,
	overlap,
	paragraph,
	type Site,
	trashedEntry,
	trashedMedia,
	useRows,
} from "../__test__/site";
import type { InboxCreateInput } from "../types";

let site: Site;

afterEach(async () => {
	await site.close();
});

/** 입력마다 `inbox.create`를 불러 끝난 코드들을 모은다. */
function createCodes(inputs: unknown[]): Promise<(string | null)[]> {
	return codesOf(inputs.map((input) => () => site.inbox.create(input as InboxCreateInput)));
}

const allBadRequest = (codes: unknown[]) => codes.map(() => "BAD_REQUEST");

/** 최상위를 1단계로 `depth`단계까지 중첩한 본문. */
function nestedDoc(depth: number): Doc {
	let inner = paragraph("가장 안쪽");
	for (let level = 1; level < depth; level += 1) inner = block("quote", { children: [inner] });
	return { blocks: [inner] };
}

it("INB-CRT-1 스토리지 없는 엔진에서도 링크만 있어도 조각을 저장할 수 있고 기본 상태는 인박스다", async () => {
	site = await openSite();

	const item = await site.inbox.create({ link: { url: "https://example.com/post", title: "참고 글" } });

	// INB-CRT-1.1
	expect(item.id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
	// INB-CRT-1.2
	expect(item).toStrictEqual({
		id: item.id,
		title: null,
		link: {
			url: "https://example.com/post",
			title: "참고 글",
			description: null,
			image: null,
			site_name: null,
		},
		excerpt: null,
		preview_media_id: null,
		has_body: false,
		tags: [],
		status: "inbox",
		pinned_at: null,
		entries: [],
		created_at: item.created_at,
		updated_at: item.updated_at,
	});
	// INB-CRT-1.3
	expect(await itemRows(site.db)).toMatchObject([{ id: item.id, link_url: "https://example.com/post" }]);
});

it("INB-CRT-2 제목이나 본문만으로도 조각을 만들 수 있고 공백 제목과 빈 본문은 비어 있는 것으로 정리된다", async () => {
	site = await openSite();

	const item = await site.inbox.create({ title: "  아이디어  ", body: { blocks: [] }, status: "archived" });

	// INB-CRT-2.1
	expect(item).toMatchObject({ title: "아이디어", status: "archived", has_body: false });
	// INB-CRT-2.2
	expect(item).not.toHaveProperty("body");
});

it("INB-CRT-3 조각 생성 시 태그 공백·중복과 글 연결 중복이 정리되어 저장된다", async () => {
	site = await openSite();
	const link = await newEntry(site.monti);

	const item = await site.inbox.create({
		title: "메모",
		tags: ["  설계 ", "AI", "설계"],
		entries: [{ ...link, entry_id: link.entry_id.toUpperCase() }, link],
	});

	// INB-CRT-3.1
	expect(item.tags).toEqual(["설계", "AI"]);
	// INB-CRT-3.2
	expect(item.entries).toEqual([link]);
	// INB-CRT-3.3
	expect(await linkRows(site.db)).toEqual([{ item_id: item.id, ...link }]);
});

it("INB-CRT-4 본문에 미디어를 담아 조각을 만들면 코어 미디어 사용처에 인박스 출처로 기록된다", async () => {
	site = await openSite(memoryStorage());
	const mediaId = await newMedia(site.monti);

	const item = await site.inbox.create({ body: imageDoc(mediaId.toUpperCase()) });

	const media = await site.monti.media.get({ id: mediaId });
	// INB-CRT-4.1
	expect(item).toMatchObject({ has_body: true, preview_media_id: mediaId });
	// INB-CRT-4.2
	expect(media.uses).toContainEqual(
		expect.objectContaining({ source_kind: "inbox", source_id: item.id, field_path: "body" }),
	);
});

it("INB-CRT-5 제목·링크·본문이 모두 비어 있는 조각은 만들 수 없다", async () => {
	site = await openSite();

	const codes = await createCodes([{}, { title: "   " }, { body: { blocks: [] } }]);

	// INB-CRT-5.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-5.2
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-CRT-6 허용되지 않은 주소 형식이나 제어 문자·길이 초과 주소로는 조각을 만들 수 없다", async () => {
	site = await openSite();
	const base = "https://example.com/";
	const invalid = [
		"javascript:alert(1)//https://example.com",
		"/relative/path",
		"https://",
		`${base}\u0000`,
		`${base}a\tb`,
		`${base}\u001f`,
		`${base}\u007f`,
		base.padEnd(2049, "a"),
	];

	const codes = await createCodes([
		...invalid.map((url) => ({ link: { url } })),
		...invalid.map((image) => ({ link: { url: base, image } })),
	]);

	// INB-CRT-6.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-6.2
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-CRT-7 빈 태그나 개수·길이 상한을 넘긴 태그로는 조각을 만들 수 없다", async () => {
	site = await openSite();
	const many = Array.from({ length: 31 }, (_, index) => `태그${index}`);

	const codes = await createCodes([["   "], ["가".repeat(51)], many].map((tags) => ({ title: "메모", tags })));

	// INB-CRT-7.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-7.2
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-CRT-8 본문 구조 규칙이나 중첩 깊이 한도를 어긴 본문으로는 조각을 만들 수 없다", async () => {
	site = await openSite();
	const bodies = [
		"본문",
		{ blocks: "본문" },
		{ blocks: [block("unknownBlock")] },
		imageDoc("not-a-uuid"),
		nestedDoc(33),
	];

	const codes = await createCodes(bodies.map((body) => ({ body })));

	// INB-CRT-8.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-8.2
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-CRT-9 없거나 휴지통에 있는 미디어는 새 조각 본문에 넣을 수 없다", async () => {
	site = await openSite(memoryStorage());
	const trashed = await trashedMedia(site.monti);

	const codes = await createCodes([{ body: imageDoc(trashed) }, { body: imageDoc(randomUUID()) }]);

	// INB-CRT-9.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-9.2
	expect(await itemRows(site.db)).toEqual([]);
	// INB-CRT-9.3
	expect(await useRows(site.db)).toEqual([]);
});

it("INB-CRT-10 없거나 휴지통에 있는 글이나 존재하지 않는 컬렉션은 새 조각에 연결할 수 없다", async () => {
	site = await openSite(memoryStorage());
	const trashed = await trashedEntry(site.monti);
	const mediaId = await newMedia(site.monti);

	const codes = await createCodes(
		[
			trashed,
			{ collection: "posts", entry_id: randomUUID() },
			{ collection: "missing", entry_id: randomUUID() },
			// 컬렉션이 아닌 코어 테이블의 활성 행도 글이 아니다.
			{ collection: "media", entry_id: mediaId },
		].map((link) => ({ title: "메모", entries: [link] })),
	);

	// INB-CRT-10.1
	expect(codes).toEqual(allBadRequest(codes));
	// INB-CRT-10.2
	expect(await itemRows(site.db)).toEqual([]);
	// INB-CRT-10.3
	expect(await linkRows(site.db)).toEqual([]);
});

it("INB-CRT-11 새 조각에 글을 연결하는 도중 그 글이 휴지통으로 이동하거나 영구 삭제되어도 고아 연결이 남지 않는다", async () => {
	site = await openSite();
	const link = await newEntry(site.monti);

	const order: string[] = [];
	// 글을 확인한 직후에 멈춰, 저장하기 전에 휴지통 이동과 영구 삭제가 끼어들게 한다.
	const [code] = await overlap(
		site,
		/from "posts"/,
		async (inbox) => {
			await inbox.create({ title: "메모", entries: [link] });
			order.push("create 성공");
		},
		async () => {
			await site.monti.trash.move({ id: link.entry_id });
			order.push("휴지통 이동");
			await site.monti.trash.delete({ id: link.entry_id });
			await site.monti.flushEvents();
		},
	);

	const links = await linkRows(site.db);
	// INB-CRT-11.1
	expect(["create 성공", "BAD_REQUEST"]).toContain(code ?? order[0]);
	// INB-CRT-11.2
	expect(links).toEqual([]);
});
