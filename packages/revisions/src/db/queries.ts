import { randomUUID } from "node:crypto";
import type { Database, ListResult } from "@monti-cms/core";
import { type Kysely, sql, type Transaction } from "kysely";
import type { PublishedSnapshot, Revision, RevisionSummary, RevisionsDatabase } from "../types";

/** PostgreSQL `undefined_table`(`42P01`) 오류인지 판별한다. */
export function isUndefinedTableError(error: unknown): boolean {
	return typeof error === "object" && error !== null && "code" in error && error.code === "42P01";
}

/**
 * `<collection>_data`의 작업본 행에 `FOR KEY SHARE` 잠금을 걸어 아직 살아 있는지 확인한다.
 * 프로세스 간 발행↔삭제 경합으로 이미 영구 삭제된 글·언어에 고아 이력이 삽입되는 것을 막는다.
 */
export async function hasDraftCopy(
	trx: Transaction<Database>,
	collection: string,
	entryId: string,
	locale: string,
): Promise<boolean> {
	const { rows } = await sql<{ exists: number }>`
		select 1 as exists from ${sql.table(`${collection}_data`)}
		where entry_id = ${entryId} and locale = ${locale} and status = 'draft'
		for key share
	`.execute(trx);
	return rows.length > 0;
}

/** `(entry_id, locale)`의 다음 순번(`COALESCE(MAX(version), 0) + 1`)으로 발행 스냅샷을 삽입한다. */
export async function insertRevision(trx: Transaction<Database>, entry: PublishedSnapshot): Promise<void> {
	const db = trx.$extendTables<RevisionsDatabase>();
	const latest = await db
		.selectFrom("revisions.revisions")
		.select((eb) => eb.fn.max("version").as("max"))
		.where("entry_id", "=", entry.id)
		.where("locale", "=", entry.locale)
		.executeTakeFirst();
	const version = (latest?.max ?? 0) + 1;
	await db
		.insertInto("revisions.revisions")
		.values({
			id: randomUUID(),
			entry_id: entry.id,
			collection: entry.collection,
			locale: entry.locale,
			version,
			slug: entry.slug,
			fields: JSON.stringify(entry.fields),
			body: entry.body === undefined ? null : JSON.stringify(entry.body),
			published_at: entry.published_at,
		})
		.execute();
}

/** `(entry_id, locale)`에서 최신 `maxPerLocale`개 버전만 남기고 나머지 오래된 이력을 삭제한다. */
export async function pruneOldRevisions(
	trx: Transaction<Database>,
	entryId: string,
	locale: string,
	maxPerLocale: number,
): Promise<void> {
	const db = trx.$extendTables<RevisionsDatabase>();
	const kept = db
		.selectFrom("revisions.revisions")
		.select("id")
		.where("entry_id", "=", entryId)
		.where("locale", "=", locale)
		.orderBy("version", "desc")
		.limit(maxPerLocale);
	await db
		.deleteFrom("revisions.revisions")
		.where("entry_id", "=", entryId)
		.where("locale", "=", locale)
		.where("id", "not in", kept)
		.execute();
}

/** 해당 `(entry_id, locale)`의 모든 이력을 삭제한다. */
export async function deleteLocaleRevisions(
	trx: Transaction<Database>,
	entryId: string,
	locale: string,
): Promise<void> {
	const db = trx.$extendTables<RevisionsDatabase>();
	await db.deleteFrom("revisions.revisions").where("entry_id", "=", entryId).where("locale", "=", locale).execute();
}

/** `revisions.revisions`에 이력이 남아 있는 고유 컬렉션 키 목록을 조회한다. */
export async function storedCollections(trx: Transaction<Database>): Promise<string[]> {
	const db = trx.$extendTables<RevisionsDatabase>();
	const rows = await db
		.selectFrom("revisions.revisions")
		.select("collection")
		.distinct()
		.orderBy("collection")
		.execute();
	return rows.map((row) => row.collection);
}

/** 스키마에서 제거된 컬렉션의 모든 이력을 삭제한다. */
export async function deleteCollectionRevisions(trx: Transaction<Database>, collection: string): Promise<void> {
	const db = trx.$extendTables<RevisionsDatabase>();
	await db.deleteFrom("revisions.revisions").where("collection", "=", collection).execute();
}

/** 원글 테이블에 더 이상 존재하지 않는 고아 이력을 삭제한다. 잠근 실제 DB 스키마를 지정한다. */
export async function deleteOrphanRevisions(
	trx: Transaction<Database>,
	scope: string,
	collection: string,
): Promise<void> {
	await sql`
		delete from revisions.revisions r
		where r.collection = ${collection}
			and not exists (select 1 from ${sql.id(scope, collection)} e where e.id = r.entry_id)
	`.execute(trx);
}

/** 요약 목록(`revisions.list`)에 노출할 열 목록(`fields`·`body` 제외). */
const SUMMARY_COLUMNS = [
	"id",
	"entry_id",
	"collection",
	"locale",
	"version",
	"slug",
	"published_at",
	"created_at",
] as const;

type DbConn = Kysely<Database> | Transaction<Database>;

/** 이미 트랜잭션 안이면 그대로 쓰고, 직접 읽기면 읽기 전용 `REPEATABLE READ` 스냅샷에서 실행한다. */
function inReadSnapshot<T>(db: DbConn, run: (conn: DbConn) => Promise<T>): Promise<T> {
	if (db.isTransaction) return run(db);
	return db.transaction().setIsolationLevel("repeatable read").setAccessMode("read only").execute(run);
}

/** `entry_id`와 선택 `locale`로 필터링한 기본 조회 쿼리. */
function filteredRevisions(conn: DbConn, entryId: string, locale: string | undefined) {
	const query = conn
		.$extendTables<RevisionsDatabase>()
		.selectFrom("revisions.revisions")
		.where("entry_id", "=", entryId);
	return locale === undefined ? query : query.where("locale", "=", locale);
}

/** 일관된 스냅샷 안에서 발행 이력 요약 목록과 전체 개수를 조회한다. */
export function listRevisions(
	db: DbConn,
	query: { entry_id: string; locale?: string; order: "asc" | "desc"; limit: number; offset: number },
): Promise<ListResult<RevisionSummary>> {
	return inReadSnapshot(db, async (conn) => {
		const countRow = await filteredRevisions(conn, query.entry_id, query.locale)
			.select((eb) => eb.fn.countAll<number>().as("total"))
			.executeTakeFirstOrThrow();
		const base = filteredRevisions(conn, query.entry_id, query.locale).select(SUMMARY_COLUMNS);
		const ordered =
			query.locale === undefined
				? base.orderBy("created_at", query.order).orderBy("version", query.order).orderBy("id", query.order)
				: base.orderBy("version", query.order);
		const items = await ordered.limit(query.limit).offset(query.offset).execute();
		return { items, total: Number(countRow.total) };
	});
}

/** 이력 ID로 단건 스냅샷을 조회한다. `body`가 `null`이면 반환 객체에서 키를 생략한다. */
export async function findRevisionById(db: DbConn, id: string): Promise<Revision | undefined> {
	const row = await db
		.$extendTables<RevisionsDatabase>()
		.selectFrom("revisions.revisions")
		.selectAll()
		.where("id", "=", id)
		.executeTakeFirst();
	if (row === undefined) return undefined;
	const { body, ...rest } = row;
	return body === null ? rest : { ...rest, body };
}

/** 이력 ID 한 건을 삭제하고 실제 삭제 여부를 반환한다. */
export async function deleteRevisionById(trx: Transaction<Database>, id: string): Promise<boolean> {
	const deleted = await trx
		.$extendTables<RevisionsDatabase>()
		.deleteFrom("revisions.revisions")
		.where("id", "=", id)
		.returning("id")
		.executeTakeFirst();
	return deleted !== undefined;
}
