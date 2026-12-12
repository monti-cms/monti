import { sql } from "kysely";
import type { ReadContext } from "../../engine/types";
import { collectionNames, collectionOf } from "../_shared/collection";
import { inReadSnapshot, type ListResult, pageOf } from "../_shared/list";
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
import { copyJoin, copyStatus, entriesOf, selectCopies } from "./read";
import { type Row, tablesOf } from "./tables";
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

/** 컬렉션마다 맞는 행의 컬렉션·`id`·정렬 값을 모두 이어 붙인 조회. 맞을 수 있는 컬렉션이 없으면 undefined. */
function unionOf(ctx: ReadContext, plan: Plan) {
	const parts = collectionNames(ctx, plan.input.collection).flatMap((name) => {
		const query = matching(ctx, name, plan);
		if (query === undefined) return [];
		const collection = sql<string>`${name}::text`.as("collection");
		return [query.select([collection, "d.entry_id as id", sql.ref(plan.sort.column).as("sort_value")])];
	});
	return parts.length === 0 ? undefined : parts.reduce((all, part) => all.unionAll(part));
}

/** 페이지의 행들을 그 순서대로 돌려줄 글 모양으로 읽는다. */
async function entriesIn(ctx: ReadContext, plan: Plan, page: Row[]): Promise<Entry[]> {
	const found = new Map<string, Entry>();
	for (const name of new Set(page.map((row) => String(row.collection)))) {
		const ids = page.filter((row) => row.collection === name).map((row) => String(row.id));
		const query = inLocale(name, copyJoin(ctx, name, plan.status), plan.input).where("e.id", "in", ids);
		for (const entry of await entriesOf(ctx, name, await selectCopies(query).execute())) found.set(entry.id, entry);
	}
	return page.flatMap((row) => {
		const entry = found.get(String(row.id));
		return entry === undefined ? [] : [entry];
	});
}

/** 합집합 `union`에서 전체 개수와 이번 페이지의 `(collection, id)`를 한 SQL 문으로 함께 읽는다. */
async function pagedRows(
	ctx: ReadContext,
	union: NonNullable<ReturnType<typeof unionOf>>,
	input: ListInput,
): Promise<{ page: Row[]; total: number }> {
	const { limit, offset } = pageOf(input);
	const rows = await tablesOf(ctx.db)
		.with("matched", () => union)
		.with("counted", (qb) => qb.selectFrom("matched").select((eb) => eb.fn.countAll<string>().as("total")))
		.with("paged", (qb) =>
			qb
				.selectFrom("matched")
				.select(["collection", "id", "sort_value"])
				.orderBy("sort_value", (order) => (input.order === "asc" ? order.asc() : order.desc()).nullsLast())
				.orderBy("id")
				.limit(limit)
				.offset(offset),
		)
		.selectFrom("counted")
		.leftJoin("paged", (join) => join.onTrue())
		.select(["counted.total", "paged.collection", "paged.id"])
		.orderBy("paged.sort_value", (order) => (input.order === "asc" ? order.asc() : order.desc()).nullsLast())
		.orderBy("paged.id")
		.execute();
	return { page: rows.filter((row) => row.id !== null), total: Number(rows[0]?.total ?? 0) };
}

/**
 * 조건에 모두 맞는 활성 글들의 발행본(`draft: true`이면 작업본)을 모든 컬렉션에서 모아 하나의 순서로 정렬하고
 * 페이지로 잘라, 자르기 전 전체 개수와 함께 돌려준다. 정렬은 `sort`(기본 `updated_at`) `order`(기본 내림차순)이고 빈 값은
 * 방향과 관계없이 마지막, 같으면 `id` 오름차순이다. 개수와 페이지를 한 SQL 문으로 읽고, 바깥 읽기 호출은 같은 스냅샷에서
 * 상세 행까지 읽어 중간 동시 변경이 섞이지 않게 한다.
 */
export async function listEntries(input: ListInput, ctx: ReadContext): Promise<ListResult<Entry>> {
	const plan = planOf(ctx, input);
	return inReadSnapshot(ctx, async (snapshot) => {
		const union = unionOf(snapshot, plan);
		if (union === undefined) return { items: [], total: 0 };
		const { page, total } = await pagedRows(snapshot, union, input);
		return { items: await entriesIn(snapshot, plan, page), total };
	});
}
