import { copyVersionStatement } from "../../db/copy-versions";
import { schemaChangeLockSql } from "../../db/locks";
import { sqlName, sqlString } from "../../db/sql-text";
import { MontiError } from "../../engine/errors";
import { isCollectionKey, MAX_IDENTIFIER_BYTES } from "../../engine/schema-file";
import type { Schema } from "../../engine/types";
import { createStatements, dropStatement } from "./collection-tables";
import { columnDiff } from "./column-diff";
import { recordSemantic, semanticOf } from "./semantic";
import { type CollectionSnapshot, type SchemaSnapshot, snapshotOf } from "./snapshot";

/** 스냅샷에 없던 컬렉션: 테이블을 막 만들어 스키마가 정하는 열이 아직 없다. */
const noColumns: CollectionSnapshot = { data: [], rels: [] };

/** 이전 스냅샷에서 SQL 문장에 들어가는 이름들: 컬렉션 키, 그 키로 만든 테이블 이름, 열 이름. */
function namesOf(prev: SchemaSnapshot): string[] {
	return Object.entries(prev.collections).flatMap(([key, { data, rels }]) => [
		key,
		`${key}_data`,
		`${key}_rels`,
		...[...data, ...rels].map((column) => column.name),
	]);
}

/** 큰따옴표로 감싸 SQL에 넣어도 되는 이름인지: 비어 있지 않고, 큰따옴표·점이 없고, 식별자 한도 안이다. */
function isAllowedName(name: string): boolean {
	return name !== "" && !name.includes('"') && !name.includes(".") && Buffer.byteLength(name) <= MAX_IDENTIFIER_BYTES;
}

/**
 * 이전 스냅샷의 식별자를 검사하고 컬렉션 키에서 `entry`, 코어 고정 테이블 이름, `_data`·`_rels`로 끝나는 이름을 제외한다.
 * 고친 스냅샷으로 `drop table "admin"` 같은 문장을 만들지 않기 위해서다.
 */
function isAllowedSnapshot(prev: SchemaSnapshot): boolean {
	return namesOf(prev).every(isAllowedName) && Object.keys(prev.collections).every(isCollectionKey);
}

function collectionDiff(key: string, prev: CollectionSnapshot, next: CollectionSnapshot): string[] {
	return [...columnDiff(`${key}_data`, prev.data, next.data), ...columnDiff(`${key}_rels`, prev.rels, next.rels)];
}

/** 현재 스키마에 없어진 테이블을 search_path의 다른 스키마에서 대신 찾아 고치지 못하게 한다. */
function scopeGuard(collections: readonly string[]): string[] {
	if (collections.length === 0) return [];
	const names = collections
		.flatMap((key) => [key, `${key}_data`, `${key}_rels`])
		.map(sqlString)
		.join(", ");
	const body = `begin
		if exists (
			select 1 from unnest(array[${names}]::text[]) as expected(name)
			where to_regclass(format('%I.%I', current_schema(), expected.name)) is null
		) then raise exception '현재 스키마에 기존 컬렉션 테이블이 없다';
		end if;
	end;`;
	return [`do ${sqlString(body)}`];
}

/** 변경 계획: 기존 글의 버전 확인 읽기와 정리가 어긋나지 않도록 영향을 받는 기존 데이터 테이블을 먼저 잠근다. */
interface TablePlan {
	dropped: string[];
	locks: string[];
	statements: string[];
	versions: string[];
}

/** 삭제할 컬렉션·물리 DDL·논리/물리 변경으로 영향을 받는 사본 버전·새 의미를 같은 스냅샷에서 구한다. */
export function planTableChanges(prev: SchemaSnapshot, next: Schema): TablePlan {
	if (!isAllowedSnapshot(prev)) {
		throw new MontiError("BAD_REQUEST", "이전 스냅샷에 SQL 식별자나 컬렉션 키로 쓸 수 없는 이름이 있다");
	}
	const before = new Map(Object.entries(prev.collections));
	const after = new Map(Object.entries(snapshotOf(next).collections));
	const dropped = [...before.keys()].filter((key) => !after.has(key));
	const created = [...after.keys()].filter((key) => !before.has(key));
	const locks = [...dropped];
	const statements = [...dropped.map(dropStatement), ...created.flatMap(createStatements)];
	const versions: string[] = [];
	for (const [key, tables] of after) {
		const previous = before.get(key);
		const ddl = collectionDiff(key, previous ?? noColumns, tables);
		statements.push(...ddl);
		const semantic = tables.semantic ?? semanticOf(next.collections[key]);
		if (previous !== undefined && ddl.length === 0 && previous.semantic === semantic) continue;
		if (previous !== undefined) {
			locks.push(key);
			versions.push(copyVersionStatement(key));
		}
		versions.push(recordSemantic(key, semantic));
	}
	return {
		dropped,
		locks:
			versions.length === 0 && statements.length === 0
				? []
				: [
						...scopeGuard([...before.keys()]),
						...locks.sort().map((key) => `lock table ${sqlName(`${key}_data`)} in access exclusive mode`),
					],
		statements,
		versions,
	};
}

/** 마이그레이션 CLI의 한 적용 단계: 스키마 잠금부터 버전 및 저장 의미 기록까지 같은 SQL 파일을 실행한다. */
export function planSchemaDiff(prev: SchemaSnapshot, next: Schema): string[] {
	const { locks, statements, versions } = planTableChanges(prev, next);
	const plan = [...locks, ...statements, ...versions];
	return plan.length === 0 ? [] : [schemaChangeLockSql, ...plan];
}
