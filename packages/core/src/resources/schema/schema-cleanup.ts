import { sql } from "kysely";
import type { WriteContext } from "../../engine/types";
import type { ReferenceChanges } from "./reference-changes";

type Db = WriteContext["db"];

/** 같은 경로를 쓰는 다른 컬렉션과 템플릿의 사용처는 남긴다. */
function deleteEntryUses(db: Db, collection: string) {
	return db
		.deleteFrom("media_uses")
		.where("source_kind", "=", "entry")
		.where(sql<boolean>`source_id in (select id from ${sql.table(collection)})`);
}

/** 컬렉션 테이블과 템플릿에서 아직 원본 ID를 읽을 수 있을 때 연결과 사용처를 정리한다. */
export async function cleanupBeforeSync(db: Db, changes: ReferenceChanges[], dropped: string[]): Promise<void> {
	for (const { collection, paths } of changes) {
		await sql`delete from ${sql.table(`${collection}_rels`)} where path in (${sql.join(paths)})`.execute(db);
		await deleteEntryUses(db, collection).where("field_path", "in", paths).execute();
	}
	if (dropped.length === 0) return;
	for (const key of dropped) await deleteEntryUses(db, key).execute();
	const templates = db.selectFrom("templates").select("id").where("collection", "in", dropped);
	await db.deleteFrom("media_uses").where("source_kind", "=", "template").where("source_id", "in", templates).execute();
	await db.deleteFrom("templates").where("collection", "in", dropped).execute();
}

/** 글의 `folder_id` 외래 키가 사라진 뒤 삭제된 컬렉션의 폴더를 휴지통까지 모두 지운다. */
export async function cleanupAfterSync(db: Db, dropped: string[]): Promise<void> {
	if (dropped.length > 0) await db.deleteFrom("folders").where("scope", "in", dropped).execute();
}
