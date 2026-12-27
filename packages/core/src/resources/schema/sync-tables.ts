import { type QueryExecutorProvider, sql } from "kysely";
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
export async function syncSchemaTables(db: QueryExecutorProvider, schema: Schema): Promise<void> {
	const { statements } = await planSync(db, schema);
	await executeStatements(db, statements);
}

/** `schema.update` 트랜잭션에서 테이블 변경 전후로 없어진 참조와 컬렉션의 데이터를 정리한다. */
export async function applySchemaUpdate(db: WriteContext["db"], previous: Schema, next: Schema): Promise<void> {
	const { dropped, statements } = await planSync(db, next);
	await cleanupBeforeSync(db, referenceChanges(previous, next), dropped);
	await executeStatements(db, statements);
	await cleanupAfterSync(db, dropped);
}
