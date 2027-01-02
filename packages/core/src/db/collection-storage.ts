import { sql, type Transaction } from "kysely";
import { lockSchemaDefinitionShared } from "./locks";
import { collectionMarker, collectionVersionsTable } from "./revision-storage";
import type { Database } from "./types";

interface CatalogObject {
	kind: string;
	marker: string | null;
}

type CollectionStorage = { state: "present" | "removed"; scope: string } | { state: "unresolved" };

/** 현재 DB 스키마에서 확인할 예약 등록 테이블과 컬렉션의 세 물리 테이블. */
async function collectionCatalog(trx: Transaction<Database>, collection: string) {
	const names = [collectionVersionsTable, collection, `${collection}_data`, `${collection}_rels`];
	const { rows } = await sql<{ scope: string | null; name: string | null; kind: string | null; marker: string | null }>`
		select current_schema() as scope,c.relname as name,c.relkind as kind,obj_description(c.oid,'pg_class') as marker
		from (select 1) as one left join pg_namespace n on n.nspname=current_schema()
		left join pg_class c on c.relnamespace=n.oid and c.relname=any(${names}::text[])
	`.execute(trx);
	const objects = new Map<string, CatalogObject>();
	for (const { name, kind, marker } of rows) {
		if (name !== null && kind !== null) objects.set(name, { kind, marker });
	}
	return { scope: rows[0].scope, objects };
}

async function registrationState(trx: Transaction<Database>, scope: string, collection: string) {
	const { rows } = await sql<{ epoch: string | null; semantic: string | null }>`
		select epoch::text as epoch,semantic from ${sql.id(scope, collectionVersionsTable)} where collection=${collection}
	`.execute(trx);
	if (rows.length === 0) return "absent";
	const row = rows[0];
	return rows.length === 1 && typeof row.epoch === "string" && typeof row.semantic === "string"
		? "registered"
		: "unresolved";
}

/**
 * 서버 플러그인의 이력 정리를 위한 적용 컬렉션 확인. 다른 행을 잠그기 전에 같은 트랜잭션의 스키마 공유 잠금을
 * 잡아 판정이 끝난 뒤 삭제를 커밋할 때까지 관리되는 스키마 변경이 끼지 않는다. 확인할 수 없는 구조는 제거로 판단하지 않는다.
 */
export async function lockCollectionStorage(
	trx: Transaction<Database>,
	collection: string,
): Promise<CollectionStorage> {
	if (!trx.isTransaction) throw new Error("컬렉션 저장 확인은 트랜잭션에서만 실행해야 한다");
	await lockSchemaDefinitionShared(trx);
	const { scope, objects } = await collectionCatalog(trx, collection);
	if (scope === null || objects.get(collectionVersionsTable)?.kind !== "r") return { state: "unresolved" };
	const registration = await registrationState(trx, scope, collection);
	const tables = [collection, `${collection}_data`, `${collection}_rels`];
	if (
		registration === "registered" &&
		objects.get(collection)?.marker === collectionMarker &&
		tables.every((name) => objects.get(name)?.kind === "r")
	)
		return { state: "present", scope };
	if (registration === "absent" && tables.every((name) => !objects.has(name))) return { state: "removed", scope };
	return { state: "unresolved" };
}
