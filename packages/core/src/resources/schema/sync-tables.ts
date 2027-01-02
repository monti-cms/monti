import { type Kysely, type QueryExecutorProvider, sql, type Transaction } from "kysely";
import { lockSchemaChanges } from "../../db/locks";
import type { Schema, WriteContext } from "../../engine/types";
import { snapshotInDatabase } from "./database-catalog";
import { referenceChanges } from "./reference-changes";
import { cleanupAfterSync, cleanupBeforeSync } from "./schema-cleanup";
import { planTableChanges } from "./schema-diff";

/** 앞선 트랜잭션이 커밋한 테이블을 기준으로 변경을 계획한다. */
async function planSync(db: QueryExecutorProvider, schema: Schema) {
	await lockSchemaChanges(db);
	return planTableChanges(await snapshotInDatabase(db), schema);
}

async function executeStatements(db: QueryExecutorProvider, statements: string[]): Promise<void> {
	for (const statement of statements) await sql.raw(statement).execute(db);
}

/** 개발 서버를 시작할 때 마이그레이션 CLI와 같은 규칙으로 컬렉션 테이블을 맞춘다. */
export async function syncSchemaTables<DB>(db: Kysely<DB> | Transaction<DB>, schema: Schema): Promise<void> {
	if (!db.isTransaction) return db.transaction().execute((tx) => syncSchemaTables<DB>(tx, schema));
	const { locks, statements, versions } = await planSync(db, schema);
	await executeStatements(db, [...locks, ...statements, ...versions]);
}

/** `schema.update` 트랜잭션에서 테이블 변경 전후로 없어진 참조와 컬렉션의 데이터를 정리한다. */
export async function applySchemaUpdate(db: WriteContext["db"], previous: Schema, next: Schema): Promise<void> {
	const { dropped, locks, statements, versions } = await planSync(db, next);
	await executeStatements(db, locks);
	await cleanupBeforeSync(db, referenceChanges(previous, next), dropped);
	await executeStatements(db, statements);
	await cleanupAfterSync(db, dropped);
	await executeStatements(db, versions);
}
