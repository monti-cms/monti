import { randomUUID } from "node:crypto";
import { migrateMonti } from "@monti-cms/core";
import { type QueryExecutorProvider, type RawBuilder, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf, createTestDatabase, type TestDatabase } from "../../__test__/database";
import { siteSchema } from "../../__test__/site";
import { inbox } from "../../plugin";

let testDb: TestDatabase;

beforeEach(async () => {
	testDb = await createTestDatabase();
});

afterEach(async () => {
	await testDb.drop();
});

function migrateSite(): Promise<void> {
	return migrateMonti({ db: testDb.db, schema: siteSchema, config: { name: "테스트", plugins: [inbox()] } });
}

/** 한 열짜리 조회의 값들. */
async function valuesOf(db: QueryExecutorProvider, query: RawBuilder<{ value: string }>): Promise<string[]> {
	return (await query.execute(db)).rows.map((row) => row.value);
}

/** `inbox` 스키마 테이블의 열마다 타입·`NOT NULL`·기본값을 이어 붙인 표기. */
async function columnsOf(table: string): Promise<Record<string, string>> {
	const { rows } = await sql<{ name: string; definition: string }>`
		select a.attname as name,
			concat_ws(' ',
				format_type(a.atttypid, a.atttypmod),
				case when a.attnotnull then 'not null' end,
				'default ' || pg_get_expr(d.adbin, d.adrelid)
			) as definition
		from pg_attribute a
		left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
		where a.attrelid = to_regclass(${`inbox.${table}`}) and a.attnum > 0 and not a.attisdropped
	`.execute(testDb.db);
	return Object.fromEntries(rows.map((row) => [row.name, row.definition]));
}

/** `inbox` 스키마 테이블의 종류별 제약 정의. */
function constraintsOf(table: string, type: "p" | "f"): Promise<string[]> {
	return valuesOf(
		testDb.db,
		sql`select pg_get_constraintdef(oid) as value from pg_constraint
			where conrelid = to_regclass(${`inbox.${table}`}) and contype = ${type}`,
	);
}

/** `inbox` 스키마 테이블의 색인마다 방식과 열 목록. */
function indexesOf(table: string): Promise<string[]> {
	return valuesOf(
		testDb.db,
		sql`select substring(pg_get_indexdef(indexrelid) from 'USING (.*)$') as value from pg_index
			where indrelid = to_regclass(${`inbox.${table}`})`,
	);
}

const searchPath = () => valuesOf(testDb.db, sql`select current_setting('search_path') as value`);

const STAMP = "timestamp(3) with time zone not null default date_trunc('milliseconds'::text, now())";

it("INB-SCH-1 첫 마이그레이션이 inbox 스키마에 조각과 글 연결 테이블과 제약·색인을 만든다", async () => {
	const pathBefore = await searchPath();

	await migrateSite();

	const tables = await valuesOf(
		testDb.db,
		sql`select table_name as value from information_schema.tables where table_schema = 'inbox' order by table_name`,
	);
	const migrations = await sql`select source, name from migrations`.execute(testDb.db);
	// INB-SCH-1.1
	expect(tables).toEqual(["item_entries", "items"]);
	// INB-SCH-1.2
	expect({ columns: await columnsOf("items"), primaryKey: await constraintsOf("items", "p") }).toEqual({
		columns: {
			id: "uuid not null",
			title: "text",
			link_url: "text",
			link_title: "text",
			link_description: "text",
			link_image: "text",
			link_site_name: "text",
			body: "jsonb",
			tags: "text[] not null default '{}'::text[]",
			status: "text not null default 'inbox'::text",
			pinned_at: "timestamp(3) with time zone",
			created_at: STAMP,
			updated_at: STAMP,
		},
		primaryKey: ["PRIMARY KEY (id)"],
	});
	// INB-SCH-1.3
	expect(await indexesOf("items")).toEqual(
		expect.arrayContaining([
			"btree (status, pinned_at DESC NULLS LAST, created_at DESC, id DESC)",
			"btree (status, pinned_at DESC NULLS LAST, updated_at DESC, id DESC)",
			"gin (tags)",
		]),
	);
	// INB-SCH-1.4
	expect({ columns: await columnsOf("item_entries"), primaryKey: await constraintsOf("item_entries", "p") }).toEqual({
		columns: {
			item_id: "uuid not null",
			collection: "text not null",
			entry_id: "uuid not null",
			used_at: "timestamp(3) with time zone",
			created_at: STAMP,
		},
		primaryKey: ["PRIMARY KEY (item_id, collection, entry_id)"],
	});
	// INB-SCH-1.5
	expect(await constraintsOf("item_entries", "f")).toEqual([
		"FOREIGN KEY (item_id) REFERENCES inbox.items(id) ON DELETE CASCADE",
	]);
	// INB-SCH-1.6
	expect(await indexesOf("item_entries")).toContain("btree (collection, entry_id)");
	// INB-SCH-1.7
	expect(await searchPath()).toEqual(pathBefore);
	// INB-SCH-1.8
	expect(migrations.rows).toContainEqual({ source: "@monti-cms/inbox", name: "0001-initial" });
});

it("INB-SCH-2 내용이 비어 있는 조각은 DB에 직접 넣을 수 없다", async () => {
	await migrateSite();

	const code = await codeOf(sql`insert into inbox.items (id) values (${randomUUID()})`.execute(testDb.db));

	// INB-SCH-2.1
	expect(code).toBe("23514");
});

it("INB-SCH-3 주소 없이 링크 메타만 있는 조각은 DB에 직접 넣을 수 없다", async () => {
	await migrateSite();

	const code = await codeOf(
		sql`insert into inbox.items (id, title, link_title) values (${randomUUID()}, '메모', '제목')`.execute(testDb.db),
	);

	// INB-SCH-3.1
	expect(code).toBe("23514");
});

it("INB-SCH-4 허용되지 않은 상태값은 DB에 직접 넣을 수 없다", async () => {
	await migrateSite();

	const code = await codeOf(
		sql`insert into inbox.items (id, title, status) values (${randomUUID()}, '메모', 'draft')`.execute(testDb.db),
	);

	// INB-SCH-4.1
	expect(code).toBe("23514");
});
