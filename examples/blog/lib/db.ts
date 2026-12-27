import type { Database } from "@monti-cms/core";
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

const shared = globalThis as { montiBlogDb?: Kysely<Database> };

function connect(): Kysely<Database> {
	const connectionString = process.env.DATABASE_URL;
	if (!connectionString) throw new Error("DATABASE_URL이 없다: .env.local에 PostgreSQL 주소를 적는다");
	return new Kysely<Database>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString }) }) });
}

/** 사이트의 DB 연결. 개발 서버가 모듈을 다시 불러와도, 서버의 묶음이 여럿이어도 연결 풀은 하나만 쓴다. */
shared.montiBlogDb ??= connect();
export const db = shared.montiBlogDb;
