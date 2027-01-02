import { sql } from "kysely";
import { lockSchemaChanges } from "../locks";
import { createRevisionStorage, ensureLegacyStorageSql, markedCollections } from "../revision-storage";
import type { Migration, MigrationDb } from "../types";

/** 기존 0001 이력과 사본의 날짜·내용은 유지하고 저장 버전만 추가한다. */
async function upgrade(db: MigrationDb): Promise<void> {
	await lockSchemaChanges(db);
	const names = await markedCollections(db);
	const scope = (await sql<{ name: string }>`select current_schema() as name`.execute(db)).rows[0].name;
	for (const name of names) await sql`lock table ${sql.id(scope, `${name}_data`)} in access exclusive mode`.execute(db);
	await createRevisionStorage(db);
	for (const name of names) await sql.raw(ensureLegacyStorageSql(name)).execute(db);
}

export const coreRevisionMigration: Migration = { name: "0002-entry-revisions", up: upgrade };
