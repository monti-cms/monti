import { type QueryExecutorProvider, sql } from "kysely";
import { collectionVersionsTable } from "../../db/revision-storage";
import { MontiError } from "../../engine/errors";
import { fixedDataColumns } from "../../engine/schema-file";
import type { ReadContext, WriteContext } from "../../engine/types";
import { fixedRelsColumns } from "./collection-tables";
import { dataColumns, relsColumns } from "./columns";
import { invalidatesEpoch, semanticOf } from "./semantic";

export interface CollectionVersion {
	epoch: string;
	semantic: string;
}

export interface CollectionVersionRow extends CollectionVersion {
	collection: string;
}

function stale(): MontiError {
	return new MontiError("CONFLICT", "현재 DB의 스키마가 바뀌었다. 최신 스키마로 다시 읽어야 한다");
}

function missingRegistration(names: readonly string[]): MontiError {
	const label = names.length === 0 ? "컬렉션" : `컬렉션 ${names.join(", ")}`;
	return new MontiError(
		"CONFLICT",
		`${label}의 적용된 스키마·버전 기록이 없다. 운영 SQL 마이그레이션과 현재 스키마를 확인해야 한다`,
	);
}

function schemaError(error: unknown): error is { code: "42P01" | "42703" } {
	return (
		typeof error === "object" &&
		error !== null &&
		"severity" in error &&
		"code" in error &&
		(error.code === "42P01" || error.code === "42703")
	);
}

interface Registry {
	scope: string;
	rows: CollectionVersionRow[];
}

/** 현재 스키마의 고정 metadata만 조회한다. 동적 테이블 이름이나 열은 읽지 않는다. */
async function readRegistry(db: QueryExecutorProvider, names?: readonly string[]): Promise<Registry> {
	const selected =
		names === undefined ? sql`true` : names.length === 0 ? sql`false` : sql`v.collection in (${sql.join(names)})`;
	const { rows } = await sql<{
		scope: string;
		collection: string | null;
		epoch: string | null;
		semantic: string | null;
	}>`
			select current_schema() as scope, v.collection,v.epoch::text as epoch,v.semantic
			from (select 1) as one left join ${sql.table(collectionVersionsTable)} as v
			on v.tableoid=to_regclass(format('%I.%I',current_schema(),${collectionVersionsTable}::text)) and ${selected}
		`.execute(db);
	return {
		scope: rows[0].scope,
		rows: rows.flatMap((row) =>
			row.collection === null || row.epoch === null || row.semantic === null
				? []
				: [{ collection: row.collection, epoch: row.epoch, semantic: row.semantic }],
		),
	};
}

async function registry(ctx: ReadContext, names?: readonly string[]): Promise<Registry> {
	try {
		return await readRegistry(ctx.db, names);
	} catch (error) {
		if (schemaError(error)) {
			if (error.code === "42P01") throw missingRegistration(names ?? Object.keys(ctx.schema.collections));
			throw stale();
		}
		throw error;
	}
}

/** 운영 마이그레이션이 끝난 뒤 현재 DB에 버전 기록이 없는 선언 컬렉션만 확인한다. */
export async function missingCollectionRegistrations(
	db: QueryExecutorProvider,
	names: readonly string[],
): Promise<string[]> {
	if (names.length === 0) return [];
	try {
		const present = new Set((await readRegistry(db, names)).rows.map((row) => row.collection));
		return names.filter((name) => !present.has(name));
	} catch (error) {
		if (schemaError(error) && error.code === "42P01") return [...names];
		throw error;
	}
}

/** 실제 적용된 컬렉션 이름을 고정 metadata에서 읽는다. 글 id 탐색에 동적 스키마 필드는 필요하지 않다. */
export async function registeredCollections(
	ctx: ReadContext,
	names?: readonly string[],
): Promise<Map<string, CollectionVersion>> {
	return new Map(
		(await registry(ctx, names)).rows.map(({ collection, epoch, semantic }) => [collection, { epoch, semantic }]),
	);
}

/** 실제 내용 읽기와 같은 SQL에서 받은 현재 metadata를 확인한다. 공개 조회만 저장 의미의 호환 부분을 읽을 수 있다. */
export function checkCollectionVersions(
	ctx: ReadContext,
	names: readonly string[],
	whole: boolean,
	rows: ReadonlyArray<CollectionVersionRow>,
	strict: boolean,
): Map<string, CollectionVersion> {
	const versions = new Map(rows.map(({ collection, epoch, semantic }) => [collection, { epoch, semantic }]));
	for (const name of names) {
		const schema = Object.hasOwn(ctx.schema.collections, name) ? ctx.schema.collections[name] : undefined;
		const current = versions.get(name);
		if (schema === undefined) throw stale();
		if (current === undefined) throw missingRegistration([name]);
		const expected = semanticOf(schema);
		if (strict ? current.semantic !== expected : invalidatesEpoch(expected, current.semantic)) throw stale();
	}
	if (whole && strict && versions.size !== names.length) throw stale();
	return versions;
}

/** 읽기가 실제 사용하는 다른 컬렉션의 참조 테이블도 스키마 변경으로부터 보호한다. */
function dependentCollections(ctx: ReadContext, names: readonly string[]): string[] {
	const targets = new Set(names);
	for (const name of names) {
		const collection = ctx.schema.collections[name];
		if (collection === undefined) throw stale();
		for (const column of [...dataColumns(collection), ...relsColumns(collection)]) {
			if (column.references !== undefined && column.references.table !== "media") targets.add(column.references.table);
		}
	}
	return [...targets].sort();
}

/** 알려진 현재 스키마의 데이터 테이블만 정렬해 잠근다. 일반 쓰기끼리는 호환되는 잠금이다. */
async function lockData(ctx: ReadContext, scope: string, names: readonly string[]): Promise<void> {
	for (const name of [...new Set(names)].sort()) {
		try {
			await sql`lock table ${sql.id(scope, `${name}_data`)} in row exclusive mode`.execute(ctx.db);
		} catch (error) {
			if (schemaError(error) && error.code === "42P01") throw stale();
			throw error;
		}
	}
}

async function checkedLocks(
	ctx: ReadContext,
	names: readonly string[],
	whole: boolean,
	strict: boolean,
): Promise<Map<string, CollectionVersion>> {
	const before = await registry(ctx, whole ? undefined : names);
	checkCollectionVersions(ctx, names, whole, before.rows, strict);
	await lockData(ctx, before.scope, dependentCollections(ctx, names));
	const after = await registry(ctx, whole ? undefined : names);
	return checkCollectionVersions(ctx, names, whole, after.rows, strict);
}

/** 전체 컬렉션의 쓰기에는 새 컬렉션까지 포함한 정확한 적용 정의가 필요하다. 변경 잠금과 같은 키를 공유한다. */
export async function guardWholeSchemaWrite(ctx: WriteContext): Promise<void> {
	await ctx.holdSchemaDefinition();
	const current = await registry(ctx);
	checkCollectionVersions(ctx, Object.keys(ctx.schema.collections), true, current.rows, true);
}

/** 컬렉션 자체에 속하는 고정 테이블의 새 자료는 적용된 범위가 커밋까지 존재해야 한다. */
export async function guardRegisteredCollection(ctx: WriteContext, name: string): Promise<void> {
	await ctx.holdSchemaDefinition();
	if (!(await registeredCollections(ctx, [name])).has(name)) throw missingRegistration([name]);
}

export async function guardCollectionsWrite(
	ctx: WriteContext,
	names: readonly string[],
): Promise<Map<string, CollectionVersion>> {
	return checkedLocks(ctx, names, false, true);
}

export async function guardCollectionWrite(ctx: WriteContext, name: string): Promise<CollectionVersion> {
	const checked = await guardCollectionsWrite(ctx, [name]);
	const version = checked.get(name);
	if (version === undefined) throw stale();
	return version;
}

/** SQL 구문 오류 뒤 현재 DB에 예상한 물리 열이 실제로 다시 존재하는지를 드물게 검사한다. */
async function verifyPhysical(ctx: ReadContext, names: readonly string[]): Promise<void> {
	const expected = new Map<string, string[]>();
	for (const name of dependentCollections(ctx, names)) expected.set(name, ["id", "trashed_at"]);
	for (const name of names) {
		const collection = ctx.schema.collections[name];
		expected.set(name, ["id", "source_locale", "folder_id", "trashed_at"]);
		expected.set(`${name}_data`, [...fixedDataColumns, ...dataColumns(collection).map((column) => column.name)]);
		expected.set(`${name}_rels`, [...fixedRelsColumns, ...relsColumns(collection).map((column) => column.name)]);
	}
	if (expected.size === 0) return;
	const { rows } = await sql<{ table_name: string; column_name: string }>`
		select c.relname as table_name,a.attname as column_name from pg_class c
		join pg_namespace n on n.oid=c.relnamespace
		join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
		where n.nspname=current_schema() and c.relkind='r' and c.relname in (${sql.join([...expected.keys()])})
	`.execute(ctx.db);
	const actual = new Map<string, Set<string>>();
	for (const row of rows) {
		const columns = actual.get(row.table_name) ?? new Set<string>();
		columns.add(row.column_name);
		actual.set(row.table_name, columns);
	}
	for (const [name, columns] of expected)
		if (columns.some((column) => actual.get(name)?.has(column) !== true)) throw stale();
}

async function diagnose(ctx: ReadContext, names: readonly string[], whole: boolean, strict: boolean): Promise<void> {
	const found = await registry(ctx, whole ? undefined : names);
	checkCollectionVersions(ctx, names, whole, found.rows, strict);
	await verifyPhysical(ctx, names);
}

/** 직접 호출은 정상일 때 한 SQL 문만 실행한다. 트랜잭션 안에서는 이전 스키마로 SQL을 만들기 전에 실제 테이블을 보호한다. */
export async function withCollectionRead<T>(
	ctx: ReadContext,
	names: readonly string[],
	whole: boolean,
	strict: boolean,
	run: (preflight: ReadonlyMap<string, CollectionVersion>) => Promise<T>,
): Promise<T> {
	if (ctx.db.isTransaction) return run(await checkedLocks(ctx, names, whole, strict));
	const empty = new Map<string, CollectionVersion>();
	try {
		return await run(empty);
	} catch (error) {
		if (!schemaError(error)) throw error;
		await diagnose(ctx, names, whole, strict);
		// 같은 정의가 다시 적용된 경쟁만 새 읽기 시점에서 한 번 확인한다. 쓰기는 다시 실행하지 않는다.
		try {
			return await run(empty);
		} catch (repeated) {
			if (!schemaError(repeated)) throw repeated;
			await diagnose(ctx, names, whole, strict);
			throw error;
		}
	}
}
