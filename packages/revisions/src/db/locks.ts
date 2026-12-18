import { type QueryExecutorProvider, sql } from "kysely";

/**
 * `(entry_id, locale)` 단위의 트랜잭션 자문 잠금. 같은 글·언어의 동시 발행 이력 기록과 언어 삭제 정리가 버전 번호를
 * 두고 경합하지 않게 직렬화한다. 트랜잭션이 끝나면 자동으로 풀린다.
 */
export async function lockEntryLocale(db: QueryExecutorProvider, entryId: string, locale: string): Promise<void> {
	await sql`select pg_advisory_xact_lock(hashtextextended(${`monti:revisions:${entryId}:${locale}`}, 0))`.execute(db);
}
