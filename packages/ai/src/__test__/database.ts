import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";
import { type Kysely, sql } from "kysely";

export type TestDatabase = DatabaseFixture<unknown>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<unknown>("ai");
}

/** `ai` 스키마의 테이블 이름들, 코드 단위 순. */
export async function aiTables(db: Kysely<unknown>): Promise<string[]> {
	const { rows } = await sql<{ name: string }>`
		select table_name as name from information_schema.tables where table_schema = 'ai'
	`.execute(db);
	return rows.map((row) => row.name).sort();
}

/** `ai` 스키마 테이블의 열마다 `format_type` 표기의 타입. 테이블이 없으면 빈 객체다. */
export async function aiColumnTypesOf(db: Kysely<unknown>, table: string): Promise<Record<string, string>> {
	const { rows } = await sql<{ name: string; type: string }>`
		select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
		from pg_attribute a
		where a.attrelid = to_regclass(${`ai.${table}`}) and a.attnum > 0 and not a.attisdropped
	`.execute(db);
	return Object.fromEntries(rows.map((row) => [row.name, row.type]));
}

/** 현재 연결의 `search_path` 값. */
export async function searchPath(db: Kysely<unknown>): Promise<string> {
	const { rows } = await sql<{ search_path: string }>`show search_path`.execute(db);
	return rows[0]?.search_path ?? "";
}

/** `migrations` 테이블의 행을 `[source, name]` 쌍으로 돌려준다. */
export async function recordedMigrations(db: Kysely<unknown>): Promise<[string, string][]> {
	const { rows } = await sql<{ source: string; name: string }>`select source, name from migrations`.execute(db);
	return rows.map((row): [string, string] => [row.source, row.name]);
}

/** 실행이 거절되면 그 오류 코드, 성공하면 null. */
export async function codeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code: string }) => error.code,
	);
}
