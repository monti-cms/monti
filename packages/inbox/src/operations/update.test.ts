import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Doc } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf, codesOf } from "../__test__/database";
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
import type { InboxItem, InboxUpdateInput } from "../types";

let site: Site;

beforeEach(async () => {
	site = await openSite(memoryStorage());
});

afterEach(async () => {
	await site.close();
});

/** 조각 `id`의 본문이 `mediaId`를 쓴다는 `media_uses` 행. */
const useOf = (id: string, mediaId: string) => ({
	media_id: mediaId,
	source_kind: "inbox",
	source_id: id,
	field_path: "body",
});

/** 이전 시각들보다 뒤인지, 순서대로. */
const isLater = (after: { updated_at: Date }[], before: { updated_at: Date }[]) =>
	after.map((item, index) => item.updated_at.getTime() > before[index].updated_at.getTime());

it("INB-UPD-1 단건 수정은 보낸 항목만 바꾸고 실제 변경이 없으면 수정 시각을 유지한다", async () => {
	const first = await newEntry(site.monti);
	const second = await newEntry(site.monti);
	// 키 순서가 DB의 `jsonb`와 다른 본문이다: 같은 본문을 다시 보내는 것은 변경이 아니다.
	const body: Doc = { blocks: [block("paragraph", { attrs: { zeta: 1, a: 2 } }), paragraph("본문")] };
	const { id, ...before } = await site.inbox.create({
		title: "제목",
		link: { url: "https://example.com", title: "링크" },
		body,
		tags: ["설계", "AI"],
		entries: [first, second],
	});

	const sameTitle = await site.inbox.update({ id, title: "제목" });
	const sameAll = await site.inbox.update({
		id,
		title: "제목",
		link: { url: "https://example.com", title: "링크" },
		body,
		tags: ["설계", "AI"],
		status: "inbox",
		entries: [second, first],
	});
	const changed = await site.inbox.update({ id, link: null, status: "archived", entries: [second, second] });
	const unlinked = await site.inbox.update({ id, entries: [] });

	// INB-UPD-1.1
	expect([sameTitle, sameAll]).toEqual([
		{ id, ...before },
		{ id, ...before },
	]);
	// INB-UPD-1.2
	expect({ ...changed, later: isLater([changed], [before]) }).toEqual({
		id,
		...before,
		link: null,
		status: "archived",
		entries: [second],
		updated_at: expect.any(Date),
		later: [true],
	});
	// INB-UPD-1.3
	expect({ entries: unlinked.entries, rows: await linkRows(site.db), later: isLater([unlinked], [changed]) }).toEqual({
		entries: [],
		rows: [],
		later: [true],
	});
});

it("INB-UPD-2 단건 수정에서 본문을 교체하거나 비우면 코어 미디어 사용처가 함께 동기화된다", async () => {
	const first = await newMedia(site.monti);
	const second = await newMedia(site.monti);
	const { id } = await site.inbox.create({ title: "제목", body: imageDoc(first) });

	await site.inbox.update({ id, body: imageDoc(second) });
	const usesAfterReplace = await useRows(site.db);
	const emptied = await site.inbox.update({ id, body: null });

	// INB-UPD-2.1
	expect(usesAfterReplace).toEqual([useOf(id, second)]);
	// INB-UPD-2.2
	expect({ body: "body" in emptied, uses: await useRows(site.db) }).toEqual({ body: false, uses: [] });
});

it("INB-UPD-3 다건 수정으로 여러 조각의 상태를 한 번에 바꾸면 바뀐 조각만 수정 시각이 갱신되고 요약 배열을 돌려준다", async () => {
	const body = { blocks: [paragraph("본문")] };
	const first = await site.inbox.create({ title: "첫 조각", body });
	const second = await site.inbox.create({ title: "둘째 조각", body });
	const archived = await site.inbox.create({ title: "보관 조각", status: "archived" });

	const items = await site.inbox.update({
		ids: [second.id, archived.id, first.id, second.id.toUpperCase()],
		status: "archived",
	});

	// INB-UPD-3.1
	expect(items.map((item) => ({ id: item.id, status: item.status, body: "body" in item }))).toEqual(
		[second, archived, first].map(({ id }) => ({ id, status: "archived", body: false })),
	);
	// INB-UPD-3.2
	expect(isLater([items[0], items[2]], [second, first])).toEqual([true, true]);
	// INB-UPD-3.3
	expect(items[1].updated_at).toEqual(archived.updated_at);
});

it("INB-UPD-11 글에 썼다는 표시는 글마다 따로 남고 생략하면 그대로이다", async () => {
	const first = await newEntry(site.monti);
	const second = await newEntry(site.monti);
	const third = await newEntry(site.monti);
	/** 세 글의 `used_at`, 첫째 · 둘째 · 셋째 글 차례로. 연결이 없으면 `undefined`다. */
	const usedAt = ({ entries }: InboxItem) =>
		[first, second, third].map(({ entry_id }) => entries.find((link) => link.entry_id === entry_id)?.used_at);

	const created = await site.inbox.create({ title: "조각", entries: [{ ...first, used: true }, second] });
	const { id } = created;
	const omitted = await site.inbox.update({ id, entries: [first, second] });
	const repeated = await site.inbox.update({
		id,
		entries: [
			{ ...first, used: true },
			{ ...second, used: false },
		],
	});
	const cleared = await site.inbox.update({ id, entries: [{ ...first, used: false }, second] });
	const marked = await site.inbox.update({
		id,
		entries: [first, { ...second, used: true }, { ...third, used: true }],
	});
	const listed = await site.inbox.list();

	// INB-UPD-11.1
	expect(usedAt(created)).toEqual([expect.any(Date), null, undefined]);
	// INB-UPD-11.2
	expect([omitted, repeated]).toEqual([created, created]);
	// INB-UPD-11.3
	expect({ used: usedAt(cleared), later: isLater([cleared], [created]) }).toEqual({
		used: [null, null, undefined],
		later: [true],
	});
	// INB-UPD-11.4
	expect({ used: usedAt(marked), later: isLater([marked], [cleared]) }).toEqual({
		used: [null, expect.any(Date), expect.any(Date)],
		later: [true],
	});
	// INB-UPD-11.5
	expect(listed.items[0].entries).toEqual(marked.entries);
});

it("INB-UPD-4 단건 수정에서 기대한 수정 시각이 다르거나 같은 시각으로 동시에 두 번 수정하면 하나만 성공한다", async () => {
	const { id, updated_at } = await site.inbox.create({ title: "처음" });
	const expected_updated_at = updated_at.toISOString().replace("Z", "+00:00");

	// 앞 수정이 저장하고 커밋하기 전에 뒤 수정이 겹치게 한다.
	const codes = await overlap(
		site,
		/update "inbox"\."items"/,
		(inbox) => inbox.update({ id, title: "앞 수정", expected_updated_at }),
		() => site.inbox.update({ id, title: "뒤 수정", expected_updated_at }),
	);

	const rows = await itemRows(site.db);
	// INB-UPD-4.1
	expect(codes).toEqual([null, "CONFLICT"]);
	// INB-UPD-4.2
	expect(rows.map((row) => row.title)).toEqual(["앞 수정"]);
});

it("INB-UPD-5 수정 결과 내용이 모두 비거나 잘못된 URL·태그·본문·단다건 혼합 입력은 거절한다", async () => {
	const { id } = await site.inbox.create({ title: "제목" });
	const before = await itemRows(site.db);
	const url = "https://example.com";
	const invalid = [
		{ id, title: null },
		{ id, link: { url: "javascript:alert(1)" } },
		{ id, link: { url, image: "/relative.png" } },
		{ id, tags: [" "] },
		{ id, body: { blocks: [block("unknownBlock")] } },
		{ id, ids: [id], status: "archived" },
		{ ids: [], status: "archived" },
		{ ids: Array.from({ length: 101 }, () => randomUUID()), status: "archived" },
		{ id: "not-a-uuid", title: "새 제목" },
		{ ids: ["not-a-uuid"], status: "archived" },
	];

	const codes = await codesOf(invalid.map((input) => () => site.inbox.update(input as InboxUpdateInput)));

	// INB-UPD-5.1
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
	// INB-UPD-5.2
	expect(await itemRows(site.db)).toEqual(before);
});

it("INB-UPD-6 없는 조각을 수정하려 하거나 다건 수정에 없는 ID가 섞여 있으면 아무것도 바뀌지 않는다", async () => {
	const { id } = await site.inbox.create({ title: "제목" });

	const codes = await codesOf([
		() => site.inbox.update({ id: randomUUID(), title: "새 제목" }),
		() => site.inbox.update({ ids: [id, randomUUID()], status: "archived" }),
	]);

	const rows = await itemRows(site.db);
	// INB-UPD-6.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
	// INB-UPD-6.2
	expect(rows.map((row) => row.status)).toEqual(["inbox"]);
});

it("INB-UPD-7 기존 본문에 있던 휴지통 미디어와 기존 글 연결은 유지할 수 있지만 새로 추가하는 비활성 대상은 거절한다", async () => {
	const mediaId = await newMedia(site.monti);
	const link = await newEntry(site.monti);
	const { id } = await site.inbox.create({ title: "제목", body: imageDoc(mediaId), entries: [link] });
	await site.monti.trash.move({ id: mediaId });
	await site.monti.trash.move({ id: link.entry_id });
	const newTrashedMedia = await trashedMedia(site.monti);
	const newTrashedEntry = await trashedEntry(site.monti);

	const kept = await codeOf(site.inbox.update({ id, title: "새 제목", body: imageDoc(mediaId), entries: [link] }));
	const rejected = await codesOf([
		() => site.inbox.update({ id, body: imageDoc(newTrashedMedia) }),
		() => site.inbox.update({ id, entries: [link, newTrashedEntry] }),
	]);

	// INB-UPD-7.1
	expect({ kept, uses: await useRows(site.db), links: await linkRows(site.db) }).toEqual({
		kept: null,
		uses: [useOf(id, mediaId)],
		links: [{ item_id: id, ...link }],
	});
	// INB-UPD-7.2
	expect(rejected).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});

it("INB-UPD-8 첨부 미디어가 영구 삭제된 조각도 조회와 본문 외 수정은 되지만 삭제된 미디어를 담은 본문 재저장은 거절한다", async () => {
	const mediaId = await newMedia(site.monti);
	const body = imageDoc(mediaId);
	const { id } = await site.inbox.create({ title: "제목", body });
	await site.monti.trash.move({ id: mediaId });
	await site.monti.trash.delete({ id: mediaId });

	const item = await site.inbox.get({ id });
	const { items } = await site.inbox.list();
	const uses = await useRows(site.db);
	const renamed = await site.inbox.update({ id, title: "새 제목" });
	const resaved = await codeOf(site.inbox.update({ id, body }));

	// INB-UPD-8.1
	expect({ uses, got: item.id, listed: items.map((listed) => listed.id) }).toEqual({ uses: [], got: id, listed: [id] });
	// INB-UPD-8.2
	expect(renamed.title).toBe("새 제목");
	// INB-UPD-8.3
	expect(resaved).toBe("BAD_REQUEST");
});

it("INB-UPD-9 여러 조각을 서로 반대 순서로 동시에 수정하고 삭제해도 교착 없이 일부만 처리되지 않는다", async () => {
	const first = await site.inbox.create({ title: "첫 조각" });
	const second = await site.inbox.create({ title: "둘째 조각" });

	// 수정이 두 조각을 잠근 채 멈춘 동안, 반대 순서의 삭제가 겹치게 한다.
	const [updated, deleted] = await overlap(
		site,
		/for update/,
		(inbox) => inbox.update({ ids: [first.id, second.id], status: "archived" }),
		() => site.inbox.delete({ ids: [second.id, first.id] }),
	);

	// INB-UPD-9.1
	expect(deleted).toBeNull();
	// INB-UPD-9.2
	expect([null, "NOT_FOUND"]).toContain(updated);
	// INB-UPD-9.3
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-UPD-10 고정한 조각은 목록 맨 앞에 오고 보관하면 고정이 풀린다", async () => {
	const ids: string[] = [];
	for (const title of ["첫째", "둘째", "셋째", "넷째"]) {
		ids.push((await site.inbox.create({ title })).id);
		await sleep(2);
	}
	const [first, second, third] = ids;
	const pin = async (id: string, pinned = true) => {
		const { pinned_at } = await site.inbox.update({ id, pinned });
		await sleep(2);
		return pinned_at;
	};
	const listed = async (order: "asc" | "desc") => (await site.inbox.list({ order })).items.map(({ title }) => title);

	const firstPinned = await pin(first);
	await pin(second);
	await pin(third);
	// INB-UPD-10.1
	expect([await listed("desc"), await listed("asc")]).toEqual([
		["셋째", "둘째", "첫째", "넷째"],
		["셋째", "둘째", "첫째", "넷째"],
	]);
	// INB-UPD-10.2
	expect([firstPinned, await pin(first), await pin(second, false)]).toEqual([expect.any(Date), firstPinned, null]);

	await pin(second);
	await site.inbox.update({ id: first, status: "archived" });
	await site.inbox.update({ ids: [second], status: "archived" });
	await site.inbox.promote({ ids: [third], collection: "articles", locale: "ko" });
	const { items } = await site.inbox.list({ status: "archived" });
	// INB-UPD-10.3
	expect(new Map(items.map((item) => [item.id, item.pinned_at]))).toEqual(
		new Map([
			[first, null],
			[second, null],
			[third, null],
		]),
	);
	// INB-UPD-10.4
	expect(await codeOf(site.inbox.update({ id: first, pinned: true }))).toBe("BAD_REQUEST");
});
