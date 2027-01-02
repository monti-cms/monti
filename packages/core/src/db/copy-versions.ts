import { sqlName, sqlString } from "./sql-text";

/** 한 글·언어의 실제 바뀐 사본. 생략하면 컬렉션의 모든 사본을 갱신한다. */
export interface CopyChange {
	entry_id: string;
	locale: string;
	draft: boolean;
	published: boolean;
}

/**
 * 사본 버전 갱신 SQL. 밀리초 단위에서 이전보다 늦고, 두 사본이 함께 바뀌면 같았던 시각과 달랐던 순서를 유지한다.
 * 발행본만 바뀐 바뀜 글은 작업본과 발행본 사이의 여유를 쓰고, 그 여유가 없으면 작업본도 앞으로 옮긴다.
 * 대상 전체에 쓰거나 같은 글·언어의 상태만 갱신하는 참조 교체에 쓴다. 호출자는 쓰기 잠금과 같은 트랜잭션을 보장한다.
 */
export function copyVersionStatement(collection: string, change?: CopyChange): string {
	const table = sqlName(`${collection}_data`);
	const scope =
		change === undefined
			? ""
			: `where entry_id = ${sqlString(change.entry_id)}::uuid and locale = ${sqlString(change.locale)}`;
	const draft = change?.draft ?? true;
	const published = change?.published ?? true;
	return `with copies as (
		select entry_id, locale,
			max(updated_at) filter (where status = 'draft') as draft_at,
			max(updated_at) filter (where status = 'published') as published_at
		from ${table} ${scope} group by entry_id, locale
	), clock as (
		select *,
			case when ${draft} and draft_at is not null then greatest(date_trunc('milliseconds', statement_timestamp()), draft_at + interval '1 millisecond') end as draft_next,
			case when ${published} and published_at is not null then greatest(date_trunc('milliseconds', statement_timestamp()), published_at + interval '1 millisecond') end as published_next
		from copies
	), versions as (
		select entry_id, locale,
			case when draft_next is not null and published_next is not null and draft_at > published_at
				then greatest(draft_next, published_next + interval '1 millisecond')
				when draft_next is null and published_next is not null and draft_at = published_at + interval '1 millisecond'
				then published_next + interval '1 millisecond'
				else draft_next end as draft_next,
			case when draft_next is not null and published_next is not null and draft_at < published_at
				then greatest(published_next, draft_next + interval '1 millisecond')
				when draft_next is null and published_next is not null and draft_at > published_at + interval '1 millisecond'
				then least(published_next, draft_at - interval '1 millisecond')
				else published_next end as published_next
		from clock
	), changed as (
		select entry_id, locale, 'draft' as status, draft_next as next_at from versions where draft_next is not null
		union all
		select entry_id, locale, 'published', published_next from versions where published_next is not null
	)
	update ${table} as d set updated_at = c.next_at
	from changed c where d.entry_id = c.entry_id and d.locale = c.locale and d.status = c.status`;
}
