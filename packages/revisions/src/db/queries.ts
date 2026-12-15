import { randomUUID } from "node:crypto";
import type { Database } from "@monti-cms/core";
import { sql, type Transaction } from "kysely";
import type { PublishedSnapshot, RevisionsDatabase } from "../types";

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

/** 원글 테이블에 더 이상 존재하지 않는 고아 이력을 삭제한다. 현재 연결의 `search_path`를 따른다. */
export async function deleteOrphanRevisions(trx: Transaction<Database>, collection: string): Promise<void> {
	await sql`
		delete from revisions.revisions r
		where r.collection = ${collection}
			and not exists (select 1 from ${sql.table(collection)} e where e.id = r.entry_id)
	`.execute(trx);
}
