import { randomUUID } from "node:crypto";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

export interface TestDatabase<DB = unknown> {
	name: string;
	url: string;
	db: Kysely<DB>;
	drop: () => Promise<void>;
}

/** 관리 DB 또는 같은 서버의 지정 DB에 연결하는 설정. */
export function testServer(database?: string): pg.PoolConfig {
	const url = process.env.TEST_DATABASE_URL;
	if (url === undefined) return { database: database ?? "postgres" };
	if (database === undefined) return { connectionString: url };
	return { connectionString: databaseUrl(database) };
}

/** CLI 자식 프로세스에서도 사용할 연결 문자열. */
function databaseUrl(database: string): string {
	const url = new URL(process.env.TEST_DATABASE_URL ?? "postgres://");
	url.pathname = `/${database}`;
	return url.href;
}

function connect<DB>(config: pg.PoolConfig, max: number): Kysely<DB> {
	return new Kysely<DB>({ dialect: new PostgresDialect({ pool: new pg.Pool({ ...config, max }) }) });
}

async function onServer(run: (server: Kysely<unknown>) => Promise<unknown>): Promise<void> {
	const server = connect<unknown>(testServer(), 1);
	try {
		await run(server);
	} finally {
		await server.destroy();
	}
}

/** 테스트마다 빈 DB를 만든다. 별도 연결이나 자식 프로세스는 호출자가 먼저 닫아야 한다. */
export async function createTestDatabase<DB = unknown>(prefix: string, max = 4): Promise<TestDatabase<DB>> {
	const name = `monti_${prefix}_test_${randomUUID().replaceAll("-", "")}`;
	await onServer((server) => sql`create database ${sql.id(name)} template template0`.execute(server));
	const db = connect<DB>(testServer(name), max);
	async function drop(): Promise<void> {
		await db.destroy();
		// pg-pool의 종료가 실제 세션 종료보다 먼저 완료될 수 있다. PostgreSQL이 기다리게 하고, 살아 있는 연결은 오류로 드러낸다.
		await onServer((server) => sql`drop database if exists ${sql.id(name)}`.execute(server));
	}
	return { name, url: databaseUrl(name), db, drop };
}
