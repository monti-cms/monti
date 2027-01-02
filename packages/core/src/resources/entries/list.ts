import { sql } from "kysely";
import type { ReadContext } from "../../engine/types";
import { collectionNames, collectionOf } from "../_shared/collection";
import { type ListResult, pageOf } from "../_shared/list";
import { type CollectionVersionRow, withCollectionRead } from "../schema/guard";
import { publicationOf, searchOf, whereOf } from "./list-filters";
import {
	type CheckedWhere,
	checkedWhere,
	checkFallback,
	checkSearchIn,
	type ListInput,
	sortTargetOf,
	type Target,
} from "./list-input";
import { copyJoin, copyStatus, entryFromSnapshot } from "./read";
import { checkSnapshotVersions, type ReadSnapshot, snapshotColumn, versionMetadata } from "./read-snapshot";
import { tablesOf } from "./tables";
import type { Entry, Status } from "./types";

type CopyJoin = ReturnType<typeof copyJoin>;

/**
 * 컬렉션 `name`에서 글마다 읽을 한 언어의 행. 언어를 생략하면 원문 언어, 주면 그 언어다. 원문 대체(`fallback: true`)면 그
 * 언어에 같은 상태의 사본이 없는 글은 원문 언어 행을 고른다: 발행본을 읽을 때 번역 작업본만 있는 글은 원문 발행본으로 대체된다.
 */
function inLocale(name: string, query: CopyJoin, input: ListInput): CopyJoin {
	const { locale } = input;
	if (locale === undefined) return query.whereRef("d.locale", "=", "e.source_locale");
	if (input.fallback !== true) return query.where("d.locale", "=", locale);
	return query.where(sql<boolean>`(d.locale = ${locale} or (d.locale = e.source_locale and not exists (
		select 1 from ${sql.table(`${name}_data`)} as t
		where t.entry_id = d.entry_id and t.locale = ${locale} and t.status = d.status
	)))`);
}

/**
 * 최상위 관계 필드 `field`가 `id`를 가리키는 행만 남긴다: 단건은 열 값으로, 다건은 `_rels` 행으로. 그 관계 필드가
 * 없는 컬렉션은 undefined: 맞는 글이 없다.
 */
function whereRelation(ctx: ReadContext, name: string, query: CopyJoin, relation: { field: string; id: string }) {
	const fields = collectionOf(ctx, name).fields;
	const field = Object.hasOwn(fields, relation.field) ? fields[relation.field] : undefined;
	if (field?.type !== "relation") return undefined;
	if (field.many !== true) return query.where(`d.${relation.field}`, "=", relation.id);
	return query.where(({ exists, selectFrom }) =>
		exists(
			selectFrom(`${name}_rels as r`)
				.select("r.position")
				.whereRef("r.entry_id", "=", "d.entry_id")
				.whereRef("r.locale", "=", "d.locale")
				.whereRef("r.status", "=", "d.status")
				.where("r.path", "=", relation.field)
				.where(`r.${field.to}_id`, "=", relation.id),
		),
	);
}

/** 검사를 마친 목록 조건: 모든 컬렉션에 같게 쓴다. */
interface Plan {
	input: ListInput;
	status: Status;
	wheres: CheckedWhere[];
	sort: Target;
}

/**
 * 조회 전에 원문 대체·검색할 곳·필드 조건·정렬을 검사한다. 필드는 입력의 `collection` 컬렉션 것만 고를 수 있고, 컬렉션 없이 필드를
 * 고르면 거절한다.
 */
function planOf(ctx: ReadContext, input: ListInput): Plan {
	const scope = input.collection === undefined ? undefined : collectionOf(ctx, input.collection);
	checkFallback(ctx, input);
	checkSearchIn(scope, input);
	const wheres = Object.entries(input.where ?? {}).map(([key, where]) => checkedWhere(scope, key, where));
	return { input, status: copyStatus(input.draft), wheres, sort: sortTargetOf(scope, input.sort ?? "updated_at") };
}

/** 컬렉션 `name`에서 조건에 모두 맞는 행들의 조회. 이 컬렉션에서는 맞을 수 없으면 undefined. */
function matching(ctx: ReadContext, name: string, plan: Plan): CopyJoin | undefined {
	const { input } = plan;
	let query = inLocale(name, copyJoin(ctx, name, plan.status), input);
	if (input.folder_id === null) query = query.where("e.folder_id", "is", null);
	if (typeof input.folder_id === "string") query = query.where("e.folder_id", "=", input.folder_id);
	if (input.publication !== undefined) {
		query = query.where(publicationOf(input.publication, input.fallback === true ? input.locale : undefined));
	}
	for (const where of plan.wheres) query = query.where(whereOf(name, where));
	if (input.search !== undefined) {
		const search = searchOf(collectionOf(ctx, name), { ...input, search: input.search });
		if (search === undefined) return undefined;
		query = query.where(search);
	}
	return input.relation === undefined ? query : whereRelation(ctx, name, query, input.relation);
}

/** 컬렉션마다 맞는 행의 실제 언어·상태와 컬렉션·ID·정렬 값을 이어 붙인다. */
function unionOf(ctx: ReadContext, plan: Plan) {
	const parts = collectionNames(ctx, plan.input.collection).flatMap((name) => {
		const query = matching(ctx, name, plan);
		if (query === undefined) return [];
		const collection = sql<string>`${name}::text`.as("collection");
		return [
			{
				name,
				query: query.select([
					collection,
					"d.entry_id as id",
					"d.locale",
					"d.status",
					sql.ref(plan.sort.column).as("sort_value"),
				]),
			},
		];
	});
	if (parts.length === 0) return undefined;
	return {
		names: parts.map((one) => one.name),
		union: parts.map((one) => one.query).reduce((all, part) => all.unionAll(part)),
	};
}

/** 페이지로 고른 정확한 사본 키로만 글의 모든 반환값을 읽는다. */
function detailsOf(ctx: ReadContext, names: string[], status: Status) {
	return names
		.map((name) =>
			copyJoin(ctx, name, status)
				.innerJoin("paged as page", (join) =>
					join
						.on("page.collection", "=", name)
						.onRef("page.id", "=", "d.entry_id")
						.onRef("page.locale", "=", "d.locale")
						.onRef("page.status", "=", "d.status"),
				)
				.select([snapshotColumn(name, collectionOf(ctx, name), status), "page.id", "page.sort_value"]),
		)
		.reduce((all, part) => all.unionAll(part));
}

/** 개수·페이지·상세 및 메타데이터를 같은 SQL 문의 스냅샷으로 읽는다. */
async function listSnapshot(
	ctx: ReadContext,
	plan: Plan,
	matched: NonNullable<ReturnType<typeof unionOf>>,
	names: string[],
	whole: boolean,
) {
	const { input } = plan;
	const { limit, offset } = pageOf(input);
	return tablesOf(ctx.db)
		.with("matched", () => matched.union)
		.with("counted", (qb) => qb.selectFrom("matched").select((eb) => eb.fn.countAll<string>().as("total")))
		.with("paged", (qb) =>
			qb
				.selectFrom("matched")
				.selectAll()
				.orderBy("sort_value", (order) => (input.order === "asc" ? order.asc() : order.desc()).nullsLast())
				.orderBy("id")
				.limit(limit)
				.offset(offset),
		)
		.with("hydrated", () => detailsOf(ctx, matched.names, plan.status))
		.selectFrom("counted")
		.leftJoin("hydrated", (join) => join.onTrue())
		.select(["counted.total", "hydrated.snapshot", versionMetadata(names, whole)])
		.orderBy("hydrated.sort_value", (order) => (input.order === "asc" ? order.asc() : order.desc()).nullsLast())
		.orderBy("hydrated.id")
		.$castTo<{ total: string; snapshot: ReadSnapshot | null; version_metadata: CollectionVersionRow[] }>()
		.execute();
}

/**
 * 조건에 맞는 모든 컬렉션의 사본들을 하나의 순서와 페이지로 읽는다. 동적 필드가 없는 컬렉션도 메타데이터는 확인한다.
 */
export async function listEntries(input: ListInput, ctx: ReadContext): Promise<ListResult<Entry>> {
	const plan = planOf(ctx, input);
	const names = collectionNames(ctx, input.collection);
	const whole = input.collection === undefined;
	const strict = plan.status === "draft";
	return withCollectionRead(ctx, names, whole, strict, async (preflight) => {
		const matched = unionOf(ctx, plan);
		if (matched === undefined) {
			const result = await tablesOf(ctx.db).selectNoFrom(versionMetadata(names, whole)).executeTakeFirstOrThrow();
			checkSnapshotVersions(ctx, names, whole, strict, result.version_metadata, preflight);
			return { items: [], total: 0 };
		}
		const rows = await listSnapshot(ctx, plan, matched, names, whole);
		const first = rows[0];
		if (first === undefined) throw new Error("글 목록의 개수 행이 없다");
		checkSnapshotVersions(ctx, names, whole, strict, first.version_metadata, preflight);
		return {
			items: rows.flatMap((row) => (row.snapshot === null ? [] : [entryFromSnapshot(ctx, row.snapshot)])),
			total: Number(first.total),
		};
	});
}
