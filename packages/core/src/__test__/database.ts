import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";

export { testServer } from "@monti-cms/test-db";

import { type Kysely, sql } from "kysely";

export type TestDatabase = DatabaseFixture<unknown>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<unknown>("core");
}

/** The names of a table's columns, sorted by code unit; empty when the table does not exist. */
export async function columnsOf(db: Kysely<unknown>, table: string): Promise<string[]> {
	const { rows } = await sql<{ column_name: string }>`
		select column_name from information_schema.columns
		where table_schema = 'public' and table_name = ${table}
	`.execute(db);
	return rows.map((row) => row.column_name).sort();
}

/**
 * 테이블의 열마다 `format_type` 표기의 타입. 단일 열 외래 키가 있으면 `" references <가리키는 테이블>"`을 붙인다.
 * 테이블이 없으면 빈 객체다.
 */
export async function columnDefinitionsOf(db: Kysely<unknown>, table: string): Promise<Record<string, string>> {
	const { rows } = await sql<{ name: string; definition: string }>`
		select a.attname as name,
			format_type(a.atttypid, a.atttypmod) || coalesce(' references ' || fk.target, '') as definition
		from pg_attribute a
		left join lateral (
			select t.relname as target from pg_constraint k join pg_class t on t.oid = k.confrelid
			where k.conrelid = a.attrelid and k.contype = 'f' and k.conkey = array[a.attnum]
		) fk on true
		where a.attrelid = to_regclass(${`public.${table}`}) and a.attnum > 0 and not a.attisdropped
	`.execute(db);
	return Object.fromEntries(rows.map((row) => [row.name, row.definition]));
}

export async function tableExists(db: Kysely<unknown>, table: string): Promise<boolean> {
	const { rows } = await sql<{ name: string | null }>`select to_regclass(${`public.${table}`})::text as name`.execute(
		db,
	);
	return rows[0]?.name != null;
}

/** `migrations` 테이블의 행을 `[source, name]` 쌍으로, 코드 단위 순으로 정렬해 돌려준다. */
export async function recordedMigrations(db: Kysely<unknown>): Promise<[string, string][]> {
	const { rows } = await sql<{ source: string; name: string }>`
		select source, name from migrations
	`.execute(db);
	return rows.map((row): [string, string] => [row.source, row.name]).sort(byCodeUnit);
}

function byCodeUnit([sourceA, nameA]: [string, string], [sourceB, nameB]: [string, string]): number {
	if (sourceA !== sourceB) return sourceA < sourceB ? -1 : 1;
	return nameA < nameB ? -1 : nameA > nameB ? 1 : 0;
}
