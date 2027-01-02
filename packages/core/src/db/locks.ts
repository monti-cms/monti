import { type QueryExecutorProvider, sql } from "kysely";

/**
 * 스키마·설정 변경의 트랜잭션 잠금. 컬렉션 테이블을 맞추는 일(`schema.update`, `migrateMonti`)과 스키마·설정 파일을 바꾸는
 * 쓰기가 이 잠금을 잡고 하나씩 차례로 실행된다. 트랜잭션이 끝나면 풀린다. 같은 트랜잭션에서 다시 잡아도 기다리지 않는다.
 */
const schemaLockKeySql = "hashtextextended('monti:schema', 0)";
export const schemaChangeLockSql = `select pg_advisory_xact_lock(${schemaLockKeySql})`;

export async function lockSchemaChanges(db: QueryExecutorProvider): Promise<void> {
	await sql.raw(schemaChangeLockSql).execute(db);
}

/** 독립 트랜잭션의 이력 정리는 다른 행을 잠그기 전에 적용 정의의 공유 잠금을 잡는다. */
export async function lockSchemaDefinitionShared(db: QueryExecutorProvider): Promise<void> {
	await sql.raw(`select pg_advisory_xact_lock_shared(${schemaLockKeySql})`).execute(db);
}

/** 전체 컬렉션의 정의 고정과 이미 고정한 단계의 배타 잠금 전환은 기다리지 않는다. */
export async function tryLockSchemaDefinition(
	db: QueryExecutorProvider,
	mode: "shared" | "exclusive",
): Promise<boolean> {
	const operation = mode === "shared" ? "pg_try_advisory_xact_lock_shared" : "pg_try_advisory_xact_lock";
	const { rows } = await sql<{
		locked: boolean;
	}>`select ${sql.raw(operation)}(${sql.raw(schemaLockKeySql)}) as locked`.execute(db);
	return rows[0]?.locked === true;
}

/**
 * `scope`(컬렉션 키 또는 `"media"`)의 트랜잭션 잠금. 그 `scope`의 폴더 구조를 바꾸거나 폴더에 항목을 넣고 옮기는 쓰기, 휴지통에서
 * 꺼내거나 영구 삭제하는 쓰기, 그 컬렉션의 글을 쓰는(슬러그를 정하는) 쓰기가 잡고 하나씩 차례로 실행되어, 서로의 커밋 전
 * 상태로 판정하지 않는다. 글 행 잠금보다 먼저 잡는다. 트랜잭션이 끝나면 풀린다. 같은 트랜잭션에서 다시 잡아도 기다리지 않는다.
 */
export async function lockFolderScope(db: QueryExecutorProvider, scope: string): Promise<void> {
	await sql`select pg_advisory_xact_lock(${folderScopeKey(scope)})`.execute(db);
}

function folderScopeKey(scope: string) {
	return sql`hashtextextended(${`monti:folders:${scope}`}, 0)`;
}

/** 잠금 순서가 이미 스키마 쪽에서 시작된 이관 단계는 역순으로 기다리지 않는다. */
export async function tryLockFolderScope(db: QueryExecutorProvider, scope: string): Promise<boolean> {
	const { rows } = await sql<{
		locked: boolean;
	}>`select pg_try_advisory_xact_lock(${folderScopeKey(scope)}) as locked`.execute(db);
	return rows[0]?.locked === true;
}

/**
 * 플러그인 출처 `(source_kind, source_id)`의 `media_uses` 행을 바꾸는 쓰기의 트랜잭션 잠금. 아직 행이 없는 출처도 잠가, 같은 출처를
 * 동시에 교체·삭제하는 쓰기가 하나씩 차례로 실행된다. `source_id`는 소문자로 맞춰 넘긴다. 미디어 행 잠금보다 먼저 잡는다.
 * 트랜잭션이 끝나면 풀린다.
 */
export async function lockMediaUseSource(
	db: QueryExecutorProvider,
	source_kind: string,
	source_id: string,
): Promise<void> {
	const key = `monti:media-uses:${source_kind}:${source_id}`;
	await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(db);
}
