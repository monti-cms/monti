import { type QueryExecutorProvider, sql } from "kysely";
import { entryMediaReindexRetry, entryMediaUsesStatements, reindexEntryMediaUses } from "../entry-media-uses";
import { lockFolderScope, tryLockSchemaDefinition } from "../locks";
import { collectionVersionsTable } from "../revision-storage";
import type { Migration, MigrationDb } from "../types";

/** 현재 스키마의 저장 의미가 등록된 컬렉션들. */
async function registeredCollections(db: QueryExecutorProvider): Promise<string[]> {
	const { rows } = await sql<{ collection: string }>`
		select collection from ${sql.table(collectionVersionsTable)}
		where tableoid=to_regclass(format('%I.%I',current_schema(),${collectionVersionsTable}::text))
		order by collection
	`.execute(db);
	return rows.map((row) => row.collection);
}

/** 컬렉션과 미디어의 범위 잠금을 이름 순으로 먼저 잡는다. 스키마 변경이 진행 중이면 역순으로 기다리지 않고 되돌린다. */
async function lockReindex(db: QueryExecutorProvider): Promise<string[]> {
	const names = await registeredCollections(db);
	for (const scope of names.length === 0 ? [] : [...new Set([...names, "media"])].sort())
		await lockFolderScope(db, scope);
	if (!(await tryLockSchemaDefinition(db, "exclusive"))) throw new Error(entryMediaReindexRetry);
	const current = await registeredCollections(db);
	if (current.length !== names.length || current.some((name, i) => name !== names[i])) {
		throw new Error(entryMediaReindexRetry);
	}
	return names;
}

/** 등록된 기존 컬렉션과 구형 프로젝트의 이후 첫 등록을 모두 교정한다. 사본의 값·시각·버전은 건드리지 않는다. */
export async function reindexRegisteredEntryMediaUses(db: MigrationDb, prepare?: () => Promise<void>): Promise<void> {
	const names = await lockReindex(db);
	await prepare?.();
	for (const name of names) await reindexEntryMediaUses(db, name, null);
}

async function upgrade(db: MigrationDb): Promise<void> {
	return reindexRegisteredEntryMediaUses(db, async () => {
		for (const statement of entryMediaUsesStatements) await sql.raw(statement).execute(db);
	});
}

export const coreEntryMediaUsesMigration: Migration = { name: "0003-entry-media-uses", up: upgrade };
