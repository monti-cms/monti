import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	type Database,
	type Doc,
	MontiError,
	type MontiEvent,
	migrateMonti,
	type Plugin,
	type Schema,
	startMonti,
} from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
	connectDb,
	createTestDatabase,
	gate,
	holdingAfter,
	type TestDatabase,
	testServer,
	waitForLockWaits,
} from "../__test__/database";
import { reviewedPublication } from "../__test__/publication";
import { revisions } from "../plugin";
import type { RevisionsDatabase } from "../types";

const fullSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		authors: {
			fields: { name: { type: "text" } },
		},
		posts: {
			body: true,
			fields: {
				title: { type: "text" },
				author: { type: "relation", to: "authors" },
			},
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
	dir = await mkdtemp(path.join(tmpdir(), "monti-rev-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default ${JSON.stringify(fullSchema)};\n`);
	await writeFile(configFile, `export default { name: "테스트 사이트", dev: true };\n`);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true, force: true });
});

async function setup(
	options?: { maxPerLocale?: number; onError?: (error: unknown, event: MontiEvent) => void },
	schema: Schema = fullSchema,
	db: Kysely<Database> = testDb.db,
) {
	const plugin = revisions(options);
	const config = { name: "테스트 사이트", dev: true, plugins: [plugin] };
	await migrateMonti({ db, schema, config });
	const monti = startMonti({ db, schema, config, schemaFile, configFile });
	return { monti, plugin };
}

function revisionsDb(db: Kysely<Database> = testDb.db) {
	return db.$extendTables<RevisionsDatabase>();
}

function allRevisions(db: Kysely<Database> = testDb.db) {
	return revisionsDb(db)
		.selectFrom("revisions.revisions")
		.selectAll()
		.orderBy("entry_id")
		.orderBy("locale")
		.orderBy("version")
		.execute();
}

it("REV-OPT-1 최대 보관 개수가 1 이상의 올바른 정수가 아니면 플러그인을 만들 수 없다", () => {
	const invalid = [0, -1, 1.5, Number.NaN, 2_147_483_648];
	const valid = [1, 2_147_483_647];

	const codes = invalid.map((maxPerLocale) => {
		try {
			revisions({ maxPerLocale });
			return null;
		} catch (error) {
			return error instanceof MontiError ? error.code : "OTHER";
		}
	});
	const created = valid.map((maxPerLocale) => revisions({ maxPerLocale }).name);

	// REV-OPT-1.1
	expect(codes).toEqual(invalid.map(() => "BAD_REQUEST"));
	// REV-OPT-1.2
	expect(created).toEqual(["@monti-cms/revisions", "@monti-cms/revisions"]);
});

it("REV-PUB-1 글을 발행하면 발행 시점의 스냅샷이 1번 버전부터 차례로 기록된다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "first-slug",
		fields: { title: "첫 제목" },
		body: paragraph("첫 본문"),
	});

	const firstPub = await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({
		id: created.id,
		locale: "ko",
		slug: "second-slug",
		fields: { title: "둘째 제목" },
		body: paragraph("둘째 본문"),
	});
	const secondPub = await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-1.1
	expect(rows.map((row) => row.version)).toEqual([1, 2]);
	// REV-PUB-1.2
	expect(
		rows.map(({ collection, locale, slug, fields, body, published_at }) => ({
			collection,
			locale,
			slug,
			fields,
			body,
			published_at,
		})),
	).toEqual([
		{
			collection: "posts",
			locale: "ko",
			slug: "first-slug",
			fields: { title: "첫 제목" },
			body: paragraph("첫 본문"),
			published_at: firstPub.published_at,
		},
		{
			collection: "posts",
			locale: "ko",
			slug: "second-slug",
			fields: { title: "둘째 제목" },
			body: paragraph("둘째 본문"),
			published_at: secondPub.published_at,
		},
	]);
	// REV-PUB-1.3
	expect(rows.every((row) => row.created_at instanceof Date)).toBe(true);
});

it("REV-PUB-2 본문이 꺼진 컬렉션의 글을 발행하면 본문 없이 기록된다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "note-1",
		fields: { title: "메모" },
	});

	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-2.1
	expect(rows[0]?.body).toBeNull();
});

it("REV-PUB-3 같은 글의 다른 언어는 각자 독립된 버전 번호로 이력이 쌓인다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "multi-ko",
		fields: { title: "한국어 1" },
		body: paragraph("본문"),
	});
	await monti.entries.addLocale({
		id: created.id,
		locale: "en",
		slug: "multi-en",
		fields: { title: "English 1" },
		body: paragraph("Body"),
	});

	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({ id: created.id, locale: "ko", fields: { title: "한국어 2" } });
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, created.id, "en"));
	await monti.flushEvents();

	const rows = await allRevisions();
	const byLocale = {
		ko: rows.filter((row) => row.locale === "ko").map((row) => row.version),
		en: rows.filter((row) => row.locale === "en").map((row) => row.version),
	};

	// REV-PUB-3.1
	expect(byLocale).toEqual({ ko: [1, 2], en: [1] });
});

it("REV-PUB-4 언어별 최대 보관 개수를 넘겨 발행하면 그 언어의 가장 오래된 이력부터 지워지고 버전 번호는 계속 올라간다", async () => {
	const { monti } = await setup({ maxPerLocale: 2 });
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "cap-ko",
		fields: { title: "1차" },
		body: paragraph("본문"),
	});
	await monti.entries.addLocale({
		id: created.id,
		locale: "en",
		slug: "cap-en",
		fields: { title: "EN 1" },
		body: paragraph("Body"),
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "en"));
	await monti.flushEvents();

	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({ id: created.id, locale: "ko", fields: { title: "2차" } });
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.entries.update({ id: created.id, locale: "ko", fields: { title: "3차" } });
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-4.1
	expect(rows.filter((row) => row.locale === "ko").map((row) => row.version)).toEqual([2, 3]);
	// REV-PUB-4.2
	expect(rows.filter((row) => row.locale === "en").map((row) => row.version)).toEqual([1]);
});

it("REV-PUB-5 초안을 수정하거나 발행을 취소해도 새 이력이 생기지 않는다", async () => {
	const { monti } = await setup();
	const created = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "no-extra",
		fields: { title: "초기" },
		body: paragraph("본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	await monti.entries.update({ id: created.id, locale: "ko", fields: { title: "수정됨" } });
	await monti.entries.unpublish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-5.1
	expect(rows.map((row) => ({ version: row.version, fields: row.fields }))).toEqual([
		{ version: 1, fields: { title: "초기" } },
	]);
});

it("REV-PUB-6 참조를 다른 글로 교체해도 기존 발행 이력은 그대로 유지되고 새 이력이 생기지 않는다", async () => {
	const { monti } = await setup();
	const oldAuthor = await monti.entries.create({
		collection: "authors",
		locale: "ko",
		slug: "old-author",
		fields: { name: "옛 저자" },
	});
	const newAuthor = await monti.entries.create({
		collection: "authors",
		locale: "ko",
		slug: "new-author",
		fields: { name: "새 저자" },
	});
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "ref-post",
		fields: { title: "참조 글", author: oldAuthor.id },
		body: paragraph("본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();

	await monti.entries.replaceReferences({ from_id: oldAuthor.id, into_id: newAuthor.id });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-6.1
	expect(rows.map((row) => row.version)).toEqual([1]);
	// REV-PUB-6.2
	expect(rows[0]?.fields).toEqual({ title: "참조 글", author: oldAuthor.id });
});

it("REV-PUB-7 이력 기록이 실패해도 글 발행은 성공하고 오류를 알려 준다", async () => {
	await migrateMonti({ db: testDb.db, schema: fullSchema, config: { name: "테스트 사이트", dev: true } });
	const onError = vi.fn<(error: unknown, event: MontiEvent) => void>();
	const monti = startMonti({
		db: testDb.db,
		schema: fullSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [revisions({ onError })] },
		schemaFile,
		configFile,
	});
	const created = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "no-table",
		fields: { title: "제목" },
	});

	const published = await monti.entries.publish(await reviewedPublication(monti, created.id, "ko"));
	await monti.flushEvents();

	// REV-PUB-7.1
	expect(published.slug).toBe("no-table");
	// REV-PUB-7.2
	expect(onError).toHaveBeenCalledExactlyOnceWith(
		expect.any(Error),
		expect.objectContaining({ operation: "entries.publish" }),
	);
});

it("REV-PUB-8 앞선 이력 기록과 오류 콜백이 실패한 뒤에도 다음 발행 이력은 정상 기록된다", async () => {
	await migrateMonti({ db: testDb.db, schema: fullSchema, config: { name: "테스트 사이트", dev: true } });
	const plugin = revisions({
		onError() {
			throw new Error("콜백 내부 오류");
		},
	});
	const monti = startMonti({
		db: testDb.db,
		schema: fullSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [plugin] },
		schemaFile,
		configFile,
	});
	const first = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "first-fail",
		fields: { title: "첫 글" },
	});
	await monti.entries.publish(await reviewedPublication(monti, first.id, "ko"));
	await monti.flushEvents();

	await migrateMonti({
		db: testDb.db,
		schema: fullSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [plugin] },
	});
	const second = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "second-ok",
		fields: { title: "둘째 글" },
	});

	await monti.entries.publish(await reviewedPublication(monti, second.id, "ko"));
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-PUB-8.1
	expect(rows.map((row) => ({ entry_id: row.entry_id, version: row.version }))).toEqual([
		{ entry_id: second.id, version: 1 },
	]);
});

it("REV-PUB-9 같은 글·언어의 발행 이력 기록이 동시에 겹쳐도 버전 충돌 없이 차례로 기록된다", async () => {
	const db1 = connectDb(testServer(testDb.name));
	const db2 = connectDb(testServer(testDb.name));
	try {
		const held = gate();
		const onError1 = vi.fn();
		const onError2 = vi.fn();
		const plugin1 = revisions({ onError: onError1 });
		const plugin2 = revisions({ onError: onError2 });
		await migrateMonti({
			db: testDb.db,
			schema: fullSchema,
			config: { name: "테스트 사이트", dev: true, plugins: [plugin1] },
		});
		const trackedDb1 = holdingAfter(db1, /insert into\s+"?revisions"?\."?revisions"?/i, held.pass);
		const monti1 = startMonti({
			db: trackedDb1,
			schema: fullSchema,
			config: { name: "테스트 사이트", dev: true, plugins: [plugin1] },
			schemaFile,
			configFile,
		});
		const monti2 = startMonti({
			db: db2,
			schema: fullSchema,
			config: { name: "테스트 사이트", dev: true, plugins: [plugin2] },
			schemaFile,
			configFile,
		});
		const created = await monti1.entries.create({
			collection: "notes",
			locale: "ko",
			slug: "race-note",
			fields: { title: "동시 발행" },
		});

		await monti1.entries.publish(await reviewedPublication(monti1, created.id, "ko"));
		const flush1 = monti1.flushEvents();
		try {
			const reached = await Promise.race([held.reached.then(() => true), flush1.then(() => false)]);
			if (reached) {
				await monti2.entries.publish(await reviewedPublication(monti2, created.id, "ko"));
				const flush2 = monti2.flushEvents();
				await waitForLockWaits(testDb.db, 1);
				held.open();
				await Promise.all([flush1, flush2]);
			}
		} finally {
			held.open();
			await flush1;
		}

		const rows = await allRevisions();

		// REV-PUB-9.1
		expect({ first: onError1.mock.calls.length, second: onError2.mock.calls.length }).toEqual({ first: 0, second: 0 });
		// REV-PUB-9.2
		expect(rows.map((row) => row.version)).toEqual([1, 2]);
	} finally {
		await db1.destroy();
		await db2.destroy();
	}
});

it("REV-PUB-10 이미 지워진 언어나 글의 발행 기록이 뒤늦게 처리되어도 이력이 남지 않는다", async () => {
	const onError = vi.fn();
	const plugin: Plugin = revisions({ onError });
	await migrateMonti({
		db: testDb.db,
		schema: fullSchema,
		config: { name: "테스트 사이트", dev: true, plugins: [plugin] },
	});
	const plainMonti = startMonti({
		db: testDb.db,
		schema: fullSchema,
		config: { name: "테스트 사이트", dev: true },
		schemaFile,
		configFile,
	});
	const captured: MontiEvent[] = [];
	plainMonti.onEvent((event) => {
		if (event.operation === "entries.publish") captured.push(event);
	});
	const bilingual = await plainMonti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "bilingual-ko",
		fields: { title: "원문" },
	});
	await plainMonti.entries.addLocale({
		id: bilingual.id,
		locale: "en",
		slug: "bilingual-en",
		fields: { title: "English" },
	});
	await plainMonti.entries.publish(await reviewedPublication(plainMonti, bilingual.id, "en"));
	const doomed = await plainMonti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "doomed",
		fields: { title: "삭제될 글" },
	});
	await plainMonti.entries.publish(await reviewedPublication(plainMonti, doomed.id, "ko"));
	await plainMonti.entries.removeLocale({ id: bilingual.id, locale: "en" });
	await plainMonti.trash.move({ id: doomed.id });
	await plainMonti.trash.delete({ id: doomed.id });

	for (const event of captured) await plugin.onEvent?.(event, { monti: plainMonti });

	const rows = await allRevisions();

	// REV-PUB-10.1
	expect(rows.filter((row) => row.entry_id === bilingual.id && row.locale === "en")).toEqual([]);
	// REV-PUB-10.2
	expect(rows.filter((row) => row.entry_id === doomed.id)).toEqual([]);
	// REV-PUB-10.3
	expect(onError).not.toHaveBeenCalled();
});

it("REV-CLN-1 글에서 특정 언어를 제거하면 그 글의 그 언어 이력만 지워지고 다른 언어와 다른 글의 이력은 남는다", async () => {
	const { monti } = await setup();
	const target = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "target-ko",
		fields: { title: "대상 한국어" },
	});
	await monti.entries.addLocale({ id: target.id, locale: "en", slug: "target-en", fields: { title: "Target EN" } });
	const other = await monti.entries.create({
		collection: "notes",
		locale: "en",
		slug: "other-en",
		fields: { title: "Other EN" },
	});
	await monti.entries.publish(await reviewedPublication(monti, target.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, target.id, "en"));
	await monti.entries.publish(await reviewedPublication(monti, other.id, "en"));
	await monti.flushEvents();

	await monti.entries.removeLocale({ id: target.id, locale: "en" });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-1.1
	expect(rows.filter((row) => row.entry_id === target.id && row.locale === "en")).toEqual([]);
	// REV-CLN-1.2
	expect(rows.filter((row) => row.entry_id === target.id && row.locale === "ko")).toHaveLength(1);
	// REV-CLN-1.3
	expect(rows.filter((row) => row.entry_id === other.id && row.locale === "en")).toHaveLength(1);
});

it("REV-CLN-2 글을 휴지통으로 옮겨도 발행 이력은 유지된다", async () => {
	const { monti } = await setup();
	const entry = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "trash-keep",
		fields: { title: "휴지통 글" },
	});
	await monti.entries.publish(await reviewedPublication(monti, entry.id, "ko"));
	await monti.flushEvents();

	await monti.trash.move({ id: entry.id });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-2.1
	expect(rows.filter((row) => row.entry_id === entry.id)).toHaveLength(1);
});

it("REV-CLN-3 휴지통에서 글을 영구 삭제하면 그 글의 이력이 지워지고 다른 글의 이력은 남는다", async () => {
	const { monti } = await setup();
	const removed = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "remove-me",
		fields: { title: "지울 글" },
	});
	const kept = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "keep-me",
		fields: { title: "남길 글" },
	});
	await monti.entries.publish(await reviewedPublication(monti, removed.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, kept.id, "ko"));
	await monti.trash.move({ id: removed.id });
	await monti.flushEvents();

	await monti.trash.delete({ id: removed.id });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-3.1
	expect(rows.filter((row) => row.entry_id === removed.id)).toEqual([]);
	// REV-CLN-3.2
	expect(rows.filter((row) => row.entry_id === kept.id)).toHaveLength(1);
});

it("REV-CLN-4 휴지통에서 폴더를 영구 삭제하면 그 폴더와 함께 버려진 하위 폴더·글들의 이력도 함께 지워진다", async () => {
	const { monti } = await setup();
	const parent = await monti.folders.create({ scope: "notes", name: "상위 폴더" });
	const child = await monti.folders.create({ scope: "notes", name: "하위 폴더", parent_id: parent.id });
	const inParent = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		folder_id: parent.id,
		slug: "in-parent",
		fields: { title: "상위 글" },
	});
	const inChild = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		folder_id: child.id,
		slug: "in-child",
		fields: { title: "하위 글" },
	});
	const outside = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "outside",
		fields: { title: "외부 글" },
	});
	await monti.entries.publish(await reviewedPublication(monti, inParent.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, inChild.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, outside.id, "ko"));
	await monti.trash.move({ id: parent.id });
	await monti.flushEvents();

	await monti.trash.delete({ id: parent.id });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-4.1
	expect(rows.filter((row) => row.entry_id === inParent.id || row.entry_id === inChild.id)).toEqual([]);
	// REV-CLN-4.2
	expect(rows.filter((row) => row.entry_id === outside.id)).toHaveLength(1);
});

it("REV-CLN-5 스키마에서 컬렉션을 제거하면 그 컬렉션의 이력이 모두 지워지고 다른 컬렉션의 이력은 남는다", async () => {
	const { monti } = await setup();
	const note = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "drop-col",
		fields: { title: "사라질 컬렉션 글" },
	});
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "stay-col",
		fields: { title: "남을 컬렉션 글" },
		body: paragraph("본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, note.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();

	const nextSchema: Schema = {
		locales: fullSchema.locales,
		collections: { authors: fullSchema.collections.authors, posts: fullSchema.collections.posts },
	};
	await monti.schema.update(nextSchema);
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-5.1
	expect(rows.filter((row) => row.collection === "notes")).toEqual([]);
	// REV-CLN-5.2
	expect(rows.filter((row) => row.collection === "posts")).toHaveLength(1);
});

it("REV-CLN-6 스키마의 언어 목록에서 언어를 빼더라도 이미 기록된 이력은 지워지지 않는다", async () => {
	const { monti } = await setup();
	const note = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "locale-keep-ko",
		fields: { title: "한국어" },
	});
	await monti.entries.addLocale({ id: note.id, locale: "en", slug: "locale-keep-en", fields: { title: "English" } });
	await monti.entries.publish(await reviewedPublication(monti, note.id, "ko"));
	await monti.entries.publish(await reviewedPublication(monti, note.id, "en"));
	await monti.flushEvents();

	await monti.schema.update({ ...fullSchema, locales: ["ko"] });
	await monti.flushEvents();

	const rows = await allRevisions();

	// REV-CLN-6.1
	expect(rows.map((row) => row.locale)).toEqual(["en", "ko"]);
});

it("REV-CLN-7 기본 DB 스키마가 public이 아니어도 영구 삭제한 글의 이력만 지워진다", async () => {
	await sql`create schema app`.execute(testDb.db);
	const appDb = connectDb({ ...testServer(testDb.name), options: "-c search_path=app" });
	try {
		const { monti } = await setup(undefined, fullSchema, appDb);
		const removed = await monti.entries.create({
			collection: "notes",
			locale: "ko",
			slug: "app-remove",
			fields: { title: "지울 글" },
		});
		const kept = await monti.entries.create({
			collection: "notes",
			locale: "ko",
			slug: "app-keep",
			fields: { title: "남길 글" },
		});
		await monti.entries.publish(await reviewedPublication(monti, removed.id, "ko"));
		await monti.entries.publish(await reviewedPublication(monti, kept.id, "ko"));
		await monti.trash.move({ id: removed.id });
		await monti.flushEvents();

		await monti.trash.delete({ id: removed.id });
		await monti.flushEvents();

		const rows = await allRevisions(appDb);

		// REV-CLN-7.1
		expect(rows.filter((row) => row.entry_id === removed.id)).toEqual([]);
		// REV-CLN-7.2
		expect(rows.filter((row) => row.entry_id === kept.id)).toHaveLength(1);
	} finally {
		await appDb.destroy();
	}
});
