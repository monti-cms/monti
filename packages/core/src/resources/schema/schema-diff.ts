import { MontiError } from "../../engine/errors";
import { isCollectionKey, MAX_IDENTIFIER_BYTES } from "../../engine/schema-file";
import type { Schema } from "../../engine/types";
import { createStatements, dropStatement } from "./collection-tables";
import { columnDiff } from "./column-diff";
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

/**
 * 삭제할 컬렉션과 테이블 변경 문장을 같은 스냅샷에서 구한다. 사라진 컬렉션을 지우고 새 컬렉션의 테이블을 모두 만든 뒤
 * 열을 맞춰야 관계 필드의 외래 키가 다른 컬렉션 테이블을 가리킬 수 있다.
 */
export function planTableChanges(prev: SchemaSnapshot, next: Schema): { dropped: string[]; statements: string[] } {
	if (!isAllowedSnapshot(prev)) {
		throw new MontiError("BAD_REQUEST", "이전 스냅샷에 SQL 식별자나 컬렉션 키로 쓸 수 없는 이름이 있다");
	}
	const before = new Map(Object.entries(prev.collections));
	const after = new Map(Object.entries(snapshotOf(next).collections));
	const dropped = [...before.keys()].filter((key) => !after.has(key));
	const created = [...after.keys()].filter((key) => !before.has(key));
	const statements = [
		...dropped.map(dropStatement),
		...created.flatMap(createStatements),
		...[...after].flatMap(([key, tables]) => collectionDiff(key, before.get(key) ?? noColumns, tables)),
	];
	return { dropped, statements };
}

/** 마이그레이션 CLI가 쓰는 PostgreSQL DDL 문장들. 이전 스냅샷의 식별자가 잘못되면 `BAD_REQUEST`로 거절한다. */
export function planSchemaDiff(prev: SchemaSnapshot, next: Schema): string[] {
	return planTableChanges(prev, next).statements;
}
