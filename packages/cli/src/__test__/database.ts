import type { Database } from "@monti-cms/core";
import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";
import { type Kysely, sql } from "kysely";

export type TestDatabase = DatabaseFixture<Database>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<Database>("cli");
}

export async function tableExists(db: Kysely<Database>, table: string): Promise<boolean> {
	const { rows } = await sql<{ found: boolean }>`select to_regclass(${`public.${table}`}) is not null as found`.execute(
		db,
	);
	return rows[0].found;
}

/** 테이블의 열 이름을 코드 단위 순으로. 테이블이 없으면 비어 있다. */
export async function columnsOf(db: Kysely<Database>, table: string): Promise<string[]> {
	const { rows } = await sql<{ column_name: string }>`
		select column_name from information_schema.columns
		where table_schema = 'public' and table_name = ${table}
	`.execute(db);
	return rows.map((row) => row.column_name).sort();
}

/** `migrations` 테이블의 행을 `[source, name]` 쌍으로, 출처와 이름의 코드 단위 순으로 돌려준다. */
export async function recordedMigrations(db: Kysely<Database>): Promise<[string, string][]> {
	const { rows } = await sql<{ source: string; name: string }>`
		select source, name from migrations order by source collate "C", name collate "C"
	`.execute(db);
	return rows.map((row): [string, string] => [row.source, row.name]);
}
