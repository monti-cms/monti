import { type ControlledTransaction, type Kysely, sql } from "kysely";
import { repairPendingEntryMediaUses } from "./media-use-reindex";
import type { Migration } from "./types";

/** 출처와 그 출처에서 실행할 단계들. */
export type MigrationSource = readonly [string, readonly Migration[]];

interface AppliedStep {
	source: string;
	name: string;
}

/** 실행한 모든 단계의 `(source, name)`을 담는 이력 테이블을 없을 때만 만든다. */
async function ensureHistory<DB>(db: Kysely<DB>): Promise<void> {
	await db.schema
		.createTable("migrations")
		.ifNotExists()
		.addColumn("source", "text", (column) => column.notNull())
		.addColumn("name", "text", (column) => column.notNull())
		.addPrimaryKeyConstraint("migrations_pkey", ["source", "name"])
		.execute();
}

/** `source`에서 이미 실행된 단계의 이름들. */
async function ranNames<DB>(db: Kysely<DB>, source: string): Promise<Set<string>> {
	const { rows } = await sql<{ name: string }>`select name from migrations where source = ${source}`.execute(db);
	return new Set(rows.map((row) => row.name));
}

/** 실제 적용과 시험 실행이 함께 사용하는 단계 실행 및 이력 기록. */
async function runRecorded<DB>(db: Kysely<DB>, source: string, migration: Migration): Promise<void> {
	await migration.up(db);
	await repairPendingEntryMediaUses(db, "step");
	await sql`insert into migrations (source, name) values (${source}, ${migration.name})`.execute(db);
}

/** 이름이 같은 단계가 둘 이상 있으면 아무것도 실행하기 전에 거절한다. */
export function checkMigrationStepNames(migrations: readonly Migration[]): void {
	const names = migrations.map((migration) => migration.name);
	const duplicate = names.find((name, index) => names.indexOf(name) !== index);
	if (duplicate !== undefined) throw new Error(`마이그레이션 단계 이름 "${duplicate}"이 중복된다`);
}

/** 모든 출처의 마이그레이션이 같이 쓰는 세션 잠금 키: 동시에 실행된 `migrate`는 하나씩 차례로 실행된다. */
const MIGRATE_LOCK = sql`hashtextextended('monti:migrate', 0)`;

/** 연결 하나를 잡아 세션 잠금을 건 채로 전체 출처의 계획을 실행한다. */
async function locked<DB, T>(db: Kysely<DB>, run: (conn: Kysely<DB>) => Promise<T>): Promise<T> {
	return db.connection().execute(async (conn) => {
		await sql`select pg_advisory_lock(${MIGRATE_LOCK})`.execute(conn);
		try {
			return await run(conn);
		} finally {
			await sql`select pg_advisory_unlock(${MIGRATE_LOCK})`.execute(conn);
		}
	});
}

/** 잠금 안에서 적용 이력을 읽고 아직 하지 않은 단계만 실행한다. 트랜잭션의 범위는 두 실행 방식이 정한다. */
async function runPending<DB>(
	db: Kysely<DB>,
	sources: readonly MigrationSource[],
	run: (source: string, step: Migration) => Promise<void>,
): Promise<AppliedStep[]> {
	await ensureHistory(db);
	const applied: AppliedStep[] = [];
	for (const [source, steps] of sources) {
		const ran = await ranNames(db, source);
		for (const step of steps) {
			if (ran.has(step.name)) continue;
			await run(source, step);
			applied.push({ source, name: step.name });
		}
	}
	return applied;
}

/** 시험 실행의 롤백 오류가 원래 실행 오류를 가리지 않게 한다. */
async function rollbackQuietly<DB>(tx: ControlledTransaction<DB>): Promise<void> {
	try {
		await tx.rollback().execute();
	} catch {
		// 연결이 끊어진 경우 서버가 끝나지 않은 트랜잭션을 되돌린다.
	}
}

/** 시험 실행은 전체 출처를 한 트랜잭션으로 실행하고 반드시 롤백한다. */
async function dryRunSources<DB>(db: Kysely<DB>, sources: readonly MigrationSource[]): Promise<AppliedStep[]> {
	const tx = await db.startTransaction().execute();
	try {
		const applied = await runPending(tx, sources, (source, step) => runRecorded(tx, source, step));
		await repairPendingEntryMediaUses(tx, applied.length === 0 ? "standalone" : "step");
		return applied;
	} finally {
		await rollbackQuietly(tx);
	}
}

async function realRunSources<DB>(db: Kysely<DB>, sources: readonly MigrationSource[]): Promise<AppliedStep[]> {
	const applied = await runPending(db, sources, (source, step) =>
		db.transaction().execute((tx) => runRecorded(tx, source, step)),
	);
	await db.transaction().execute((tx) => repairPendingEntryMediaUses(tx, "standalone"));
	return applied;
}

/** 같은 출처 계획과 단계 실행을 사용한다. 실제 적용은 각 단계의 성공을 커밋하고 시험 실행은 모두 롤백한다. */
export async function runMigrationSources<DB>(
	db: Kysely<DB>,
	sources: readonly MigrationSource[],
	dryRun = false,
): Promise<AppliedStep[]> {
	for (const [, steps] of sources) checkMigrationStepNames(steps);
	return locked(db, (conn) => (dryRun ? dryRunSources(conn, sources) : realRunSources(conn, sources)));
}

/**
 * 출처 `source`의 단계를 배열 순서대로 한 번씩 실행한다. 이미 기록된 단계는 건너뛴다. 실패한 단계는 롤백하고 오류를
 * 던지며, 앞 단계는 남고 뒤 단계는 실행하지 않는다. 중복 단계 이름은 실행 전에 거절한다.
 */
export async function migrate<DB>(db: Kysely<DB>, source: string, migrations: readonly Migration[]): Promise<void> {
	await runMigrationSources(db, [[source, migrations]]);
}
