import { randomUUID } from "node:crypto";
import type { Database } from "@monti-cms/core";
import { Kysely, PostgresDialect, type QueryExecutorProvider, sql } from "kysely";
import pg from "pg";
import { vi } from "vitest";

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
	db: Kysely<Database>;
	drop: () => Promise<void>;
}

function connectDb(config: pg.PoolConfig): Kysely<Database> {
	return new Kysely<Database>({ dialect: new PostgresDialect({ pool: new pg.Pool({ ...config, max: 6 }) }) });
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
	const name = `monti_inbox_test_${randomUUID().replaceAll("-", "")}`;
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
	return { db, drop };
}

/** 실행이 거절되면 그 오류 코드, 성공하면 null. */
export async function codeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code?: string }) => error.code ?? String(error),
	);
}

/** 여러 실행을 차례로 시작해 끝난 코드들을 모은다. */
export async function codesOf(runs: (() => Promise<unknown>)[]): Promise<(string | null)[]> {
	const codes: (string | null)[] = [];
	for (const run of runs) codes.push(await codeOf(run()));
	return codes;
}

/** 한 번 열리는 문: `pass`를 부른 쪽은 `open`될 때까지 기다리고, `reached`는 문 앞에 닿았을 때 풀린다. */
interface Gate {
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

/** `run`이 끝나거나, 이 DB에서 잠금을 기다리는 연결이 생길 때까지 기다린다. */
export async function settledOrWaiting(db: QueryExecutorProvider, run: Promise<unknown>): Promise<void> {
	let settled = false;
	const done = () => {
		settled = true;
	};
	void run.then(done, done);
	await vi.waitFor(
		async () => {
			const { rows } = await sql<{ waiting: number }>`
				select count(*)::int as waiting from pg_stat_activity
				where datname = current_database() and wait_event_type = 'Lock'
			`.execute(db);
			if (!settled && rows[0].waiting === 0) throw new Error("실행이 끝나지도 잠금을 기다리지도 않는다");
		},
		{ timeout: 5000, interval: 10 },
	);
}
