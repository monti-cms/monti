import { randomUUID } from "node:crypto";
import type { Block, BlockDefinition, Doc } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf, codesOf } from "../__test__/database";
import {
	block,
	entryIds,
	itemRows,
	linkRows,
	memoryStorage,
	newMedia,
	openSite,
	overlap,
	paragraph,
	type Site,
	useRows,
} from "../__test__/site";
import { inboxOf } from "../plugin";
import type { InboxPromoteInput } from "../types";

let site: Site;

beforeEach(async () => {
	site = await openSite(memoryStorage());
});

afterEach(async () => {
	await site.close();
});

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** 본문이 켜진 컬렉션에 승격하는 입력. */
const toArticles = (...ids: string[]): InboxPromoteInput => ({ ids, collection: "articles", locale: "ko" });

const text = (value: string) => ({ type: "text" as const, text: value });

/** `item_entries`의 모든 연결, 조각 ID 순서대로. */
const sortedLinks = async () => (await linkRows(site.db)).toSorted((a, b) => a.item_id.localeCompare(b.item_id));

/** 글 `entry_id`와 연결된 조각들의 `item_entries` 행, 조각 ID 순서대로. */
const linksOf = (entry_id: string, ids: string[]) =>
	ids
		.toSorted((a, b) => a.localeCompare(b))
		.map((item_id) => ({ item_id, collection: "articles", entry_id, used_at: null }));

/** 조각마다 저장된 상태와, 수정 시각이 `before`보다 뒤로 갔는지. `before` 순서대로다. */
async function changesOf(before: { id: string; updated_at: Date }[]) {
	const rows = await itemRows(site.db);
	return before.map(({ id, updated_at }) => {
		const row = rows.find((stored) => stored.id === id);
		return { status: row?.status, later: row !== undefined && row.updated_at > updated_at };
	});
}

/** 거절된 승격이 남겼을 수 있는 것: 두 컬렉션의 글, 글 연결, 조각 상태. */
async function leftovers() {
	return {
		entries: [...(await entryIds(site.db)), ...(await entryIds(site.db, "posts"))],
		links: await linkRows(site.db),
		statuses: (await itemRows(site.db)).map((row) => row.status),
	};
}

it("INB-PRM-1 선택한 조각들을 전달 순서대로 합쳐 새 초안을 만들고 원본 조각을 연결·보관한다", async () => {
	const first = await site.inbox.create({
		title: "첫 조각",
		link: { url: "https://example.com/a", title: "링크 제목" },
		body: { blocks: [paragraph("첫 본문")] },
	});
	const second = await site.inbox.create({
		link: { url: "https://example.com/b" },
		body: { blocks: [paragraph("둘째 본문")] },
	});

	const { entry, items, warnings } = await site.inbox.promote(toArticles(second.id, first.id));

	const stored = await site.monti.entries.get({ id: entry.id, draft: true });
	const id = expect.stringMatching(UUID);
	const linkTo = (href: string, label: string) => ({
		id,
		type: "paragraph",
		content: [{ ...text(label), marks: [{ type: "link", href }] }],
	});
	const ids = entry.body?.blocks.map((stored) => stored.id) ?? [];
	const original = [first, second].flatMap((item) => item.body?.blocks.map((stored) => stored.id) ?? []);
	// INB-PRM-1.1
	expect({ stored, all: await entryIds(site.db) }).toEqual({ stored: entry, all: [entry.id] });
	// INB-PRM-1.2
	expect({ blocks: entry.body?.blocks, reused: ids.filter((used) => original.includes(used)) }).toEqual({
		blocks: [
			linkTo("https://example.com/b", "https://example.com/b"),
			{ id, type: "paragraph", content: [text("둘째 본문")] },
			{ id, type: "heading", attrs: { level: 2 }, content: [text("첫 조각")] },
			linkTo("https://example.com/a", "링크 제목"),
			{ id, type: "paragraph", content: [text("첫 본문")] },
		],
		reused: [],
	});
	// INB-PRM-1.3
	expect(await sortedLinks()).toEqual(linksOf(entry.id, [first.id, second.id]));
	// INB-PRM-1.4
	expect(await changesOf([first, second])).toEqual([
		{ status: "archived", later: true },
		{ status: "archived", later: true },
	]);
	// INB-PRM-1.5
	expect({
		items,
		warnings,
		later: [items[0].updated_at > second.updated_at, items[1].updated_at > first.updated_at],
	}).toEqual({
		items: [second, first].map(({ body, ...summary }) => ({
			...summary,
			status: "archived",
			entries: [{ collection: "articles", entry_id: entry.id, used_at: null }],
			updated_at: expect.any(Date),
		})),
		warnings: [],
		later: [true, true],
	});
});

it("INB-PRM-2 직접 작성한 본문과 필드·슬러그·폴더를 넘겨 승격하면 그 내용으로 초안이 만들어진다", async () => {
	const folder = await site.monti.folders.create({ scope: "articles", name: "초안" });
	const { id } = await site.inbox.create({ title: "조각" });
	const written = {
		fields: { title: "직접 쓴 제목" },
		slug: "written",
		folder_id: folder.id,
		body: { blocks: [paragraph("직접 쓴 본문")] },
	};

	const { entry } = await site.inbox.promote({ ...toArticles(id), ...written, archive: false });

	// INB-PRM-2.1
	expect(await site.monti.entries.get({ id: entry.id, draft: true })).toMatchObject(written);
	// INB-PRM-2.2
	expect((await itemRows(site.db)).map((row) => row.status)).toEqual(["inbox"]);
	// INB-PRM-2.3
	expect(await linkRows(site.db)).toEqual([{ item_id: id, collection: "articles", entry_id: entry.id, used_at: null }]);
});

it("INB-PRM-3 보관을 끄거나 이미 보관된 조각을 승격해도 연결이 추가된 조각의 수정 시각이 갱신된다", async () => {
	const open = await site.inbox.create({ title: "인박스 조각" });
	const archived = await site.inbox.create({ title: "보관 조각", status: "archived" });

	await site.inbox.promote({ ...toArticles(open.id), archive: false });
	await site.inbox.promote(toArticles(archived.id));

	const [openChange, archivedChange] = await changesOf([open, archived]);
	// INB-PRM-3.1
	expect(openChange).toEqual({ status: "inbox", later: true });
	// INB-PRM-3.2
	expect(archivedChange).toEqual({ status: "archived", later: true });
});

it("INB-PRM-4 승격 시 블록 ID가 새로 발급되어도 각주 참조가 같은 조각의 각주 블록을 계속 가리킨다", async () => {
	const ref = (id: string) => ({ type: "footnoteRef" as const, id });
	/** 두 조각이 같은 블록 ID를 쓴다. 각주는 참조보다 뒤에 있다. */
	const noted = (note: string): Doc => ({
		blocks: [
			{
				id: "quote",
				type: "quote",
				children: [{ id: "inner", type: "paragraph", content: [text("인용"), ref("note")] }],
			},
			{ id: "table", type: "table", attrs: { rows: [[[text("칸")], [ref("note")]]], header: true } },
			{ id: "note", type: "footnote", content: [text(note)] },
		],
	});
	const first = await site.inbox.create({ body: noted("첫 각주") });
	const second = await site.inbox.create({ body: noted("둘째 각주") });

	const { entry } = await site.inbox.promote(toArticles(first.id, second.id));

	const blocks = entry.body?.blocks ?? [];
	const idsOf = (list: Block[]): string[] => list.flatMap((item) => [item.id, ...idsOf(item.children ?? [])]);
	const ids = idsOf(blocks);
	const noteId = (note: string) => blocks.find((item) => JSON.stringify(item.content)?.includes(note))?.id ?? "없음";
	const withNote = (id: string) => [
		{ type: "quote", children: [{ content: [text("인용"), ref(id)] }] },
		{ type: "table", attrs: { rows: [[[text("칸")], [ref(id)]]], header: true } },
		{ type: "footnote", id },
	];
	// INB-PRM-4.1
	expect({ unique: new Set(ids).size, valid: ids.filter((id) => UUID.test(id)).length }).toEqual({
		unique: 8,
		valid: 8,
	});
	// INB-PRM-4.2
	expect(blocks).toMatchObject([...withNote(noteId("첫 각주")), ...withNote(noteId("둘째 각주"))]);
});

it("INB-PRM-5 승격 시험 실행은 결과를 미리 계산해 돌려주고 DB에는 아무것도 남기지 않는다", async () => {
	const { id } = await site.inbox.create({ title: "조각" });

	const result = await site.monti.dryRun(async (tx) => inboxOf(tx).promote(toArticles(id)));

	const { entries, ...items } = await leftovers();
	// INB-PRM-5.1
	expect(result).toMatchObject({
		entry: { collection: "articles", body: { blocks: [{ type: "heading" }] } },
		items: [{ id, status: "archived" }],
		warnings: [],
	});
	// INB-PRM-5.2
	expect(entries).toEqual([]);
	// INB-PRM-5.3
	expect(items).toEqual({ links: [], statuses: ["inbox"] });
});

it("INB-PRM-17 본문에 이미 같은 주소의 링크가 있는 조각은 초안에 그 링크를 한 번만 넣는다", async () => {
	const linkText = (href: string) => ({ ...text(href), marks: [{ type: "link", href }] });
	const link = { url: "https://example.com/a", title: "링크 제목" };
	const bodies: Block[] = [
		{ id: randomUUID(), type: "paragraph", content: [linkText(link.url)] },
		{ id: randomUUID(), type: "table", attrs: { rows: [[[linkText(link.url)]]] } },
		{ id: randomUUID(), type: "paragraph", content: [linkText("https://example.com/b")] },
	];
	const ids: string[] = [];
	for (const body of bodies) ids.push((await site.inbox.create({ link, body: { blocks: [body] } })).id);

	const { entry } = await site.inbox.promote(toArticles(...ids));

	const [paragraphLink, tableLink, otherLink] = bodies.map((body) => ({ ...body, id: expect.stringMatching(UUID) }));
	// INB-PRM-17.1
	expect(entry.body?.blocks).toEqual([
		paragraphLink,
		tableLink,
		{
			id: expect.stringMatching(UUID),
			type: "paragraph",
			content: [{ ...text("링크 제목"), marks: [{ type: "link", href: link.url }] }],
		},
		otherLink,
	]);
});

it("INB-PRM-6 본문이 꺼진 컬렉션으로 승격하면 본문과 제목·링크 본문화를 건너뛰고 경고를 돌려준다", async () => {
	const { id } = await site.inbox.create({ title: "조각", link: { url: "https://example.com" } });

	const { entry, warnings } = await site.inbox.promote({ ids: [id], collection: "posts", locale: "ko" });

	// INB-PRM-6.1
	expect("body" in (await site.monti.entries.get({ id: entry.id, draft: true }))).toBe(false);
	// INB-PRM-6.2
	expect(warnings).toEqual([{ kind: "dropped_body" }]);
	// INB-PRM-6.3
	expect(await leftovers()).toEqual({
		entries: [entry.id],
		links: [{ item_id: id, collection: "posts", entry_id: entry.id, used_at: null }],
		statuses: ["archived"],
	});
});

it("INB-PRM-7 본문이 꺼진 컬렉션에 직접 본문을 넘기거나 잘못된 본문을 직접 넘기면 승격할 수 없다", async () => {
	const { id } = await site.inbox.create({ title: "조각" });
	const unknown = { blocks: [block("unknown")] };

	const codes = await codesOf([
		() => site.inbox.promote({ ...toArticles(id), collection: "posts", body: { blocks: [paragraph("본문")] } }),
		() => site.inbox.promote({ ...toArticles(id), body: unknown }),
	]);

	const { entries, ...items } = await leftovers();
	// INB-PRM-7.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// INB-PRM-7.2
	expect(entries).toEqual([]);
	// INB-PRM-7.3
	expect(items).toEqual({ links: [], statuses: ["inbox"] });
});

it("INB-PRM-8 승격할 조각에 휴지통 이동이나 영구 삭제된 미디어가 있으면 해당 참조만 제거하고 활성 미디어는 새 글에도 기록한다", async () => {
	const kept = await newMedia(site.monti);
	const trashed = await newMedia(site.monti);
	const deleted = await newMedia(site.monti);
	const image = (mediaId: string) => block("image", { attrs: { mediaId, alt: "설명" } });
	const gallery = block("divider", { attrs: { mediaIds: [trashed, kept.toUpperCase(), deleted], columns: 2 } });
	const { id: item_id } = await site.inbox.create({
		body: {
			blocks: [image(kept), image(trashed.toUpperCase()), block("quote", { children: [image(deleted)] }), gallery],
		},
	});
	await site.monti.trash.move({ id: trashed });
	await site.monti.trash.move({ id: deleted });
	await site.monti.trash.delete({ id: deleted });
	const usesBefore = await useRows(site.db);

	const { entry, warnings } = await site.inbox.promote(toArticles(item_id));

	const attrsOf = ({ attrs, children }: Block) => ({ attrs, children: children?.map((child) => child.attrs) });
	const uses = await useRows(site.db);
	// INB-PRM-8.1
	expect(entry.body?.blocks.map(attrsOf)).toEqual([
		{ attrs: { mediaId: kept, alt: "설명" } },
		{ attrs: { alt: "설명" } },
		{ children: [{ alt: "설명" }] },
		{ attrs: { mediaIds: [kept.toUpperCase()], columns: 2 } },
	]);
	// INB-PRM-8.2
	expect(warnings).toEqual(
		[trashed, deleted].map((refId) => ({ kind: "dropped_reference", item_id, path: "body", refId })),
	);
	// INB-PRM-8.3
	expect({
		hadInboxUses: usesBefore.length > 0,
		added: uses.filter((use) => use.source_kind === "entry"),
		rest: uses.filter((use) => use.source_kind !== "entry"),
	}).toEqual({
		hadInboxUses: true,
		added: [{ media_id: kept, source_kind: "entry", source_id: entry.id, field_path: "body" }],
		rest: usesBefore,
	});
});

const callout: BlockDefinition = { type: "callout", holds: "text" };

/** 커스텀 블록이 등록된 엔진에서 저장한 조각. `site`의 엔진은 그 블록을 모른다. */
function customItem() {
	const custom = inboxOf(site.engine({ blocks: [callout] }));
	return custom.create({ body: { blocks: [block("callout", { content: [text("강조")] })] } });
}

const incompatible = (item_id: string) => ({
	kind: "incompatible_body",
	item_id,
	issues: [{ path: "blocks[0].type", message: expect.stringContaining("callout") }],
});

it("INB-PRM-9 여러 조각 중 일부만 현재 블록 규칙과 맞지 않으면 그 조각 본문만 건너뛰고 자동 보관하지 않는다", async () => {
	const custom = await customItem();
	const plain = await site.inbox.create({ body: { blocks: [paragraph("정상 본문")] } });

	const { entry, warnings } = await site.inbox.promote(toArticles(custom.id, plain.id));

	const changes = await changesOf([custom, plain]);
	// INB-PRM-9.1
	expect(entry.body?.blocks).toMatchObject([{ type: "paragraph", content: [text("정상 본문")] }]);
	// INB-PRM-9.2
	expect(warnings).toEqual([incompatible(custom.id)]);
	// INB-PRM-9.3
	expect(changes.map(({ status }) => status)).toEqual(["inbox", "archived"]);
	// INB-PRM-9.4
	expect({ links: await sortedLinks(), later: changes.map(({ later }) => later) }).toEqual({
		links: linksOf(entry.id, [custom.id, plain.id]),
		later: [true, true],
	});
});

it("INB-PRM-10 승격할 조각 본문이 모두 현재 블록 규칙과 맞지 않으면 본문 없는 초안을 만들고 자동 보관하지 않는다", async () => {
	const custom = await customItem();

	const { entry, warnings } = await site.inbox.promote(toArticles(custom.id));

	// INB-PRM-10.1
	expect("body" in (await site.monti.entries.get({ id: entry.id, draft: true }))).toBe(false);
	// INB-PRM-10.2
	expect(warnings).toEqual([incompatible(custom.id)]);
	// INB-PRM-10.3
	expect({ links: await sortedLinks(), changes: await changesOf([custom]) }).toEqual({
		links: linksOf(entry.id, [custom.id]),
		changes: [{ status: "inbox", later: true }],
	});
});

it("INB-PRM-11 최대 50개까지 승격할 수 있고 빈 목록·중복 ID·50개 초과·없는 컬렉션이나 언어는 거절한다", async () => {
	const ids: string[] = [];
	for (let index = 0; index < 51; index += 1) ids.push((await site.inbox.create({ title: `조각 ${index}` })).id);
	const [id] = ids;

	const promoted = await site.inbox.promote(toArticles(...ids.slice(0, 50)));
	const before = await leftovers();
	const codes = await codesOf(
		[
			toArticles(),
			toArticles(id, id.toUpperCase()),
			toArticles(...ids),
			{ ...toArticles(id), collection: "missing" },
			{ ...toArticles(id), locale: "fr" },
		].map((input) => () => site.inbox.promote(input)),
	);

	// INB-PRM-11.1
	expect(promoted.items.map((item) => item.id)).toEqual(ids.slice(0, 50));
	// INB-PRM-11.2
	expect({ codes, after: await leftovers() }).toEqual({ codes: codes.map(() => "BAD_REQUEST"), after: before });
});

it("INB-PRM-12 승격 대상 중 없는 조각이 하나라도 있으면 초안을 만들지 않고 전체를 거절한다", async () => {
	const { id } = await site.inbox.create({ title: "조각" });

	const code = await codeOf(site.inbox.promote(toArticles(id, randomUUID())));

	const { entries, ...items } = await leftovers();
	// INB-PRM-12.1
	expect(code).toBe("NOT_FOUND");
	// INB-PRM-12.2
	expect(entries).toEqual([]);
	// INB-PRM-12.3
	expect(items).toEqual({ links: [], statuses: ["inbox"] });
});

it("INB-PRM-13 같은 컬렉션·언어에 같은 슬러그의 활성 초안이 이미 있으면 승격이 충돌로 거절되고 조각도 바뀌지 않는다", async () => {
	await site.monti.entries.create({ collection: "articles", locale: "ko", slug: "dup-slug" });
	const { id } = await site.inbox.create({ title: "조각" });

	const code = await codeOf(site.inbox.promote({ ...toArticles(id), slug: "dup-slug" }));

	const { entries, ...items } = await leftovers();
	// INB-PRM-13.1
	expect(code).toBe("CONFLICT");
	// INB-PRM-13.2
	expect(items).toEqual({ links: [], statuses: ["inbox"] });
});

/** 앞 승격이 글을 만든 직후 커밋하기 전에 멈추게 하는 문장. */
const ENTRY_INSERTED = /insert into "articles"/;

it("INB-PRM-14 같은 조각을 동시에 두 번 승격할 때 슬러그가 없으면 두 초안이 모두 연결되고 같은 슬러그면 한쪽만 성공한다", async () => {
	const free = await site.inbox.create({ title: "슬러그 없음 대상" });
	const slugged = await site.inbox.create({ title: "같은 슬러그 대상" });
	const twice = (input: InboxPromoteInput) =>
		overlap(
			site,
			ENTRY_INSERTED,
			(inbox) => inbox.promote(input),
			() => site.inbox.promote(input),
		);

	const freeCodes = await twice(toArticles(free.id));
	const freeEntries = await entryIds(site.db);
	const freeLinks = await linkRows(site.db);
	const sluggedCodes = await twice({ ...toArticles(slugged.id), slug: "same" });

	const sluggedEntries = (await entryIds(site.db)).filter((id) => !freeEntries.includes(id));
	const sluggedLinks = (await linkRows(site.db)).filter((link) => link.item_id === slugged.id);
	// INB-PRM-14.1
	expect({ freeCodes, entries: freeEntries.length, links: freeLinks.map((link) => link.entry_id).sort() }).toEqual({
		freeCodes: [null, null],
		entries: 2,
		links: freeEntries.toSorted(),
	});
	// INB-PRM-14.2
	expect({
		codes: sluggedCodes.toSorted(),
		entries: sluggedEntries.length,
		links: sluggedLinks.map((link) => link.entry_id),
	}).toEqual({ codes: ["CONFLICT", null], entries: 1, links: sluggedEntries });
});

it("INB-PRM-15 같은 조각 묶음에 서로 반대 순서의 승격과 다건 삭제가 동시에 들어와도 교착 없이 원자적으로 처리된다", async () => {
	/** 새 조각 둘과, 그 둘을 서로 반대 순서로 다루는 승격과 삭제의 입력. */
	const pair = async () => {
		const first = await site.inbox.create({ title: "조각1" });
		const second = await site.inbox.create({ title: "조각2" });
		return { promoted: toArticles(first.id, second.id), deleted: { ids: [second.id, first.id] } };
	};

	// 앞선 쪽이 두 조각을 잠근 채 멈춘 동안 뒤의 쪽이 겹치게 한다. 두 순서를 모두 본다.
	const early = await pair();
	const [promotedFirst, deletedSecond] = await overlap(
		site,
		/for update/,
		(inbox) => inbox.promote(early.promoted),
		() => site.inbox.delete(early.deleted),
	);
	const entriesAfterFirst = (await entryIds(site.db)).length;
	const late = await pair();
	const [deletedFirst, promotedSecond] = await overlap(
		site,
		/for update/,
		(inbox) => inbox.delete(late.deleted),
		() => site.inbox.promote(late.promoted),
	);
	const entriesAfterSecond = (await entryIds(site.db)).length - entriesAfterFirst;

	// INB-PRM-15.1
	expect({ codes: [deletedSecond, deletedFirst], rows: await itemRows(site.db) }).toEqual({
		codes: [null, null],
		rows: [],
	});
	// INB-PRM-15.2
	expect([
		{ code: promotedFirst, entries: entriesAfterFirst },
		{ code: promotedSecond, entries: entriesAfterSecond },
	]).toEqual([
		{ code: null, entries: 1 },
		{ code: "NOT_FOUND", entries: 0 },
	]);
	// INB-PRM-15.3
	expect(await linkRows(site.db)).toEqual([]);
});

it("INB-PRM-16 승격과 대상 폴더의 휴지통 이동이 겹쳐 글 생성이 거절되면 조각의 연결과 상태도 바뀌지 않는다", async () => {
	const { id } = await site.inbox.create({ title: "조각" });
	const closing = await site.monti.folders.create({ scope: "articles", name: "먼저 버릴 폴더" });
	const filled = await site.monti.folders.create({ scope: "articles", name: "먼저 채울 폴더" });

	// 휴지통 이동이 폴더를 버리고 커밋하기 전에 승격이 겹친다.
	const [, refused] = await overlap(
		site,
		/update "folders"/,
		(_inbox, monti) => monti.trash.move({ id: closing.id }),
		() => site.inbox.promote({ ...toArticles(id), folder_id: closing.id }),
	);
	const afterRefusal = await leftovers();
	// 승격이 글을 만들고 커밋하기 전에 휴지통 이동이 겹친다.
	const [promoted, moved] = await overlap(
		site,
		ENTRY_INSERTED,
		(inbox) => inbox.promote({ ...toArticles(id), folder_id: filled.id }),
		() => site.monti.trash.move({ id: filled.id }),
	);

	const [entry_id] = await entryIds(site.db);
	const visible = await codeOf(site.monti.entries.get({ id: entry_id, draft: true }));
	// INB-PRM-16.1
	expect({ refused, afterRefusal }).toEqual({
		refused: "BAD_REQUEST",
		afterRefusal: { entries: [], links: [], statuses: ["inbox"] },
	});
	// INB-PRM-16.2
	expect({ promoted, moved, visible, links: await linkRows(site.db) }).toEqual({
		promoted: null,
		moved: null,
		visible: "NOT_FOUND",
		links: [{ item_id: id, collection: "articles", entry_id, used_at: null }],
	});
});
