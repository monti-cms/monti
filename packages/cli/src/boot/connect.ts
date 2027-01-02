import { type Database, startMonti } from "@monti-cms/core";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import type { LoadedProject } from "../migrate/runner";
import { CliError } from "../parse/error";

/** 부팅이 읽는 환경 변수(`loadEnv`가 합친 것). */
type Env = Record<string, string | undefined>;

/** `withMonti`에 넘기는 것: 불러온 프로젝트와 환경 변수. */
interface MontiOptions {
	project: LoadedProject;
	env: Env;
}

/** `withMonti`가 콜백에 넘기는 것: 조립한 엔진과 그 엔진이 쓰는 DB 연결. */
interface MontiContext {
	monti: ReturnType<typeof startMonti>;
	db: Kysely<Database>;
}

/**
 * `env.DATABASE_URL`의 PostgreSQL에 연결해 `run`을 실행하고, 성공하든 실패하든 연결을 닫는다. `DATABASE_URL`이 없거나
 * 비어 있으면 연결하지 않고 실행 오류다.
 */
export async function withDb<T>(env: Env, run: (db: Kysely<Database>) => Promise<T>): Promise<T> {
	const url = env.DATABASE_URL;
	if (!url) throw new CliError(1, "DATABASE_URL 환경 변수가 없다");
	const pool = new pg.Pool({ connectionString: url });
	const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
	try {
		await connectPool(pool);
		return await run(db);
	} finally {
		await db.destroy();
		// Kysely는 한 번도 쿼리하지 않은 인스턴스의 풀을 닫지 않는다. 먼저 확보했던 연결과 초기 연결 실패도 같은 경로로 정리한다.
		if (!pool.ending) await pool.end();
	}
}

/** 처음 연결할 때만 DB 준비 오류를 실행 전 안내로 바꾼다. 콜백에서 발생한 SQL·외부 연결 오류는 그대로 전달한다. */
async function connectPool(pool: pg.Pool): Promise<void> {
	try {
		const connection = await pool.connect();
		connection.release();
	} catch (error) {
		const { code } = Object(error) as { code?: unknown };
		if (code === "3D000")
			throw new CliError(1, "DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다.");
		if (code === "ECONNREFUSED")
			throw new CliError(1, "DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다.");
		throw error;
	}
}

/**
 * `withDb`로 연결한 DB와 `project`로 `startMonti`를 불러 엔진을 조립하고 `run`에 넘긴다. 조립은 DB를 건드리지 않으므로
 * 테이블은 `monti migrate up`(`migrateMonti`)으로 미리 준비되어 있어야 한다. `env.MONTI_SECRET`이 있으면 `keys`의 암호화
 * 비밀값으로 넘긴다. `run`이 끝난 뒤 DB 연결을 닫기 전에 진행 중인 `onEvent` 구독자 완료(`monti.flushEvents()`)를 기다린다.
 * 조립이나 `run`이 실패해도 연결을 닫고 그 오류를 그대로 던진다.
 */
export async function withMonti<T>(
	{ project, env }: MontiOptions,
	run: (context: MontiContext) => Promise<T>,
): Promise<T> {
	return withDb(env, async (db) => {
		const secret = env.MONTI_SECRET ? { secret: env.MONTI_SECRET } : {};
		const monti = startMonti({ db, ...project, ...secret });
		try {
			return await run({ monti, db });
		} finally {
			await monti.flushEvents();
		}
	});
}

/**
 * 연결한 서버가 스스로 알려 주는 대상 DB: `DB 이름 (주소:포트)`. 연결 문자열을 읽지 않으므로 비밀번호 같은 접속 정보가 섞일
 * 수 없다. Unix 소켓으로 연결해 서버 주소가 없으면(`inet_server_addr()`가 `null`) DB 이름만이다.
 */
export async function describeConnection(db: Kysely<Database>): Promise<string> {
	const { rows } = await sql<{ label: string }>`
		select concat_ws(' ', current_database(), '(' || host(inet_server_addr()) || ':' || inet_server_port() || ')') as label
	`.execute(db);
	return rows[0].label;
}
