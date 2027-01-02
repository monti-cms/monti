import { type RawBuilder, sql } from "kysely";
import { publishedFromRevisionColumn, revisionColumn } from "../../db/revision-storage";
import type { CollectionSchema } from "../../engine/types";
import { containsPattern } from "../_shared/list";
import type { CheckedWhere, ListInput, Target } from "./list-input";
import { slotsOf } from "./slots";

type Condition = RawBuilder<boolean>;

/**
 * 조회하는 행(`d`)의 발행 상태가 `states` 가운데 하나인지. 같은 글·언어의 발행본(`p`)이 없으면 `"draft"`, 작업본 revision이 발행본이 동기화한 작업본 revision과 다르면 `"changed"`, 아니면 `"published"`다. 발행본을 읽을 때는 `d`가 곧 `p`라 늘 `"published"`여서, 작업본의 상태가
 * 드러나지 않는다.
 */
function publicationIn(states: string[]): Condition {
	return sql<boolean>`(case
		when p.entry_id is null then 'draft'
		when d.status = 'published' then 'published'
		when ${sql.ref(`d.${revisionColumn}`)} is distinct from ${sql.ref(`p.${publishedFromRevisionColumn}`)} then 'changed'
		else 'published'
	end) in (${sql.join(states)})`;
}

/**
 * 발행 상태 조건. 원문 대체로 언어 `fallback`을 읽을 때는 그 언어가 기준이다: `"untranslated"`는 그 언어 사본이 없어 원문으로
 * 대체된 행이고, 나머지 상태는 그 언어 사본이 있고 상태가 맞는 행이다. 원문 대체가 아니면(`fallback` undefined) 읽은 행의
 * 상태로 고른다.
 */
export function publicationOf(states: string[], fallback: string | undefined): Condition {
	const known = states.filter((state) => state !== "untranslated");
	const parts: Condition[] = [];
	if (known.length > 0) {
		const matched = publicationIn(known);
		parts.push(fallback === undefined ? matched : sql<boolean>`(d.locale = ${fallback} and ${matched})`);
	}
	if (known.length < states.length) parts.push(sql<boolean>`d.locale <> ${fallback}`);
	return sql<boolean>`(${sql.join(parts, sql` or `)})`;
}

/** 조회하는 행과 같은 글·언어·상태의 `<collection>_rels`에서 `path` 경로의 행들. */
function relsRows(name: string, path: string | undefined): RawBuilder<unknown> {
	return sql`select 1 from ${sql.table(`${name}_rels`)} as r
		where r.entry_id = d.entry_id and r.locale = d.locale and r.status = d.status and r.path = ${path}`;
}

/** 값이 비어 있는지: `NULL`, 빈 글자, 빈 목록, 연결 행 없음. */
function emptyOf(name: string, target: Target): Condition {
	const ref = sql.ref(target.column);
	if (target.shape === "rels") return sql<boolean>`not exists (${relsRows(name, target.path)})`;
	if (target.shape === "array") return sql<boolean>`(${ref} is null or cardinality(${ref}) = 0)`;
	if (target.value === "text") return sql<boolean>`(${ref} is null or ${ref} = '')`;
	return sql<boolean>`${ref} is null`;
}

/** 값이 `values` 가운데 하나인지. 여러 값 필드는 하나라도 겹치면 맞다. */
function inOf(name: string, target: Target, values: unknown[]): Condition {
	const list = sql.join(values);
	if (target.shape === "rels") {
		return sql<boolean>`exists (${relsRows(name, target.path)} and ${sql.ref(`r.${target.column}`)} in (${list}))`;
	}
	if (target.shape === "array") return sql<boolean>`${sql.ref(target.column)} && array[${list}]::text[]`;
	return sql<boolean>`${sql.ref(target.column)} in (${list})`;
}

/** 컬렉션 `name`의 필드 하나에 건 조건들을 모두 만족하는지. `from`과 `to`는 양 끝을 포함한다. */
export function whereOf(name: string, where: CheckedWhere): Condition {
	const ref = sql.ref(where.target.column);
	const parts: Condition[] = [];
	if (where.eq !== undefined) parts.push(sql<boolean>`${ref} = ${where.eq}`);
	if (where.in !== undefined) parts.push(inOf(name, where.target, where.in));
	if (where.from !== undefined) parts.push(sql<boolean>`${ref} >= ${where.from}`);
	if (where.to !== undefined) parts.push(sql<boolean>`${ref} <= ${where.to}`);
	if (where.empty === true) parts.push(emptyOf(name, where.target));
	if (where.empty === false) parts.push(sql<boolean>`not (${emptyOf(name, where.target)})`);
	return sql<boolean>`(${sql.join(parts, sql` and `)})`;
}

/**
 * 본문에 `pattern`에 맞는 블록이 있는지: 문서의 `blocks`에서 `children`만 따라 내려가며 각 블록의 직접 `content` 안
 * 글자 조각(`type: "text"`)을 순서대로 이어 붙여 비교하므로 서식으로 나뉜 글자도 찾고, 블록 구조 키나 `attrs` 안의
 * 메타데이터는 찾지 않는다. 재귀항은 한 깊이의 블록 배열을 다음 깊이 배열로 바꾼다. 자식 배열의 행 수를 재귀항마다
 * 추정해 곱하는 대신 실제 블록만 펼쳐 비교한다.
 */
function bodyMatches(pattern: string): Condition {
	return sql<boolean>`exists (
		with recursive levels(blocks) as (
			select coalesce(d.body -> 'blocks', '[]'::jsonb)
			union all
			select jsonb_path_query_array(blocks, 'strict $[*] ? (@.children.type() == "array").children[*]')
			from levels
			where blocks <> '[]'::jsonb
		)
		select 1
		from levels cross join lateral jsonb_array_elements(levels.blocks) as node(block)
		where jsonb_typeof(block -> 'content') = 'array'
			and (
				select string_agg(t.node ->> 'text', '' order by t.ord)
				from jsonb_array_elements(block -> 'content') with ordinality as t(node, ord)
				where t.node ->> 'type' = 'text'
			) ilike ${pattern}
	)`;
}

/**
 * 검색할 열과 본문 여부. `search_in`을 생략하면 슬러그, 모든 최상위·조건부 하위 `text` 필드, 본문(있으면) 전부다. 고른
 * 필드 키는 이미 검사를 마친 그 컬렉션의 최상위 `text` 필드다.
 */
function searchPlaces(collection: CollectionSchema, searchIn: string[] | undefined) {
	if (searchIn === undefined) {
		const texts = slotsOf(collection).filter((slot) => slot.field.type === "text");
		return { columns: ["d.slug", ...texts.map((slot) => `d.${slot.column}`)], body: collection.body === true };
	}
	const columns = searchIn.filter((key) => key !== "body").map((key) => `d.${key}`);
	return { columns, body: searchIn.includes("body") && collection.body === true };
}

/**
 * 검색어가 검색할 곳 어딘가에 대소문자 구분 없이 들어 있는지. `%`·`_`·`\`는 글자 그대로 찾는다. 이 컬렉션에 검색할 곳이
 * 없으면 undefined: 맞는 글이 없다.
 */
export function searchOf(collection: CollectionSchema, input: ListInput & { search: string }): Condition | undefined {
	const pattern = containsPattern(input.search);
	const places = searchPlaces(collection, input.search_in);
	const parts = places.columns.map((column) => sql<boolean>`${sql.ref(column)} ilike ${pattern}`);
	if (places.body) parts.push(bodyMatches(pattern));
	return parts.length === 0 ? undefined : sql<boolean>`(${sql.join(parts, sql` or `)})`;
}
