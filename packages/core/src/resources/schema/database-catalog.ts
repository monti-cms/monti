import { type QueryExecutorProvider, sql } from "kysely";
import { collectionVersionsTable, markedCollections } from "../../db/revision-storage";
import { fixedDataColumns } from "../../engine/schema-file";
import { fixedRelsColumns } from "./collection-tables";
import type { ColumnSpec } from "./columns";
import type { CollectionSnapshot, SchemaSnapshot } from "./snapshot";

/** 카탈로그에서 읽은 열 하나: `format_type` 표기의 타입과, 단일 열 외래 키가 없으면 `null`인 참조. */
interface CatalogColumn {
	name: string;
	type: string;
	references: NonNullable<ColumnSpec["references"]> | null;
}

function columnOf({ name, type, references }: CatalogColumn): ColumnSpec {
	return references === null ? { name, type } : { name, type, references };
}

/** 현재 스키마의 테이블 하나가 가진 열 중 `fixed`가 아닌 열들. */
async function columnsInDatabase(
	db: QueryExecutorProvider,
	table: string,
	fixed: readonly string[],
): Promise<ColumnSpec[]> {
	const { rows } = await sql<CatalogColumn>`
		select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, fk.reference as "references"
		from pg_attribute a
		join pg_class c on c.oid = a.attrelid
		join pg_namespace n on n.oid = c.relnamespace
		left join lateral (
			select json_build_object(
				'table', t.relname,
				'onDelete', case k.confdeltype when 'c' then 'cascade' else 'set null' end
			) as reference
			from pg_constraint k join pg_class t on t.oid = k.confrelid
			where k.conrelid = c.oid and k.contype = 'f' and k.conkey = array[a.attnum]
		) fk on true
		where n.nspname = current_schema() and c.relname = ${table} and a.attnum > 0 and not a.attisdropped
	`.execute(db);
	return rows.filter((row) => !fixed.includes(row.name)).map(columnOf);
}

/** DB에 있는 컬렉션 테이블의 스냅샷: 컬렉션마다 `_data`·`_rels` 테이블에서 고정 열을 뺀 열들. */
export async function snapshotInDatabase(db: QueryExecutorProvider): Promise<SchemaSnapshot> {
	const collections: [string, CollectionSnapshot][] = [];
	const { rows: recorded } = await sql<{ collection: string; semantic: string }>`
		select collection,semantic from ${sql.table(collectionVersionsTable)}
		where tableoid=to_regclass(format('%I.%I',current_schema(),${collectionVersionsTable}::text))
	`.execute(db);
	const meanings = new Map(recorded.map(({ collection, semantic }) => [collection, semantic]));
	for (const key of await markedCollections(db)) {
		const data = await columnsInDatabase(db, `${key}_data`, fixedDataColumns);
		collections.push([
			key,
			{ data, rels: await columnsInDatabase(db, `${key}_rels`, fixedRelsColumns), semantic: meanings.get(key) },
		]);
	}
	return { versionStorage: 1, collections: Object.fromEntries(collections) };
}
