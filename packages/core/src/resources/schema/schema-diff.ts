import { schemaChangeLockSql } from "../../db/locks";
import {
	collectionVersionsTable,
	ensureLegacyStorageSql,
	nextRevisionText,
	publishedFromRevisionColumn,
	revisionColumn,
} from "../../db/revision-storage";
import { sqlName, sqlString } from "../../db/sql-text";
import { MontiError } from "../../engine/errors";
import { fixedDataColumns, isCollectionKey, MAX_IDENTIFIER_BYTES } from "../../engine/schema-file";
import type { Schema } from "../../engine/types";
import { createStatements, dropStatement, fixedRelsColumns } from "./collection-tables";
import { columnDiff } from "./column-diff";
import { invalidatesEpoch } from "./semantic";
import { type CollectionSnapshot, type SchemaSnapshot, snapshotOf } from "./snapshot";

const noColumns: CollectionSnapshot = { data: [], rels: [] };
const registry = sqlName(collectionVersionsTable);

type SnapshotSource = "이전 _snapshot.json" | "현재 DB 스키마";

/** 식별자의 Unicode 표기는 유지하되 한 줄 안내에서 제어 문자와 방향 제어가 작동하지 않게 한다. */
function identifierLabel(name: string): string {
	return JSON.stringify(name).replace(
		/[\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u206f]/g,
		(character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);
}

/** 사용자 스냅샷이 시스템의 고정 열을 변경하지 못하게 한다. */
function validateSnapshot(prev: SchemaSnapshot, source: SnapshotSource): void {
	const allowedName = (name: string) =>
		name !== "" && !name.includes('"') && !name.includes(".") && Buffer.byteLength(name) <= MAX_IDENTIFIER_BYTES;
	for (const [name, { data, rels }] of Object.entries(prev.collections)) {
		if (!isCollectionKey(name) || ![name, `${name}_data`, `${name}_rels`].every(allowedName))
			throw new MontiError(
				"BAD_REQUEST",
				`${source}의 컬렉션 식별자 ${identifierLabel(name)}는 허용되지 않는다. ${source} 확인이 필요하다`,
			);
		for (const [role, columns, fixed] of [
			["_data", data, fixedDataColumns],
			["_rels", rels, fixedRelsColumns],
		] as const) {
			const reserved = [...fixed, revisionColumn, publishedFromRevisionColumn];
			for (const column of columns) {
				if (!allowedName(column.name))
					throw new MontiError(
						"BAD_REQUEST",
						`${source}의 ${identifierLabel(name + role)} 사용자 열 목록의 열 식별자 ${identifierLabel(column.name)}는 허용되지 않는다. ${source} 확인이 필요하다`,
					);
				const systemColumn = reserved.find((key) => key === column.name);
				if (systemColumn !== undefined)
					throw new MontiError(
						"BAD_REQUEST",
						`${source}의 ${identifierLabel(name + role)} 사용자 열 목록에 고정·예약 열 ${identifierLabel(systemColumn)}이 있다. ${source} 확인이 필요하다`,
					);
			}
		}
	}
}

function collectionDiff(key: string, prev: CollectionSnapshot, next: CollectionSnapshot): string[] {
	return [...columnDiff(`${key}_data`, prev.data, next.data), ...columnDiff(`${key}_rels`, prev.rels, next.rels)];
}

/** 이전 테이블을 다른 search_path의 같은 이름으로 대신 찾거나 다른 적용 정의를 덮어쓰지 않는다. */
function scopeGuard(before: Map<string, CollectionSnapshot>): string {
	const objects = [
		collectionVersionsTable,
		"__monti_revision_seq",
		...[...before.keys()].flatMap((key) => [key, `${key}_data`, `${key}_rels`]),
	]
		.map(sqlString)
		.join(", ");
	const checks = [...before]
		.filter(([, value]) => value.semantic !== undefined)
		.map(
			([name, old]) => `
		if not exists (select 1 from ${registry} where collection=${sqlString(name)} and semantic=${sqlString(old.semantic as string)}) then
			raise exception '이전 스키마 저장 의미와 DB 적용 정의가 다르다';
		end if;`,
		)
		.join("\n");
	const body = `begin
		if exists (select 1 from unnest(array[${objects}]::text[]) as expected(name)
			where to_regclass(format('%I.%I',current_schema(),expected.name)) is null)
		then raise exception '현재 스키마에 필요한 버전 저장 구조 또는 컬렉션 테이블이 없다'; end if;
${checks}
	end;`;
	return `do ${sqlString(body)}`;
}

interface TablePlan {
	dropped: string[];
	locks: string[];
	statements: string[];
	versions: string[];
}

/** 컬렉션 하나의 DDL과 새 저장 의미 기록. */
function planCollection(
	name: string,
	previous: CollectionSnapshot | undefined,
	collection: CollectionSnapshot,
	legacyStorage: boolean,
) {
	const ddl = collectionDiff(name, previous ?? noColumns, collection);
	const semantic = collection.semantic as string;
	const oldMeaning = previous?.semantic;
	const legacy = previous !== undefined && (legacyStorage || oldMeaning === undefined);
	const statements = [...(legacy ? [ensureLegacyStorageSql(name)] : []), ...ddl];
	if (previous !== undefined && ddl.length === 0 && !legacy && oldMeaning === semantic)
		return { statements, versions: [], locked: false };
	let version: string;
	if (oldMeaning === undefined) {
		version = `insert into ${registry} (collection,epoch,semantic) values (${sqlString(name)},${nextRevisionText},${sqlString(semantic)})`;
	} else {
		const invalid = invalidatesEpoch(oldMeaning, semantic) || (ddl.length > 0 && oldMeaning === semantic);
		version = `update ${registry} set semantic=${sqlString(semantic)}${invalid ? `, epoch=${nextRevisionText}` : ""} where collection=${sqlString(name)}`;
	}
	return { statements, versions: [version], locked: previous !== undefined };
}

/** 물리 변경과 현재 적용 의미를 한 계획에서 정한다. 스키마 변경은 사본 자체의 시각·버전을 고치지 않는다. */
export function planTableChanges(
	prev: SchemaSnapshot,
	next: Schema,
	source: SnapshotSource = "현재 DB 스키마",
): TablePlan {
	validateSnapshot(prev, source);
	const before = new Map(Object.entries(prev.collections));
	const after = new Map(Object.entries(snapshotOf(next).collections));
	const dropped = [...before.keys()].filter((name) => !after.has(name));
	const created = [...after.keys()].filter((name) => !before.has(name));
	const affected = new Set(dropped);
	const statements = [...dropped.map(dropStatement), ...created.flatMap(createStatements)];
	const versions = dropped.map((name) => `delete from ${registry} where collection=${sqlString(name)}`);
	for (const [name, collection] of after) {
		const change = planCollection(name, before.get(name), collection, prev.versionStorage !== 1);
		statements.push(...change.statements);
		versions.push(...change.versions);
		if (change.locked) affected.add(name);
	}
	const changed = statements.length > 0 || versions.length > 0;
	return {
		dropped,
		locks: changed
			? [
					scopeGuard(before),
					...[...affected].sort().map((name) => `lock table ${sqlName(`${name}_data`)} in access exclusive mode`),
				]
			: [],
		statements,
		versions,
	};
}

/** CLI 파일은 기존과 동일한 전체 계획을 한 트랜잭션에서 적용한다. */
export function planSchemaDiff(prev: SchemaSnapshot, next: Schema): string[] {
	const { locks, statements, versions } = planTableChanges(prev, next, "이전 _snapshot.json");
	const plan = [...locks, ...statements, ...versions];
	return plan.length === 0 ? [] : [schemaChangeLockSql, ...plan];
}
