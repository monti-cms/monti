import { type RawBuilder, sql } from "kysely";
import type { CollectionSchema } from "../../engine/types";
import { dataColumns } from "../schema/columns";
import { isMany, type Slot, slotsOf, targetOf } from "./slots";
import type { Row } from "./tables";
import type { Status } from "./types";

/** 한 SQL 문의 같은 읽기 시점에 속하는 글과 연결·언어·참조 상태. */
export interface ReadSnapshot {
	collection: string;
	row: Row;
	source_locale: string;
	folder_id: string | null;
	published_at: number | null;
	published_updated_at: number | null;
	rels: Row[];
	copies: Row[];
	active_targets: Record<string, string[]>;
}

/** `copyJoin`이 고른 행의 다건 참조. 같은 언어·상태의 행만 읽는다. */
function matchingRels(name: string) {
	return sql`from ${sql.table(`${name}_rels`)} as r
		where r.entry_id = d.entry_id and r.locale = d.locale and r.status = d.status`;
}

/** 이 참조 대상 테이블을 가리키는 값의 자리들. */
function targetsOf(collection: CollectionSchema): Map<string, Slot[]> {
	const targets = new Map<string, Slot[]>();
	for (const slot of slotsOf(collection)) {
		const target = targetOf(slot.field);
		if (target !== undefined) targets.set(target, [...(targets.get(target) ?? []), slot]);
	}
	return targets;
}

/** 고른 행이 실제로 참조한 대상의 ID. 대상 테이블 전체를 훑어 모으지 않는다. */
function referencedIds(name: string, target: string, slots: Slot[]): RawBuilder<unknown> {
	const singles = slots.filter((slot) => !isMany(slot.field));
	const paths = slots.filter((slot) => isMany(slot.field)).map((slot) => slot.path);
	const parts = singles.map((slot) => sql`select ${sql.ref(`d.${slot.column}`)} as id`);
	if (paths.length > 0) {
		parts.push(sql`select ${sql.ref(`r.${target}_id`)} as id ${matchingRels(name)} and r.path in (${sql.join(paths)})`);
	}
	return sql.join(parts, sql` union all `);
}

/** 참조한 대상 가운데 활성인 ID를 대상 테이블별로 모은다. 발행본 필드의 기존 가리기 규칙을 적용하는 데만 쓴다. */
function activeTargets(name: string, collection: CollectionSchema): RawBuilder<unknown> {
	const parts = [...targetsOf(collection)].map(
		([target, slots]) => sql`
		select ${target}::text as target, coalesce(json_agg(distinct t.id), '[]'::json) as ids
		from (${referencedIds(name, target, slots)}) as wanted
		inner join ${sql.table(target)} as t on t.id = wanted.id
		where t.trashed_at is null`,
	);
	if (parts.length === 0) return sql`'{}'::json`;
	return sql`(select json_object_agg(target, ids) from (${sql.join(parts, sql` union all `)}) as active)`;
}

/** timestamptz를 DB 세션의 타임존과 무관한 밀리초로 투영한다. 소수 밀리초는 pg의 Date 읽기처럼 버린다. */
function dateMillis(column: string) {
	return sql<number>`floor(extract(epoch from ${sql.ref(column)}) * 1000)`;
}

/** 필요한 고정 열과 스키마가 정의한 열을 한 행으로 모은다. 날짜 열은 모두 같은 밀리초 표현으로 읽는다. */
function rowProjection(collection: CollectionSchema) {
	const columns = [
		...["entry_id", "locale", "status", "slug"].map((name) => sql.ref(`d.${name}`)),
		...["created_at", "updated_at"].map((name) => sql`${dateMillis(`d.${name}`)} as ${sql.id(name)}`),
		...dataColumns(collection).map(({ name, type }) =>
			type === "timestamp with time zone" ? sql`${dateMillis(`d.${name}`)} as ${sql.id(name)}` : sql.ref(`d.${name}`),
		),
	];
	return sql`(select row_to_json(projected) from (select ${sql.join(columns)}) as projected)`;
}

/**
 * `copyJoin`이 고른 한 사본을 읽는 공통 투영. 작업본은 모든 언어의 상태를 읽고 발행본은 발행 상태만 읽는다.
 * 세부 값과 관계·발행 상태·참조 대상은 모두 같은 SQL 문에서 읽으며, 다른 컬렉션의 동적 열도 같은 모양으로 합칠 수 있다.
 */
export function snapshotColumn(name: string, collection: CollectionSchema, status: Status) {
	const rels = sql`(select coalesce(json_agg(row_to_json(r) order by r.path, r.position), '[]'::json)
		${matchingRels(name)})`;
	const publishedOnly = status === "published" ? sql`and c.status = 'published'` : sql``;
	const copies = sql`(select coalesce(json_agg(json_build_object(
		'entry_id', c.entry_id, 'locale', c.locale, 'status', c.status, 'updated_at', ${dateMillis("c.updated_at")}
	)), '[]'::json) from ${sql.table(`${name}_data`)} as c where c.entry_id = e.id ${publishedOnly})`;
	const active = status === "published" ? activeTargets(name, collection) : sql`'{}'::json`;
	return sql<ReadSnapshot>`json_build_object(
		'collection', ${name}::text,
		'row', ${rowProjection(collection)},
		'source_locale', e.source_locale,
		'folder_id', e.folder_id,
		'published_at', ${dateMillis("p.published_at")},
		'published_updated_at', ${dateMillis("p.updated_at")},
		'rels', ${rels},
		'copies', ${copies},
		'active_targets', ${active}
	)`.as("snapshot");
}
