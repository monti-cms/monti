import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	type Database,
	type Doc,
	MontiError,
	type MontiEvent,
	migrateMonti,
	type Schema,
	specOf,
	startMonti,
} from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
	codeOf,
	connectDb,
	createTestDatabase,
	gate,
	holdingAfter,
	type TestDatabase,
	testServer,
	waitForLockWaits,
} from "../__test__/database";
import { reviewedPublication } from "../__test__/publication";
import { revisions, revisionsOf } from "../plugin";
import type { RevisionsDatabase } from "../types";

const schema: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: {
			body: true,
			fields: { title: { type: "text" } },
		},
		notes: {
			body: false,
			fields: { title: { type: "text" } },
		},
	},
};

const paragraph = (text: string): Doc => ({
	blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text }] }],
});

let testDb: TestDatabase;
let dir: string;
let schemaFile: string;
let configFile: string;

beforeEach(async () => {
	testDb = await createTestDatabase();
	dir = await mkdtemp(path.join(tmpdir(), "monti-rev-ops-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default ${JSON.stringify(schema)};\n`);
	await writeFile(configFile, `export default { name: "테스트 사이트", dev: true };\n`);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true, force: true });
});

async function setup(db: Kysely<Database> = testDb.db) {
	const plugin = revisions();
	const config = { name: "테스트 사이트", dev: true, plugins: [plugin] };
	await migrateMonti({ db, schema, config });
	const monti = startMonti({ db, schema, config, schemaFile, configFile });
	return { monti, plugin };
}

function revisionsDb(db: Kysely<Database> = testDb.db) {
	return db.$extendTables<RevisionsDatabase>();
}

function insertRevisionRow(
	db: Kysely<Database>,
	row: {
		id?: string;
		entry_id: string;
		collection?: string;
		locale: string;
		version: number;
		slug?: string;
		created_at?: Date;
	},
) {
	const id = row.id ?? randomUUID();
	return revisionsDb(db)
		.insertInto("revisions.revisions")
		.values({
			id,
			entry_id: row.entry_id,
			collection: row.collection ?? "posts",
			locale: row.locale,
			version: row.version,
			slug: row.slug ?? `slug-v${row.version}`,
			fields: JSON.stringify({ title: `제목 v${row.version}` }),
			body: JSON.stringify(paragraph(`본문 v${row.version}`)),
			published_at: new Date("2026-01-01T00:00:00.000Z"),
			...(row.created_at !== undefined ? { created_at: row.created_at } : {}),
		})
		.returningAll()
		.executeTakeFirstOrThrow();
}

it("REV-LST-1 특정 글과 언어의 발행 이력 요약 목록과 전체 개수를 최신순으로 조회한다", async () => {
	const { monti } = await setup();
	const target = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "target-ko",
		fields: { title: "v1" },
		body: paragraph("본문 1"),
	});
	await monti.entries.addLocale({
		id: target.id,
		locale: "en",
		slug: "target-en",
		fields: { title: "en 1" },
		body: paragraph("Body 1"),
	});
	const other = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "other-ko",
		fields: { title: "다른 글" },
		body: paragraph("다른 본문"),
	});
	for (const n of [1, 2, 3]) {
		await monti.entries.update({ id: target.id, locale: "ko", fields: { title: `v${n}` } });
		await monti.entries.publish(await reviewedPublication(monti, target.id, "ko"));
	}
	await monti.entries.publish(await reviewedPublication(monti, target.id, "en"));
	await monti.entries.publish(await reviewedPublication(monti, other.id, "ko"));
	await monti.flushEvents();

	const result = await revisionsOf(monti).list({ entry_id: target.id, locale: "ko" });

	// REV-LST-1.1
	expect(result.total).toBe(3);
	// REV-LST-1.2
	expect(result.items.map((item) => [item.entry_id, item.locale, item.version])).toEqual([
		[target.id, "ko", 3],
		[target.id, "ko", 2],
		[target.id, "ko", 1],
	]);
	// REV-LST-1.3
	expect(result.items.map((item) => Object.keys(item).sort())).toEqual(
		Array(3).fill(["collection", "created_at", "entry_id", "id", "locale", "published_at", "slug", "version"]),
	);
});

it("REV-LST-2 언어를 지정하지 않으면 그 글의 모든 언어 이력을 최신 기록순으로 함께 조회한다", async () => {
	const { monti } = await setup();
	const entryId = randomUUID();
	await insertRevisionRow(testDb.db, {
		entry_id: entryId,
		locale: "ko",
		version: 1,
		created_at: new Date("2026-01-01T00:00:01.000Z"),
	});
	await insertRevisionRow(testDb.db, {
		entry_id: entryId,
		locale: "ko",
		version: 2,
		created_at: new Date("2026-01-01T00:00:02.000Z"),
	});
	await insertRevisionRow(testDb.db, {
		entry_id: entryId,
		locale: "en",
		version: 1,
		created_at: new Date("2026-01-01T00:00:03.000Z"),
	});

	const result = await revisionsOf(monti).list({ entry_id: entryId });

	// REV-LST-2.1
	expect(result.total).toBe(3);
	// REV-LST-2.2
	expect(result.items.map((item) => [item.locale, item.version])).toEqual([
		["en", 1],
		["ko", 2],
		["ko", 1],
	]);
});

it("REV-LST-3 정렬 방향과 페이지 범위를 지정해 일부 이력만 끊어 조회할 수 있다", async () => {
	const { monti } = await setup();
	const entryId = randomUUID();
	for (const version of [1, 2, 3, 4]) {
		await insertRevisionRow(testDb.db, { entry_id: entryId, locale: "ko", version });
	}

	const result = await revisionsOf(monti).list({
		entry_id: entryId,
		locale: "ko",
		order: "asc",
		limit: 2,
		offset: 1,
	});

	// REV-LST-3.1
	expect(result.total).toBe(4);
	// REV-LST-3.2
	expect(result.items.map((item) => item.version)).toEqual([2, 3]);
});

it("REV-LST-4 이력이 없는 글 ID로 조회하면 빈 목록을 돌려준다", async () => {
	const { monti } = await setup();

	const result = await revisionsOf(monti).list({ entry_id: randomUUID() });

	// REV-LST-4.1
	expect(result).toEqual({ items: [], total: 0 });
});

it("REV-LST-5 잘못된 글 ID나 허용 범위 밖의 페이지·정렬 조건은 거절한다", async () => {
	const { monti } = await setup();
	const validId = randomUUID();
	const client = revisionsOf(monti);
	const rawList = (input: unknown) => (client.list as (arg: unknown) => Promise<unknown>)(input);
	const invalid = [
		{ entry_id: "not-a-uuid" },
		{ entry_id: validId, limit: 0 },
		{ entry_id: validId, limit: 201 },
		{ entry_id: validId, limit: 1.5 },
		{ entry_id: validId, offset: -1 },
		{ entry_id: validId, offset: 2_147_483_648 },
		{ entry_id: validId, order: "sideways" },
	];

	const codes = await Promise.all(invalid.map((input) => codeOf(rawList(input))));

	// REV-LST-5.1
	expect(codes).toEqual(invalid.map(() => "BAD_REQUEST"));
});

it("REV-LST-6 목록과 개수를 읽는 도중 새 이력이 추가되어도 같은 시점의 일관된 결과를 돌려준다", async () => {
	const db1 = connectDb(testServer(testDb.name));
	const db2 = connectDb(testServer(testDb.name));
	try {
		const plugin = revisions();
		const config = { name: "테스트 사이트", dev: true, plugins: [plugin] };
		await migrateMonti({ db: testDb.db, schema, config });
		const entryId = randomUUID();
		await insertRevisionRow(testDb.db, { entry_id: entryId, locale: "ko", version: 1 });
		const held = gate();
		const pausedDb = holdingAfter(db1, /from\s+"?revisions"?\."?revisions"?/i, held.pass);
		const monti = startMonti({ db: pausedDb, schema, config, schemaFile, configFile });

		const listing = revisionsOf(monti).list({ entry_id: entryId, locale: "ko" });
		let result: Awaited<typeof listing>;
		try {
			const reached = await Promise.race([held.reached.then(() => true), listing.then(() => false)]);
			if (reached) await insertRevisionRow(db2, { entry_id: entryId, locale: "ko", version: 2 });
			held.open();
			result = await listing;
		} finally {
			held.open();
		}

		// REV-LST-6.1
		expect({ itemsLength: result.items.length, total: result.total }).toEqual({ itemsLength: 1, total: 1 });
	} finally {
		await db1.destroy();
		await db2.destroy();
	}
});

it("REV-GET-1 이력 ID로 발행 당시의 전체 필드와 본문 스냅샷을 조회한다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "published-slug",
		fields: { title: "발행 제목" },
		body: paragraph("발행 본문"),
	});
	const published = await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		slug: "edited-slug",
		fields: { title: "수정된 제목" },
		body: paragraph("수정된 본문"),
	});
	const stored = await revisionsDb().selectFrom("revisions.revisions").selectAll().executeTakeFirstOrThrow();

	const result = await revisionsOf(monti).get({ id: stored.id });

	// REV-GET-1.1
	expect({
		id: result.id,
		entry_id: result.entry_id,
		collection: result.collection,
		locale: result.locale,
		version: result.version,
		slug: result.slug,
		published_at: result.published_at,
		fields: result.fields,
		body: result.body,
	}).toEqual({
		id: stored.id,
		entry_id: created.id,
		collection: "posts",
		locale: "ko",
		version: 1,
		slug: "published-slug",
		published_at: published.published_at,
		fields: { title: "발행 제목" },
		body: paragraph("발행 본문"),
	});
	// REV-GET-1.2
	expect(result.created_at).toEqual(stored.created_at);
});

it("REV-GET-2 본문이 없는 이력을 조회하면 반환 결과에 본문 속성을 두지 않는다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "note-slug",
		fields: { title: "메모" },
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();
	const stored = await revisionsDb().selectFrom("revisions.revisions").select("id").executeTakeFirstOrThrow();

	const result = await revisionsOf(monti).get({ id: stored.id });

	// REV-GET-2.1
	expect("body" in result).toBe(false);
});

it("REV-GET-3 존재하지 않는 이력 ID는 조회할 수 없다", async () => {
	const { monti } = await setup();

	const code = await codeOf(revisionsOf(monti).get({ id: randomUUID() }));

	// REV-GET-3.1
	expect(code).toBe("NOT_FOUND");
});

it("REV-GET-4 UUID 형식이 아닌 ID로는 이력을 조회할 수 없다", async () => {
	const { monti } = await setup();

	const code = await codeOf(revisionsOf(monti).get({ id: "not-a-uuid" }));

	// REV-GET-4.1
	expect(code).toBe("BAD_REQUEST");
});

it("REV-DEL-1 이력 ID로 해당 이력 한 건만 삭제한다", async () => {
	const { monti } = await setup();
	const entryId = randomUUID();
	const v1 = await insertRevisionRow(testDb.db, { entry_id: entryId, locale: "ko", version: 1 });
	await insertRevisionRow(testDb.db, { entry_id: entryId, locale: "ko", version: 2 });

	const output = await revisionsOf(monti).delete({ id: v1.id });
	const remaining = await revisionsDb().selectFrom("revisions.revisions").select("version").execute();

	// REV-DEL-1.1
	expect(output).toBeUndefined();
	// REV-DEL-1.2
	expect(remaining.map((row) => row.version)).toEqual([2]);
});

it("REV-DEL-2 시험 실행에서 이력을 삭제하면 DB 변경과 이벤트 없이 되돌려진다", async () => {
	const { monti } = await setup();
	const row = await insertRevisionRow(testDb.db, { entry_id: randomUUID(), locale: "ko", version: 1 });
	const events: MontiEvent[] = [];
	monti.onEvent((event) => {
		events.push(event);
	});

	const foundInside = await monti.dryRun(async (tx, trx) => {
		await revisionsOf(tx).delete({ id: row.id });
		const check = await sql<{ id: string }>`
			select id from revisions.revisions where id = ${row.id}
		`.execute(trx);
		return check.rows.length;
	});
	const remaining = await revisionsDb()
		.selectFrom("revisions.revisions")
		.select("id")
		.where("id", "=", row.id)
		.execute();

	// REV-DEL-2.1
	expect(foundInside).toBe(0);
	// REV-DEL-2.2
	expect(remaining).toEqual([{ id: row.id }]);
	// REV-DEL-2.3
	expect(events.filter((event) => event.operation === "revisions.delete")).toEqual([]);
});

it("REV-DEL-3 존재하지 않는 이력 ID는 삭제할 수 없다", async () => {
	const { monti } = await setup();

	const code = await codeOf(revisionsOf(monti).delete({ id: randomUUID() }));

	// REV-DEL-3.1
	expect(code).toBe("NOT_FOUND");
});

it("REV-DEL-4 UUID 형식이 아닌 ID로는 이력을 삭제할 수 없다", async () => {
	const { monti } = await setup();

	const code = await codeOf(revisionsOf(monti).delete({ id: "not-a-uuid" }));

	// REV-DEL-4.1
	expect(code).toBe("BAD_REQUEST");
});

it("REV-DEL-5 같은 이력을 동시에 두 번 삭제하면 한 번만 성공하고 나머지는 거절된다", async () => {
	const db1 = connectDb(testServer(testDb.name));
	const db2 = connectDb(testServer(testDb.name));
	try {
		const plugin1 = revisions();
		const plugin2 = revisions();
		const config1 = { name: "테스트 사이트", dev: true, plugins: [plugin1] };
		const config2 = { name: "테스트 사이트", dev: true, plugins: [plugin2] };
		await migrateMonti({ db: testDb.db, schema, config: config1 });
		const row = await insertRevisionRow(testDb.db, { entry_id: randomUUID(), locale: "ko", version: 1 });
		const held = gate();
		const pausedDb1 = holdingAfter(db1, /delete from\s+"?revisions"?\."?revisions"?/i, held.pass);
		const monti1 = startMonti({ db: pausedDb1, schema, config: config1, schemaFile, configFile });
		const monti2 = startMonti({ db: db2, schema, config: config2, schemaFile, configFile });

		const first = revisionsOf(monti1).delete({ id: row.id });
		let second: Promise<unknown> = Promise.resolve();
		try {
			const reached = await Promise.race([
				held.reached.then(() => true),
				first.then(
					() => false,
					() => false,
				),
			]);
			if (reached) {
				second = revisionsOf(monti2).delete({ id: row.id });
				await waitForLockWaits(testDb.db, 1);
			}
			held.open();
		} finally {
			held.open();
		}
		const outcomes = await Promise.all([
			first.then(
				(value) => ({ ok: true as const, value }),
				(error: unknown) => ({ ok: false as const, code: error instanceof MontiError ? error.code : null }),
			),
			second.then(
				(value) => ({ ok: true as const, value }),
				(error: unknown) => ({ ok: false as const, code: error instanceof MontiError ? error.code : null }),
			),
		]);
		const remaining = await revisionsDb().selectFrom("revisions.revisions").select("id").execute();

		// REV-DEL-5.1
		expect(outcomes).toEqual([
			{ ok: true, value: undefined },
			{ ok: false, code: "NOT_FOUND" },
		]);
		// REV-DEL-5.2
		expect(remaining).toEqual([]);
	} finally {
		await db1.destroy();
		await db2.destroy();
	}
});

it("REV-API-1 엔진에서 revisionsOf로 꺼낸 작업으로 이력을 조회할 수 있다", async () => {
	const { monti } = await setup();
	const row = await insertRevisionRow(testDb.db, { entry_id: randomUUID(), locale: "ko", version: 1 });

	const got = await revisionsOf(monti).get({ id: row.id });

	// REV-API-1.1
	expect(got.id).toBe(row.id);
});

it("REV-API-2 트랜잭션 안에서 revisionsOf로 꺼낸 목록 조회는 같은 트랜잭션의 삭제를 반영한다", async () => {
	const { monti } = await setup();
	const entryId = randomUUID();
	const row = await insertRevisionRow(testDb.db, { entry_id: entryId, locale: "ko", version: 1 });

	const listed = await monti.transaction(async (tx) => {
		await revisionsOf(tx).delete({ id: row.id });
		return revisionsOf(tx).list({ entry_id: entryId });
	});

	// REV-API-2.1
	expect(listed).toEqual({ items: [], total: 0 });
});

it("REV-API-3 시험 실행에서 revisionsOf로 꺼낸 클라이언트에는 조회 작업이 없다", async () => {
	const { monti } = await setup();

	const keys = await monti.dryRun(async (tx) => Object.keys(revisionsOf(tx)));

	// REV-API-3.1
	expect({ hasDelete: keys.includes("delete"), hasList: keys.includes("list"), hasGet: keys.includes("get") }).toEqual({
		hasDelete: true,
		hasList: false,
		hasGet: false,
	});
});

it("REV-API-4 플러그인 작업의 종류와 입력 형식을 명세에서 확인할 수 있다", async () => {
	const { monti } = await setup();
	const names = new Set(["revisions.list", "revisions.get", "revisions.delete"]);
	const fromSpecOf = specOf([revisions()]).filter((entry) => names.has(entry.name));
	const fromMonti = monti.spec().filter((entry) => names.has(entry.name));
	const byName = (list: typeof fromSpecOf) =>
		list.map(({ name, kind }) => [name, kind]).sort(([a], [b]) => a.localeCompare(b));

	// REV-API-4.1
	expect({ specOf: byName(fromSpecOf), monti: byName(fromMonti) }).toEqual({
		specOf: [
			["revisions.delete", "write"],
			["revisions.get", "read"],
			["revisions.list", "read"],
		],
		monti: [
			["revisions.delete", "write"],
			["revisions.get", "read"],
			["revisions.list", "read"],
		],
	});
	// REV-API-4.2
	expect([...fromSpecOf, ...fromMonti].every((entry) => !("sensitive" in entry))).toBe(true);
	// REV-API-4.3
	expect([...fromSpecOf, ...fromMonti].every((entry) => entry.input.type === "object")).toBe(true);
});

it("REV-API-5 플러그인이 등록되지 않은 엔진에서는 revisionsOf를 쓸 수 없다", async () => {
	const config = { name: "테스트 사이트", dev: true };
	await migrateMonti({ db: testDb.db, schema, config });
	const monti = startMonti({ db: testDb.db, schema, config, schemaFile, configFile });
	const call = vi.fn(() => revisionsOf(monti));

	// REV-API-5.1
	expect(call).toThrow(MontiError);
	// REV-API-5.1
	expect(call).toThrow(expect.objectContaining({ code: "BAD_REQUEST" }));
});
