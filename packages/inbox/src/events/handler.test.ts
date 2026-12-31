import type { MontiEvent } from "@monti-cms/core";
import { sql } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { linkRows, newEntry, openSite, type Site, siteSchema } from "../__test__/site";
import { inbox, inboxOf } from "../plugin";
import type { InboxEntryLink } from "../types";

let site: Site;

beforeEach(async () => {
	site = await openSite();
});

afterEach(async () => {
	await site.close();
});

/** 연결들을 순서와 상관없이 비교하도록 정렬한 표기. */
const sorted = (links: InboxEntryLink[]) => links.map((link) => `${link.collection}:${link.entry_id}`).sort();

const storedLinks = async () => sorted(await linkRows(site.db));

it("INB-EVT-1 글이 휴지통으로 이동해도 연결은 유지되고 글이나 폴더가 영구 삭제되면 사라진 글의 연결만 정리된다", async () => {
	const folder = await site.monti.folders.create({ scope: "notes", name: "폴더" });
	const direct = await newEntry(site.monti, "posts");
	const inFolder = await newEntry(site.monti, "notes", folder.id);
	const kept = await newEntry(site.monti, "posts");
	const item = await site.inbox.create({ title: "조각", entries: [direct, inFolder, kept] });
	const other = await site.inbox.create({ title: "다른 조각", entries: [kept] });

	await site.monti.trash.move({ id: direct.entry_id });
	await site.monti.trash.move({ id: folder.id });
	await site.monti.flushEvents();
	const afterMove = await site.inbox.get({ id: item.id });
	await site.monti.trash.delete({ ids: [direct.entry_id, folder.id] });
	await site.monti.flushEvents();
	const afterDelete = await site.inbox.get({ id: item.id });
	const otherAfter = await site.inbox.get({ id: other.id });

	// INB-EVT-1.1
	expect(sorted(afterMove.entries)).toEqual(sorted([direct, inFolder, kept]));
	// INB-EVT-1.2
	expect([afterDelete.entries, otherAfter.entries]).toEqual([[kept], [kept]]);
	// INB-EVT-1.3
	expect({
		later: afterDelete.updated_at > afterMove.updated_at,
		untouched: otherAfter.updated_at,
	}).toEqual({ later: true, untouched: other.updated_at });
});

it("INB-EVT-2 스키마에서 제거된 컬렉션의 연결은 정리되고 같은 이름으로 다시 만든 컬렉션의 새 글 연결은 보존된다", async () => {
	const removed = await newEntry(site.monti, "notes");
	const kept = await newEntry(site.monti, "posts");
	const item = await site.inbox.create({ title: "조각", entries: [removed, kept] });
	const { posts } = siteSchema.collections;

	await site.monti.schema.update({ collections: { posts } });
	await site.monti.flushEvents();
	const afterRemoval = await site.inbox.get({ id: item.id });
	await site.monti.schema.update({ collections: siteSchema.collections });
	const recreated = await newEntry(site.monti, "notes");
	await site.inbox.update({ id: item.id, entries: [kept, recreated] });
	await site.monti.schema.update({ collections: { ...siteSchema.collections, posts: { ...posts, label: "글" } } });
	await site.monti.flushEvents();

	// INB-EVT-2.1
	expect(afterRemoval.entries).toEqual([kept]);
	// INB-EVT-2.2
	expect(afterRemoval.updated_at.getTime()).toBeGreaterThan(item.updated_at.getTime());
	// INB-EVT-2.3
	expect(await storedLinks()).toEqual(sorted([kept, recreated]));
});

it("INB-EVT-3 이벤트 정리 중 오류가 나거나 오류 콜백이 없어도 코어 삭제와 후속 이벤트 처리가 계속된다", async () => {
	const onError = vi.fn<(error: unknown, event: MontiEvent) => void>();
	const throwing = vi.fn(() => {
		throw new Error("콜백 내부 오류");
	});
	const heard: string[] = [];
	const engines = [{ onError }, { onError: throwing }, undefined].map((options) =>
		site.engine({
			plugins: [
				inbox(options),
				{
					name: "다른 구독자",
					onEvent: (event) => {
						heard.push(event.operation);
					},
				},
			],
		}),
	);

	const outcomes: string[] = [];
	const remaining: string[][] = [];
	for (const monti of engines) {
		const [first, next] = [await newEntry(monti), await newEntry(monti)];
		await inboxOf(monti).create({ title: "조각", entries: [next] });
		await monti.flushEvents();
		heard.length = 0;
		await sql`alter table inbox.item_entries rename to hidden_entries`.execute(site.db);
		await monti.trash.move({ id: first.entry_id });
		await monti.trash.delete({ id: first.entry_id });
		await monti.flushEvents();
		outcomes.push(heard.join(" "));
		await sql`alter table inbox.hidden_entries rename to item_entries`.execute(site.db);
		await monti.trash.move({ id: next.entry_id });
		await monti.trash.delete({ id: next.entry_id });
		await monti.flushEvents();
		remaining.push(await storedLinks());
	}

	const failure = [expect.objectContaining({ code: "42P01" }), expect.objectContaining({ operation: "trash.delete" })];
	// INB-EVT-3.1
	expect(outcomes).toEqual(engines.map(() => "trash.move trash.delete"));
	// INB-EVT-3.2
	expect([onError.mock.calls, throwing.mock.calls]).toEqual([[failure], [failure]]);
	// INB-EVT-3.3
	expect(remaining).toEqual(engines.map(() => []));
});
