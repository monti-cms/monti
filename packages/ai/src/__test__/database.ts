import { randomUUID } from "node:crypto";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

/**
 * 테스트 서버의 `database`에 닿는 연결 설정. `TEST_DATABASE_URL`이 없으면 드라이버 기본값(`PGHOST`·`PGPORT`·`PGUSER`,
 * 없으면 현재 사용자로 로컬 서버)을 쓰고, 있으면 URL의 경로만 바꿔 같은 서버의 다른 DB에 닿는다.
 */
function testServer(database?: string): pg.PoolConfig {
	const url = process.env.TEST_DATABASE_URL;
	if (url === undefined) return { database: database ?? "postgres" };
	if (database === undefined) return { connectionString: url };
	const other = new URL(url);
	other.pathname = `/${database}`;
	return { connectionString: other.toString() };
}

export interface TestDatabase {
	db: Kysely<unknown>;
	drop: () => Promise<void>;
}

function connect(config: pg.PoolConfig): Kysely<unknown> {
	return new Kysely<unknown>({ dialect: new PostgresDialect({ pool: new pg.Pool({ ...config, max: 4 }) }) });
}

/** 서버 자체 DB에 연결해 `run`을 실행한다. 테스트 DB를 만들고 지울 때 쓴다. */
async function onServer(run: (server: Kysely<unknown>) => Promise<void>): Promise<void> {
	const server = connect(testServer());
	try {
		await run(server);
	} finally {
		await server.destroy();
	}
}

/** 테스트 하나만 쓰는 빈 PostgreSQL DB. `drop`은 연결을 닫고 DB를 지운다. */
export async function createTestDatabase(): Promise<TestDatabase> {
	const name = `monti_ai_test_${randomUUID().replaceAll("-", "")}`;
	await onServer(async (server) => {
		await sql`create database ${sql.id(name)} template template0`.execute(server);
	});
	const db = connect(testServer(name));
	const drop = async () => {
		await db.destroy();
		await onServer(async (server) => {
			await sql`drop database if exists ${sql.id(name)} with (force)`.execute(server);
		});
	};
	return { db, drop };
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
