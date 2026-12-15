import { randomUUID } from "node:crypto";
import type { Database } from "@monti-cms/core";
import { Kysely, PostgresDialect, type QueryExecutorProvider, sql } from "kysely";
import pg from "pg";
import { vi } from "vitest";

/**
 * 테스트 서버의 `database`에 닿는 연결 설정. `TEST_DATABASE_URL`이 없으면 드라이버 기본값(`PGHOST`·`PGPORT`·`PGUSER`,
 * 없으면 현재 사용자로 로컬 서버)을 쓰고, 있으면 URL의 경로만 바꿔 같은 서버의 다른 DB에 닿는다.
 */
export function testServer(database?: string): pg.PoolConfig {
	const url = process.env.TEST_DATABASE_URL;
	if (url === undefined) return { database: database ?? "postgres" };
	if (database === undefined) return { connectionString: url };
	const other = new URL(url);
	other.pathname = `/${database}`;
	return { connectionString: other.toString() };
}

export interface TestDatabase {
	name: string;
	db: Kysely<Database>;
	drop: () => Promise<void>;
}

/** 지정 연결 설정으로 Kysely DB 연결을 연다. */
export function connectDb(config: pg.PoolConfig): Kysely<Database> {
	return new Kysely<Database>({ dialect: new PostgresDialect({ pool: new pg.Pool({ ...config, max: 4 }) }) });
}

/** 서버 자체 DB에 연결해 `run`을 실행한다. 테스트 DB를 만들고 지울 때 쓴다. */
async function onServer(run: (server: Kysely<Database>) => Promise<void>): Promise<void> {
	const server = connectDb(testServer());
	try {
		await run(server);
	} finally {
		await server.destroy();
	}
}

/** 테스트 하나만 쓰는 빈 PostgreSQL DB. `drop`은 연결을 닫고 DB를 지운다. */
export async function createTestDatabase(): Promise<TestDatabase> {
	const name = `monti_rev_test_${randomUUID().replaceAll("-", "")}`;
	await onServer(async (server) => {
		await sql`create database ${sql.id(name)} template template0`.execute(server);
	});
	const db = connectDb(testServer(name));
	const drop = async () => {
		await db.destroy();
		await onServer(async (server) => {
			await sql`drop database if exists ${sql.id(name)} with (force)`.execute(server);
		});
	};
	return { name, db, drop };
}

/** `revisions` 스키마의 테이블 이름들, 코드 단위 순. */
export async function revisionsTables(db: QueryExecutorProvider): Promise<string[]> {
	const { rows } = await sql<{ name: string }>`
		select table_name as name from information_schema.tables where table_schema = 'revisions'
	`.execute(db);
	return rows.map((row) => row.name).sort();
}

/** `revisions` 스키마 테이블의 열마다 `format_type` 표기의 타입. */
export async function revisionsColumnTypesOf(
	db: QueryExecutorProvider,
	table: string,
): Promise<Record<string, string>> {
	const { rows } = await sql<{ name: string; type: string }>`
		select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
		from pg_attribute a
		where a.attrelid = to_regclass(${`revisions.${table}`}) and a.attnum > 0 and not a.attisdropped
	`.execute(db);
	return Object.fromEntries(rows.map((row) => [row.name, row.type]));
}

/** `revisions.revisions`의 고유 제약 이름과 열 목록. */
export async function uniqueConstraintColumns(db: QueryExecutorProvider, name: string): Promise<string[]> {
	const { rows } = await sql<{ col: string }>`
		select a.attname as col
		from pg_constraint c
		join unnest(c.conkey) with ordinality as k(attnum, ord) on true
		join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
		where c.conrelid = to_regclass('revisions.revisions') and c.contype = 'u' and c.conname = ${name}
		order by k.ord
	`.execute(db);
	return rows.map((row) => row.col);
}

/** `revisions.revisions`의 일반 색인 열 목록. */
export async function indexColumns(db: QueryExecutorProvider, name: string): Promise<string[]> {
	const { rows } = await sql<{ col: string }>`
		select a.attname as col
		from pg_index i
		join pg_class idx on idx.oid = i.indexrelid
		join unnest(i.indkey) with ordinality as k(attnum, ord) on true
		join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
		where i.indrelid = to_regclass('revisions.revisions') and idx.relname = ${name}
		order by k.ord
	`.execute(db);
	return rows.map((row) => row.col);
}

/** 현재 연결의 `search_path` 값. */
export async function searchPath(db: QueryExecutorProvider): Promise<string> {
	const { rows } = await sql<{ search_path: string }>`show search_path`.execute(db);
	return rows[0]?.search_path ?? "";
}

/** `migrations` 테이블의 행을 `[source, name]` 쌍으로 돌려준다. */
export async function recordedMigrations(db: QueryExecutorProvider): Promise<[string, string][]> {
	const { rows } = await sql<{ source: string; name: string }>`select source, name from migrations`.execute(db);
	return rows.map((row): [string, string] => [row.source, row.name]);
}

/** 실행이 거절되면 그 오류 코드, 성공하면 null. */
export async function codeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code?: string }) => error.code ?? null,
	);
}

/** 한 번 열리는 문: `pass`를 부른 쪽은 `open`될 때까지 기다리고, `reached`는 문 앞에 닿았을 때 풀린다. */
export interface Gate {
	reached: Promise<void>;
	open: () => void;
	pass: () => Promise<void>;
}

export function gate(): Gate {
	const reached = Promise.withResolvers<void>();
	const opened = Promise.withResolvers<void>();
	async function pass(): Promise<void> {
		reached.resolve();
		await opened.promise;
	}
	return { reached: reached.promise, open: () => opened.resolve(), pass };
}

/** `pattern`에 맞는 첫 쿼리 실행 직후 `hold`가 끝날 때까지 결과를 붙잡는 DB 래퍼. */
export function holdingAfter<DB>(db: Kysely<DB>, pattern: RegExp, hold: () => Promise<void>): Kysely<DB> {
	const executor = db.getExecutor();
	const held = new Set<string>();
	let armed = true;
	return db.withPlugin({
		transformQuery({ node, queryId }) {
			if (armed && pattern.test(executor.compileQuery(node, queryId).sql)) {
				armed = false;
				held.add(queryId.queryId);
			}
			return node;
		},
		async transformResult({ result, queryId }) {
			if (held.delete(queryId.queryId)) await hold();
			return result;
		},
	});
}

/** 이 DB에서 잠금을 기다리는 연결이 `count`개 이상이 될 때까지 기다린다. */
export async function waitForLockWaits(db: QueryExecutorProvider, count: number): Promise<void> {
	await vi.waitFor(
		async () => {
			const { rows } = await sql<{ waiting: number }>`
				select count(*)::int as waiting from pg_stat_activity
				where datname = current_database() and wait_event_type = 'Lock'
			`.execute(db);
			if ((rows[0]?.waiting ?? 0) < count) throw new Error("잠금 대기 연결이 아직 없다");
		},
		{ timeout: 3000, interval: 10 },
	);
}
