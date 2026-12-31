import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { createTestDatabase, type TestDatabase } from "../../__test__/database";
import { createMemoryStorage } from "../../__test__/memory-storage";
import { codeOf, overlap } from "../../__test__/race";
import { migrate } from "../../db/migrate";
import { initial } from "../../db/migrations/0001-initial";
import type { Database, MediaUsesTable } from "../../db/types";
import { createMonti } from "../../engine/engine";
import { defineWrite } from "../../engine/operation";
import type { Monti, Plugin } from "../../engine/types";
import type { Doc } from "../../rich-text/types";
import { trash } from "../trash/trash";
import { media } from "./media";
import { removePluginMediaUses, replacePluginMediaUses } from "./plugin-uses";

let testDb: TestDatabase;
let db: Kysely<Database>;

const core = { media, trash };
type Core = typeof core;

interface Source {
	source_kind: string;
	source_id: string;
}

interface ReplaceInput extends Source {
	field_path: string;
	doc: unknown;
	kept?: Doc;
}

/** 입력을 검사하지 않는 스키마: 잘못된 값도 도우미까지 그대로 닿아, 거절하는 쪽이 도우미임을 확인한다. */
const replace = defineWrite<ReplaceInput, null, Core>({
	input: z.custom<ReplaceInput>(),
	run: async ({ source_kind, source_id, field_path, doc, kept }, ctx) => {
		await replacePluginMediaUses(ctx, { source_kind, source_id }, field_path, doc, kept);
		return null;
	},
});
const remove = defineWrite<Source, null, Core>({
	input: z.custom<Source>(),
	run: async (source, ctx) => {
		await removePluginMediaUses(ctx, source);
		return null;
	},
});

/** 미디어 사용처를 쓰는 플러그인(`uses.replace`·`uses.remove`)을 더한 엔진. */
function montiOf() {
	const plugin: Plugin<Core> = { name: "inbox", operations: { uses: { replace, remove } } };
	const monti = createMonti(db, core, [plugin], {
		schema: { locales: ["ko"], collections: {} },
		config: { name: "Monti Blog", dev: false, storage: createMemoryStorage() },
		schemaFile: "unused-schema-file",
		configFile: "unused-config-file",
	});
	return monti as unknown as Monti<Core & { uses: { replace: typeof replace; remove: typeof remove } }>;
}

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", [initial]);
	db = testDb.db as Kysely<Database>;
});

afterEach(async () => {
	await testDb.drop();
});

/** 미디어 행을 테이블에 바로 넣고 그 `id`를 돌려준다. */
async function seedMedia(trashed = false): Promise<string> {
	const id = randomUUID();
	await db
		.insertInto("media")
		.values({
			id,
			key: randomUUID(),
			filename: "image.png",
			mime_type: "image/png",
			size: 1024,
			trashed_at: trashed ? new Date() : null,
		})
		.execute();
	return id;
}

/** `source`가 `field_path`에서 `media_id`를 쓰는 `media_uses` 행을 테이블에 바로 넣고 돌려준다. */
async function seedUse(source: Source, media_id: string, field_path = "body"): Promise<MediaUsesTable> {
	const use = { media_id, ...source, field_path };
	await db.insertInto("media_uses").values(use).execute();
	return use;
}

/** 새 UUID를 쓰는 `"inbox"` 출처. */
function inboxSource(): Source {
	return { source_kind: "inbox", source_id: randomUUID() };
}

/** 그 미디어를 참조하는 이미지 블록 하나로 된 본문. */
function imageDoc(mediaId: string): Doc {
	return { blocks: [{ id: "i1", type: "image", attrs: { mediaId } }] };
}

async function useRows() {
	return db.selectFrom("media_uses").selectAll().execute();
}

async function useRowsOf({ source_kind, source_id }: Source) {
	const rows = await useRows();
	return rows.filter((row) => row.source_kind === source_kind && row.source_id === source_id);
}

it("MED-USE-1 플러그인이 본문의 미디어 사용처를 등록하면 출처 ID가 소문자로 정규화되어 미디어 조회에 반영된다", async () => {
	const id = await seedMedia();
	const { source_kind, source_id } = inboxSource();
	const monti = montiOf();

	await monti.uses.replace({
		source_kind,
		source_id: source_id.toUpperCase(),
		field_path: "body",
		doc: imageDoc(id),
	});
	const { uses } = await monti.media.get({ id });

	// MED-USE-1.1
	expect(uses).toContainEqual({ source_kind: "inbox", source_id, field_path: "body" });
});

it("MED-USE-2 플러그인이 미디어 사용처를 교체하면 같은 출처의 이전 기록은 모두 바뀌고 다른 출처의 기록은 유지된다", async () => {
	const [first, second] = [await seedMedia(), await seedMedia()];
	const inbox = inboxSource();
	const notes = { ...inbox, source_kind: "notes" };
	await seedUse(inbox, first, "old_path");
	const notesUse = await seedUse(notes, first);

	await montiOf().uses.replace({ ...inbox, field_path: "body", doc: imageDoc(second) });
	const rows = await useRowsOf(inbox);

	// MED-USE-2.1
	expect(rows.filter((row) => row.media_id === first)).toEqual([]);
	// MED-USE-2.2
	expect(rows).toContainEqual({ media_id: second, ...inbox, field_path: "body" });
	// MED-USE-2.3
	expect(await useRowsOf(notes)).toEqual([notesUse]);
});

it("MED-USE-3 미디어 참조가 없는 본문으로 교체하면 해당 출처의 사용처가 모두 비워진다", async () => {
	const inbox = inboxSource();
	await seedUse(inbox, await seedMedia());
	const doc = { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };

	await montiOf().uses.replace({ ...inbox, field_path: "body", doc });

	// MED-USE-3.1
	expect(await useRowsOf(inbox)).toEqual([]);
});

it("MED-USE-4 플러그인이 미디어 사용처를 지우면 해당 출처의 기록만 사라지고 다른 출처는 남는다", async () => {
	const id = await seedMedia();
	const target = inboxSource();
	const others = [{ ...target, source_kind: "notes" }, inboxSource(), { ...inboxSource(), source_kind: "entry" }];
	await seedUse(target, id);
	const otherUses = [];
	for (const other of others) otherUses.push(await seedUse(other, id));

	await montiOf().uses.remove(target);
	const remaining = [];
	for (const other of others) remaining.push(...(await useRowsOf(other)));

	// MED-USE-4.1
	expect(await useRowsOf(target)).toEqual([]);
	// MED-USE-4.2
	expect(remaining).toEqual(otherUses);
});

/** 플러그인이 쓸 수 없는 출처 이름. */
const REJECTED_KINDS = ["entry", "template", "", " inbox "];

it("MED-USE-5 예약된 출처 이름이나 잘못된 출처·경로·본문으로는 플러그인 미디어 사용처를 기록할 수 없다", async () => {
	const id = await seedMedia();
	const valid = { ...inboxSource(), field_path: "body", doc: imageDoc(id) };
	const inputs: ReplaceInput[] = [
		...REJECTED_KINDS.map((source_kind) => ({ ...valid, source_kind })),
		{ ...valid, source_id: "not-a-uuid" },
		{ ...valid, field_path: "" },
		{ ...valid, field_path: " body " },
		{ ...valid, doc: { blocks: [{ id: "u1", type: "unknown", attrs: { mediaId: id } }] } },
	];
	const monti = montiOf();

	const codes = [];
	for (const input of inputs) codes.push(await codeOf(monti.uses.replace(input)));

	// MED-USE-5.1
	expect(codes).toEqual(inputs.map(() => "BAD_REQUEST"));
	// MED-USE-5.2
	expect(await useRows()).toEqual([]);
});

it("MED-USE-6 예약된 출처 이름이나 잘못된 출처로는 플러그인 미디어 사용처를 지울 수 없다", async () => {
	const entry = { source_kind: "entry", source_id: randomUUID() };
	const entryUse = await seedUse(entry, await seedMedia());
	const inputs: Source[] = [
		...REJECTED_KINDS.map((source_kind) => ({ ...entry, source_kind })),
		{ source_kind: "inbox", source_id: "not-a-uuid" },
	];
	const monti = montiOf();

	const codes = [];
	for (const input of inputs) codes.push(await codeOf(monti.uses.remove(input)));

	// MED-USE-6.1
	expect(codes).toEqual(inputs.map(() => "BAD_REQUEST"));
	// MED-USE-6.2
	expect(await useRows()).toEqual([entryUse]);
});

it("MED-USE-7 없거나 휴지통에 있는 미디어는 새로 등록할 수 없고 영구 삭제된 미디어는 기존 본문에 있었어도 등록할 수 없다", async () => {
	const [trashed, deleted] = [await seedMedia(true), await seedMedia(true)];
	const monti = montiOf();
	await monti.trash.delete({ id: deleted });
	const target = { ...inboxSource(), field_path: "body" };

	const codes = [
		await codeOf(monti.uses.replace({ ...target, doc: imageDoc(trashed) })),
		await codeOf(monti.uses.replace({ ...target, doc: imageDoc(randomUUID()) })),
		await codeOf(monti.uses.replace({ ...target, doc: imageDoc(deleted), kept: imageDoc(deleted) })),
	];

	// MED-USE-7.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// MED-USE-7.2
	expect(await useRows()).toEqual([]);
});

it("MED-USE-8 기존 본문에 이미 있던 휴지통 미디어는 그대로 둔 채 사용처를 갱신할 수 있다", async () => {
	const id = await seedMedia();
	const inbox = inboxSource();
	const monti = montiOf();
	const kept = imageDoc(id);
	await monti.uses.replace({ ...inbox, field_path: "body", doc: kept });
	await monti.trash.move({ id });
	const doc = {
		blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "Hello" }] }, ...kept.blocks],
	};

	await monti.uses.replace({ ...inbox, field_path: "body", doc, kept });

	// MED-USE-8.1
	expect(await useRowsOf(inbox)).toEqual([{ media_id: id, ...inbox, field_path: "body" }]);
});

/** 휴지통 미디어 하나와, 그 미디어를 담은 본문을 그대로 다시 저장하는 플러그인 항목의 교체 입력. */
async function seedKeptTrashed() {
	const id = await seedMedia(true);
	const inbox = inboxSource();
	await seedUse(inbox, id);
	return { id, input: { ...inbox, field_path: "body", doc: imageDoc(id), kept: imageDoc(id) } };
}

it("MED-USE-9 플러그인 미디어 사용처 교체와 미디어 영구 삭제가 동시에 실행되어도 삭제된 미디어의 고아 사용처나 DB 오류가 남지 않는다", async () => {
	const [deletedFirst, replacedFirst] = [await seedKeptTrashed(), await seedKeptTrashed()];
	const monti = montiOf();

	// 영구 삭제를 커밋 직전에 멈춰 두고 사용처 교체를 시작한다.
	const [removalA, replaceA] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.trash.delete({ id: deletedFirst.id });
				await hold();
			}),
		() => monti.uses.replace(deletedFirst.input),
	);
	// 반대로 사용처 교체를 커밋 직전에 멈춰 두고 영구 삭제를 시작한다.
	const [replaceB, removalB] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.uses.replace(replacedFirst.input);
				await hold();
			}),
		() => monti.trash.delete({ id: replacedFirst.id }),
	);

	// MED-USE-9.1
	expect([removalA.code, removalB.code]).toEqual([null, null]);
	// MED-USE-9.2
	expect([replaceA.code, replaceB.code]).toEqual(["BAD_REQUEST", null]);
	// MED-USE-9.3
	expect(await db.selectFrom("media").select("id").execute()).toEqual([]);
	// MED-USE-9.4
	expect(await useRows()).toEqual([]);
});

it("MED-USE-10 같은 출처의 사용처를 서로 다른 본문으로 동시에 교체해도 두 본문의 기록이 섞이지 않는다", async () => {
	const [first, second] = [await seedMedia(), await seedMedia()];
	const inbox = inboxSource();
	const monti = montiOf();
	const inputOf = (id: string) => ({ ...inbox, field_path: "body", doc: imageDoc(id) });

	// 첫 교체를 커밋 직전에 멈춰 두고 두 번째 교체를 시작한다.
	const runs = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.uses.replace(inputOf(first));
				await hold();
			}),
		() => monti.uses.replace(inputOf(second)),
	);
	const rows = await useRowsOf(inbox);

	// MED-USE-10.1
	expect(runs.map((run) => run.code)).toEqual([null, null]);
	// MED-USE-10.2
	expect([[first], [second]]).toContainEqual(rows.map((row) => row.media_id));
});
