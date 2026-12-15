import { randomUUID } from "node:crypto";
import { migrateMonti, type Schema } from "@monti-cms/core";
import { sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
	codeOf,
	createTestDatabase,
	indexColumns,
	recordedMigrations,
	revisionsColumnTypesOf,
	revisionsTables,
	searchPath,
	type TestDatabase,
	uniqueConstraintColumns,
} from "../../__test__/database";
import { revisions } from "../../plugin";

const schema: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: { title: { type: "text" } } } },
};

let testDb: TestDatabase;

beforeEach(async () => {
	testDb = await createTestDatabase();
});

afterEach(async () => {
	await testDb.drop();
});

/** `revisions.revisions`에 테스트 행 하나를 직접 삽입한다. */
function insertRawRevision(entryId: string, locale: string, version: number) {
	return sql`
		insert into revisions.revisions (id, entry_id, collection, locale, version, slug, fields, body, published_at)
		values (${randomUUID()}, ${entryId}, 'posts', ${locale}, ${version}, 'hello', '{}'::jsonb, null, now())
	`.execute(testDb.db);
}

it("REV-SCH-1 첫 마이그레이션이 revisions 스키마에 이력 테이블과 제약·색인을 만든다", async () => {
	const beforePath = await searchPath(testDb.db);

	await migrateMonti({ db: testDb.db, schema, config: { name: "테스트", plugins: [revisions()] } });

	// REV-SCH-1.1
	expect(await revisionsTables(testDb.db)).toEqual(["revisions"]);
	// REV-SCH-1.2
	expect(await revisionsColumnTypesOf(testDb.db, "revisions")).toEqual({
		id: "uuid",
		entry_id: "uuid",
		collection: "text",
		locale: "text",
		version: "integer",
		slug: "text",
		fields: "jsonb",
		body: "jsonb",
		published_at: "timestamp(3) with time zone",
		created_at: "timestamp(3) with time zone",
	});
	// REV-SCH-1.3
	expect(await uniqueConstraintColumns(testDb.db, "revisions_entry_locale_version_key")).toEqual([
		"entry_id",
		"locale",
		"version",
	]);
	// REV-SCH-1.4
	expect(await indexColumns(testDb.db, "revisions_collection_entry_idx")).toEqual(["collection", "entry_id"]);
	// REV-SCH-1.5
	expect(await searchPath(testDb.db)).toBe(beforePath);
	// REV-SCH-1.6
	expect(await recordedMigrations(testDb.db)).toContainEqual(["@monti-cms/revisions", "0001-initial"]);
});

it("REV-SCH-2 같은 글의 같은 언어에는 같은 버전 번호를 두 번 저장할 수 없다", async () => {
	await migrateMonti({ db: testDb.db, schema, config: { name: "테스트", plugins: [revisions()] } });
	const entryId = randomUUID();
	await insertRawRevision(entryId, "ko", 1);

	const code = await codeOf(insertRawRevision(entryId, "ko", 1));

	// REV-SCH-2.1
	expect(code).toBe("23505");
});

it("REV-SCH-3 1보다 작은 버전 번호는 저장할 수 없다", async () => {
	await migrateMonti({ db: testDb.db, schema, config: { name: "테스트", plugins: [revisions()] } });

	const code = await codeOf(insertRawRevision(randomUUID(), "ko", 0));

	// REV-SCH-3.1
	expect(code).toBe("23514");
});
