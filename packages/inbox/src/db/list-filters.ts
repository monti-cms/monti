import { type RawBuilder, sql } from "kysely";
import type { InboxEntryLink, ListQuery } from "../types";

type Condition = RawBuilder<boolean>;

/** `search`를 어디에든 담은 값을 찾는 `ilike` 패턴. `%`·`_`·`\`는 와일드카드가 아닌 글자 그대로 찾는다. */
function containsPattern(search: string): string {
	return `%${search.replace(/[\\%_]/g, "\\$&")}%`;
}

/** 조각 `i`의 본문에 `matches`를 만족하는 블록(`block`)이 있는지: `blocks`에서 `children`만 따라 내려가며 본다. */
function hasBlock(matches: Condition): Condition {
	return sql<boolean>`exists (
		with recursive nodes(block) as (
			select elem from jsonb_array_elements(coalesce(i.body -> 'blocks', '[]'::jsonb)) as elem
			union all
			select child
			from nodes, jsonb_array_elements(coalesce(block -> 'children', '[]'::jsonb)) as child
		)
		select 1 from nodes where ${matches}
	)`;
}

/** 이미지·파일 블록이거나 미디어를 가리키는 블록. */
const IS_MEDIA = sql<boolean>`(
	block ->> 'type' in ('image', 'file') or block -> 'attrs' ? 'mediaId' or block -> 'attrs' ? 'mediaIds'
)`;

/**
 * 블록이 직접 담은 글자 조각을 이어 붙인 텍스트가 `pattern`에 맞는지. 서식으로 나뉜 글자도 찾고, 블록 구조 키나 `attrs` 안의
 * 표 셀은 찾지 않는다. core의 `entries.list` 본문 검색과 같은 규칙이다.
 */
function textMatches(pattern: string): Condition {
	return sql<boolean>`(
		select string_agg(t.node ->> 'text', '' order by t.ord)
		from jsonb_array_elements(coalesce(block -> 'content', '[]'::jsonb)) with ordinality as t(node, ord)
		where t.node ->> 'type' = 'text'
	) ilike ${pattern}`;
}

/** 제목·링크·태그·본문 어딘가에 검색어가 대소문자 구분 없이 들어 있는지. */
function searchOf(search: string): Condition {
	const pattern = containsPattern(search);
	return sql<boolean>`(
		i.title ilike ${pattern}
		or i.link_url ilike ${pattern}
		or i.link_title ilike ${pattern}
		or i.link_description ilike ${pattern}
		or exists (select 1 from unnest(i.tags) as tag where tag ilike ${pattern})
		or ${hasBlock(textMatches(pattern))}
	)`;
}

/** 글 `link`에 연결된 조각인지. */
function linkedTo({ collection, entry_id }: Partial<InboxEntryLink>): Condition {
	return sql<boolean>`exists (
		select 1 from inbox.item_entries as l
		where l.item_id = i.id and l.collection = ${collection} and l.entry_id = ${entry_id}
	)`;
}

/** 목록 조회에 건 조건들. 조각은 `i`이고, 모두 만족해야 한다. */
export function conditionsOf(query: ListQuery): Condition[] {
	const conditions: Condition[] = [];
	if (query.status !== undefined) conditions.push(sql`i.status = ${query.status}`);
	if (query.tag !== undefined) conditions.push(sql`i.tags @> array[${query.tag}]::text[]`);
	if (query.tags !== undefined && query.tags.length > 0) {
		conditions.push(sql`i.tags && array[${sql.join(query.tags)}]::text[]`);
	}
	if (query.has_link !== undefined) conditions.push(sql`(i.link_url is not null) = ${query.has_link}`);
	if (query.has_media !== undefined) conditions.push(sql`${hasBlock(IS_MEDIA)} = ${query.has_media}`);
	if (query.search !== undefined) conditions.push(searchOf(query.search));
	if (query.collection !== undefined) conditions.push(linkedTo(query));
	return conditions;
}
