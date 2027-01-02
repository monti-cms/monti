import { type QueryExecutorProvider, sql } from "kysely";
import { reindexEntryMediaUses } from "./entry-media-uses";
import { lockFolderScope, tryLockFolderScope, tryLockSchemaDefinition } from "./locks";
import { collectionMarker, collectionVersionsTable } from "./revision-storage";
import { sqlName, sqlString } from "./sql-text";
import type { MediaUsesTable, MigrationDb } from "./types";

const pendingTable = "__monti_entry_media_reindex_pending";
const queueFunction = "__monti_queue_entry_media_reindex";
export const mediaReindexRequired = "글 미디어 사용처 교정이 필요하다. monti migrate up을 실행해야 한다";
const reindexRetry = "글 미디어 사용처 교정과 다른 쓰기가 겹쳤다. 마이그레이션을 다시 실행해야 한다";
type Mode = "step" | "standalone";
type Use = Pick<MediaUsesTable, "source_kind" | "source_id" | "field_path">;

async function queueExists(db: QueryExecutorProvider): Promise<boolean> {
	const { rows } = await sql<{ ready: boolean }>`
		select to_regclass(format('%I.%I',current_schema(),${pendingTable}::text)) is not null as ready
	`.execute(db);
	return rows[0].ready;
}

/** 아직 등록되지 않은 Monti 컬렉션도 교정이 끝난 것이 아니다. 별도 사용자 테이블은 검사하지 않는다. */
function pendingCondition() {
	return sql<boolean>`exists(select 1 from ${sql.id(pendingTable)}) or exists(
		select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
		where n.nspname=current_schema() and c.relkind='r'
		and obj_description(c.oid,'pg_class')=${collectionMarker}
		and not exists(select 1 from ${sql.id(collectionVersionsTable)} v where v.collection=c.relname)
	)`;
}

export async function mediaUsesReady(db: QueryExecutorProvider): Promise<boolean> {
	if (!(await queueExists(db))) return false;
	const { rows } = await sql<{ ready: boolean }>`select not (${pendingCondition()}) as ready`.execute(db);
	return rows[0].ready;
}

/** 준비 여부와 실제 사용처는 같은 SQL 시점에서 본다. 0002만 적용된 DB에서는 예약 객체를 조회하지 않는다. */
export async function readMediaUses(db: QueryExecutorProvider, id: string): Promise<{ ready: boolean; uses: Use[] }> {
	if (!(await queueExists(db))) return { ready: false, uses: [] };
	const { rows } = await sql<{ ready: boolean; uses: Use[] }>`
		select not (${pendingCondition()}) as ready,
			coalesce(jsonb_agg(jsonb_build_object('source_kind',source_kind,'source_id',source_id,'field_path',field_path)),'[]'::jsonb) as uses
		from media_uses where media_id=${id}::uuid
	`.execute(db);
	return rows[0];
}

/** 늦은 등록을 기록할 뿐, 스키마나 본문을 해석하지 않는 예약 객체. 빈 컬렉션은 처음부터 준비된 상태다. */
export async function installMediaUseQueue(db: MigrationDb): Promise<void> {
	await sql
		.raw(`create table ${sqlName(pendingTable)} (
		collection text primary key references ${sqlName(collectionVersionsTable)}(collection) on delete cascade
	)`)
		.execute(db);
	const body = `declare has_entries boolean;
	begin
		execute format('select exists(select 1 from %I.%I)',TG_TABLE_SCHEMA,NEW.collection) into has_entries;
		if has_entries then
			execute format('insert into %I.%I(collection) values($1) on conflict do nothing',TG_TABLE_SCHEMA,${sqlString(pendingTable)}) using NEW.collection;
		end if;
		return NEW;
	end;`;
	await sql
		.raw(`create function ${sqlName(queueFunction)}() returns trigger language plpgsql as ${sqlString(body)}`)
		.execute(db);
	await sql
		.raw(`create trigger ${sqlName(queueFunction)} after insert on ${sqlName(collectionVersionsTable)}
		for each row execute function ${sqlName(queueFunction)}()`)
		.execute(db);
}

async function namesOf(db: QueryExecutorProvider, table: string): Promise<string[]> {
	const { rows } = await sql<{
		collection: string;
	}>`select collection from ${sql.id(table)} order by collection`.execute(db);
	return rows.map(({ collection }) => collection);
}

async function lockTargets(db: QueryExecutorProvider, names: string[], mode: Mode): Promise<void> {
	// 등록된 대상이 없으면 미디어 행·사용처를 읽거나 쓰지 않는다. 0002를 방금 수행한 dry-run도 역순 잠금을 잡지 않는다.
	const scopes = names.length === 0 ? [] : [...new Set([...names, "media"])].sort();
	for (const scope of scopes) {
		if (mode === "standalone") await lockFolderScope(db, scope);
		else if (!(await tryLockFolderScope(db, scope))) throw new Error(reindexRetry);
	}
	if (!(await tryLockSchemaDefinition(db, "exclusive"))) throw new Error(reindexRetry);
}

async function stableNames(db: QueryExecutorProvider, table: string, names: string[]): Promise<void> {
	if (JSON.stringify(await namesOf(db, table)) !== JSON.stringify(names)) throw new Error(reindexRetry);
}

async function repairNames(db: QueryExecutorProvider, names: string[]): Promise<void> {
	await reindexEntryMediaUses(
		db,
		names.map((collection) => ({ collection, ids: null })),
	);
	if (names.length > 0 && (await queueExists(db))) {
		await sql`delete from ${sql.id(pendingTable)} where collection=any(${names}::text[])`.execute(db);
	}
}

/** 0003은 기존 등록 컬렉션 전체를 교정하고 예약 객체 및 이력을 같은 트랜잭션에서 확정한다. */
export async function reindexRegisteredEntryMediaUses(db: MigrationDb, prepare?: () => Promise<void>): Promise<void> {
	const names = await namesOf(db, collectionVersionsTable);
	await lockTargets(db, names, "standalone");
	await stableNames(db, collectionVersionsTable, names);
	await prepare?.();
	await repairNames(db, names);
}

/** 실제 등록과 이력 기록 사이 또는 단계가 없는 재실행에서 같은 교정을 실행한다. */
export async function repairPendingEntryMediaUses(db: QueryExecutorProvider, mode: Mode): Promise<void> {
	if (!(await queueExists(db))) return;
	const names = await namesOf(db, pendingTable);
	if (names.length === 0) return;
	await lockTargets(db, names, mode);
	await stableNames(db, pendingTable, names);
	await repairNames(db, names);
}
