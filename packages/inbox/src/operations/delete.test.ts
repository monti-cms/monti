import { randomUUID } from "node:crypto";
import type { StorageAdapter } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { codesOf } from "../__test__/database";
import {
	imageDoc,
	itemRows,
	linkRows,
	memoryStorage,
	newEntry,
	newMedia,
	openSite,
	overlap,
	type Site,
	useRows,
} from "../__test__/site";
import type { InboxDeleteInput } from "../types";

let storage: StorageAdapter;
let site: Site;

beforeEach(async () => {
	storage = memoryStorage();
	site = await openSite(storage);
});

afterEach(async () => {
	await site.close();
});

it("INB-DEL-1 단건 또는 다건 삭제로 조각과 글 연결·미디어 사용처가 지워지고 미디어 파일은 그대로 남는다", async () => {
	const remove = vi.spyOn(storage, "remove");
	const mediaId = await newMedia(site.monti);
	const link = await newEntry(site.monti);
	const content = { body: imageDoc(mediaId), entries: [link] };
	const single = await site.inbox.create(content);
	const [first, second] = [await site.inbox.create(content), await site.inbox.create(content)];

	const results = [
		await site.inbox.delete({ id: single.id }),
		await site.inbox.delete({ ids: [first.id, second.id, first.id] }),
	];

	const media = await site.db.selectFrom("media").select("id").execute();
	const looseFiles = await site.db.selectFrom("loose_files").selectAll().execute();
	// INB-DEL-1.1
	expect(results).toEqual([undefined, undefined]);
	// INB-DEL-1.2
	expect({ items: await itemRows(site.db), links: await linkRows(site.db) }).toEqual({ items: [], links: [] });
	// INB-DEL-1.3
	expect(await useRows(site.db)).toEqual([]);
	// INB-DEL-1.4
	expect({ media, looseFiles, removed: remove.mock.calls }).toEqual({
		media: [{ id: mediaId }],
		looseFiles: [],
		removed: [],
	});
});

it("INB-DEL-2 삭제 대상 중 없는 조각이 하나라도 있으면 아무것도 지우지 않는다", async () => {
	const { id } = await site.inbox.create({ title: "제목" });

	const codes = await codesOf([
		() => site.inbox.delete({ id: randomUUID() }),
		() => site.inbox.delete({ ids: [id, randomUUID()] }),
	]);

	const rows = await itemRows(site.db);
	// INB-DEL-2.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
	// INB-DEL-2.2
	expect(rows.map((row) => row.id)).toEqual([id]);
});

it("INB-DEL-3 빈 목록·상한 초과 목록·잘못된 ID·단다건 혼합 입력으로는 삭제할 수 없다", async () => {
	const { id } = await site.inbox.create({ title: "제목" });
	const invalid = [
		{ ids: [] },
		{ ids: Array.from({ length: 101 }, () => randomUUID()) },
		{ id: "not-a-uuid" },
		{ ids: ["not-a-uuid"] },
		{ id, ids: [id] },
	];

	const codes = await codesOf(invalid.map((input) => () => site.inbox.delete(input as InboxDeleteInput)));

	const rows = await itemRows(site.db);
	// INB-DEL-3.1
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
	// INB-DEL-3.2
	expect(rows.map((row) => row.id)).toEqual([id]);
});

it("INB-DEL-4 같은 조각을 동시에 두 번 삭제하면 한쪽만 성공하고 나머지 한쪽은 없는 대상으로 거절한다", async () => {
	const { id } = await site.inbox.create({ title: "제목" });

	// 앞 삭제가 조각을 확인한 직후에 멈춘 동안 뒤 삭제가 겹치게 한다.
	const codes = await overlap(
		site,
		/select "id" from "inbox"\."items"/,
		(inbox) => inbox.delete({ id }),
		() => site.inbox.delete({ id }),
	);

	// INB-DEL-4.1
	expect(codes.toSorted()).toEqual(["NOT_FOUND", null]);
	// INB-DEL-4.2
	expect(await itemRows(site.db)).toEqual([]);
});
