import type { Database } from "@monti-cms/core";
import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";
import { type Kysely, type QueryExecutorProvider, sql } from "kysely";
import { vi } from "vitest";

export type TestDatabase = DatabaseFixture<Database>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<Database>("inbox", 6);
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
