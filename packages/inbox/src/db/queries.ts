import type { Database, ListResult } from "@monti-cms/core";
import { expressionBuilder, type Kysely, type RawBuilder, sql, type Transaction } from "kysely";
import type {
	InboxDatabase,
	InboxEntryLink,
	InboxEntryLinkInput,
	InboxStatus,
	InboxTagCount,
	ItemColumns,
	ListQuery,
	StoredItem,
} from "../types";
import { conditionsOf } from "./list-filters";

/** JSON으로 모은 글 연결: 시각이 글자로 온다. */
type LinkJson = Omit<InboxEntryLink, "used_at"> & { used_at: string | null };

/** 조각 `i`의 글 연결 목록. 연결한 순서대로, 함께 연결했으면 이름 순이다. */
const LINKS = sql<LinkJson[]>`coalesce((
	select json_agg(
		json_build_object('collection', l.collection, 'entry_id', l.entry_id, 'used_at', l.used_at)
		order by l.created_at, l.collection, l.entry_id
	)
	from inbox.item_entries as l
	where l.item_id = i.id
), '[]'::json)`;

/** `ids` 가운데 휴지통에 없는 미디어. 미디어 저장소가 없는 사이트에서도 읽도록 테이블에서 바로 찾는다. */
export async function findActiveMedia(db: Kysely<Database>, ids: string[]): Promise<Set<string>> {
	// `in ()`는 SQL이 아니다: 참조가 없으면 찾을 것도 없다.
	if (ids.length === 0) return new Set();
	const rows = await db
		.selectFrom("media")
		.select("id")
		.where("id", "in", ids)
		.where("trashed_at", "is", null)
		.execute();
	return new Set(rows.map((row) => row.id));
}

/** `inbox` 스키마 테이블까지 아는 연결. */
function inboxOn(db: Kysely<Database>) {
	return db.$extendTables<InboxDatabase>();
}

/** 글 연결까지 한 문장으로 읽는 조각 조회. 조각은 `i`다. */
function storedItems(db: Kysely<Database>) {
	return inboxOn(db).selectFrom("inbox.items as i").selectAll("i").select(LINKS.as("entries"));
}

/** 조회한 행의 글 연결에서 시각을 `Date`로 되돌린다. */
function storedOf({ entries, ...row }: Omit<StoredItem, "entries"> & { entries: LinkJson[] }): StoredItem {
	const links = entries.map((link) => ({ ...link, used_at: link.used_at === null ? null : new Date(link.used_at) }));
	return { ...row, entries: links };
}

/** `ids`의 조각들. 없는 `id`는 빠지고 순서는 정해져 있지 않다. */
export async function findItems(db: Kysely<Database>, ids: string[]): Promise<StoredItem[]> {
	return (await storedItems(db).where("i.id", "in", ids).execute()).map(storedOf);
}

/** 저장할 열: 본문은 `jsonb`에 넣을 JSON 텍스트로 바꾼다. */
function rowOf({ body, ...columns }: ItemColumns) {
	return { ...columns, body: body ? JSON.stringify(body) : body };
}

/** 새 조각을 넣는다. 생략한 열은 DB 기본값이 된다. */
export async function insertItem(trx: Transaction<Database>, id: string, columns: ItemColumns): Promise<void> {
	await inboxOn(trx)
		.insertInto("inbox.items")
		.values({ id, ...rowOf(columns) })
		.execute();
}

/** 이 문장이 실행되는 시각(밀리초). */
const NOW = sql<Date>`date_trunc('milliseconds', statement_timestamp())`;

/** 조각 `itemId`에 글 연결을 더한다. */
export async function insertLinks(
	trx: Transaction<Database>,
	itemId: string,
	links: InboxEntryLinkInput[],
): Promise<void> {
	// 빈 `values`는 SQL이 아니다: 더할 연결이 없으면 넣을 행도 없다.
	if (links.length === 0) return;
	const rows = links.map(({ collection, entry_id, used }) => ({
		item_id: itemId,
		collection,
		entry_id,
		used_at: used ? NOW : null,
	}));
	await inboxOn(trx).insertInto("inbox.item_entries").values(rows).execute();
}

/**
 * 컬렉션 테이블 `collection`의 `ids` 가운데 휴지통에 없는 글을 `id` 순서로 `FOR SHARE` 잠금하고 그 수를 돌려준다. 휴지통 이동과 영구
 * 삭제는 이 트랜잭션이 끝날 때까지 기다리고, 이미 진행 중이면 그 결과를 기다려 판정한다. 테이블 이름은 스키마에 있는
 * 컬렉션인지 먼저 확인하고 넘긴다.
 */
export async function lockActiveEntries(
	trx: Transaction<Database>,
	collection: string,
	ids: string[],
): Promise<number> {
	const { rows } = await sql`
		select id from ${sql.table(collection)}
		where id in (${sql.join(ids)}) and trashed_at is null
		order by id
		for share
	`.execute(trx);
	return rows.length;
}

/** 이미 트랜잭션 안이면 그대로 쓰고, 직접 읽기면 읽기 전용 `REPEATABLE READ` 스냅샷에서 실행한다. */
function inReadSnapshot<T>(db: Kysely<Database>, run: (conn: Kysely<Database>) => Promise<T>): Promise<T> {
	if (db.isTransaction) return run(db);
	return db.transaction().setIsolationLevel("repeatable read").setAccessMode("read only").execute(run);
}

/** 같은 스냅샷에서 조건에 맞는 조각 한 페이지와 전체 개수를 읽는다. 고정한 조각이 최근에 고정한 차례로 먼저 서고, 정렬 값이 같으면 `id`가 같은 방향으로 가른다. */
export function listItems(db: Kysely<Database>, query: ListQuery): Promise<ListResult<StoredItem>> {
	const conditions = conditionsOf(query);
	return inReadSnapshot(db, async (conn) => {
		const { total } = await inboxOn(conn)
			.selectFrom("inbox.items as i")
			.select((eb) => eb.fn.countAll().as("total"))
			.where((eb) => eb.and(conditions))
			.executeTakeFirstOrThrow();
		const items = await storedItems(conn)
			.where((eb) => eb.and(conditions))
			.orderBy("i.pinned_at", (order) => order.desc().nullsLast())
			.orderBy(`i.${query.sort}`, query.order)
			.orderBy("i.id", query.order)
			.limit(query.limit)
			.offset(query.offset)
			.execute();
		return { items: items.map(storedOf), total: Number(total) };
	});
}

/** 태그마다 그 태그를 쓰는 조각 수. 많은 순이고, 같으면 DB 로캘과 상관없이 문자 코드 순이다. `status`를 주면 그 상태의 조각만 센다. */
export async function countTags(db: Kysely<Database>, status: InboxStatus | undefined): Promise<InboxTagCount[]> {
	const filter = status === undefined ? sql`` : sql`where i.status = ${status}`;
	const { rows } = await sql<InboxTagCount>`
		select tag, count(*)::int as count
		from inbox.items as i, unnest(i.tags) as tag
		${filter}
		group by tag
		order by count desc, tag collate "C" asc
	`.execute(db);
	return rows;
}

/** `ids`의 조각들을 `id` 순서로 `FOR UPDATE` 잠금하고 찾은 수를 돌려준다. 겹친 쓰기끼리 서로 기다리다 멈추지 않는다. */
export async function lockItems(trx: Transaction<Database>, ids: string[]): Promise<number> {
	const rows = await inboxOn(trx)
		.selectFrom("inbox.items")
		.select("id")
		.where("id", "in", ids)
		.orderBy("id")
		.forUpdate()
		.execute();
	return rows.length;
}

/** 고친 조각에 넣을 `updated_at`: 이 문장이 실행되는 시각(밀리초)이되 이전 값보다 적어도 1ms 뒤다. */
const NEXT_UPDATED_AT = sql<Date>`greatest(
	${NOW},
	updated_at + interval '1 millisecond'
)`;

/**
 * 잠근 조각의 열을 바꾼다. 저장된 값과 다른 열이 있거나 글 연결이 바뀌었을 때(`relinked`)만 `updated_at`과 함께 쓴다. 본문은
 * DB의 `jsonb`로 비교해, 키 순서만 다른 본문은 변경으로 보지 않는다.
 */
export async function updateItem(
	trx: Transaction<Database>,
	id: string,
	columns: ItemColumns,
	relinked: boolean,
): Promise<void> {
	const row = rowOf(columns);
	const changes = Object.entries(row)
		.filter(([, value]) => value !== undefined)
		.map(([column, value]) => sql`${sql.ref(column)} is distinct from ${value}`);
	await inboxOn(trx)
		.updateTable("inbox.items")
		.set({ ...row, updated_at: NEXT_UPDATED_AT })
		.where("id", "=", id)
		.where(sql<boolean>`(${sql.join([sql.lit(relinked), ...changes], sql` or `)})`)
		.execute();
}

/** 잠근 조각들 가운데 상태가 `status`가 아닌 것만 바꾼다. 보관하면 고정이 풀리고, 되돌리는 조각은 고정되어 있지 않다. */
export async function updateStatus(trx: Transaction<Database>, ids: string[], status: InboxStatus): Promise<void> {
	await inboxOn(trx)
		.updateTable("inbox.items")
		.set({ status, pinned_at: null, updated_at: NEXT_UPDATED_AT })
		.where("id", "in", ids)
		.where("status", "!=", status)
		.execute();
}

/** 조각들을 지운다. 글 연결은 외래 키가 함께 지운다. */
export async function deleteItems(trx: Transaction<Database>, ids: string[]): Promise<void> {
	await inboxOn(trx).deleteFrom("inbox.items").where("id", "in", ids).execute();
}

/** 글 연결이 `links` 가운데 하나인지. `links`가 비어 있으면 아무것도 맞지 않는다. */
function isOneOf(links: InboxEntryLinkInput[]) {
	const { eb, or } = expressionBuilder<InboxDatabase, "inbox.item_entries">();
	return or(links.map(({ collection, entry_id }) => eb.and({ collection, entry_id })));
}

/** 조각 `itemId`의 글 연결 가운데 `links`를 지운다. */
export async function deleteLinks(
	trx: Transaction<Database>,
	itemId: string,
	links: InboxEntryLinkInput[],
): Promise<void> {
	await inboxOn(trx).deleteFrom("inbox.item_entries").where("item_id", "=", itemId).where(isOneOf(links)).execute();
}

/** 조각 `itemId`의 글 연결 가운데 `links`를 그 글에 쓴 것(`used`)으로 표시하거나 표시를 지운다. */
export async function markLinks(
	trx: Transaction<Database>,
	itemId: string,
	links: InboxEntryLinkInput[],
	used: boolean,
): Promise<void> {
	await inboxOn(trx)
		.updateTable("inbox.item_entries")
		.set({ used_at: used ? NOW : null })
		.where("item_id", "=", itemId)
		.where(isOneOf(links))
		.execute();
}

/** 글 연결이 남아 있는 컬렉션 이름들. */
export async function linkedCollections(trx: Transaction<Database>): Promise<string[]> {
	const rows = await inboxOn(trx).selectFrom("inbox.item_entries").select("collection").distinct().execute();
	return rows.map((row) => row.collection);
}

/** 스키마에 남아 있는 `collection`에서 글이 사라진 연결. 연결은 `l`이고, 테이블은 현재 연결의 `search_path`를 따른다. */
export function missingEntry(collection: string): RawBuilder<boolean> {
	return sql<boolean>`not exists (select 1 from ${sql.table(collection)} as e where e.id = l.entry_id)`;
}

/** 삭제 시점에도 `collection` 테이블이 실제로 없는지. 그사이 같은 이름으로 다시 만들어진 컬렉션의 새 연결을 보호한다. */
export function missingCollection(collection: string): RawBuilder<boolean> {
	return sql<boolean>`to_regclass(quote_ident(${collection})) is null`;
}

/** 인박스 기본 테이블 둘(`inbox.items`, `inbox.item_entries`)이 모두 있는지. */
export async function hasInboxTables(trx: Transaction<Database>): Promise<boolean> {
	const { rows } = await sql<{ ok: boolean }>`
		select (to_regclass('inbox.items') is not null and to_regclass('inbox.item_entries') is not null) as ok
	`.execute(trx);
	return rows[0]?.ok === true;
}

/**
 * `collection`의 연결 가운데 `stale`인 것을 지우고 그 조각들의 `updated_at`을 뒤로 옮긴다. 조각을 고치는 쓰기처럼 조각 행을 먼저
 * 잠가 서로 기다리다 멈추지 않고, 잠근 조각의 연결만 지워 그 뒤에 새로 생긴 연결은 건드리지 않는다.
 */
export async function sweepLinks(
	trx: Transaction<Database>,
	collection: string,
	stale: RawBuilder<boolean>,
): Promise<void> {
	const condition = sql<boolean>`l.collection = ${collection} and ${stale}`;
	const { rows } = await sql<{ id: string }>`
		select i.id from inbox.items as i
		where exists (select 1 from inbox.item_entries as l where l.item_id = i.id and ${condition})
		order by i.id
		for update
	`.execute(trx);
	const ids = rows.map((row) => row.id);
	await sql`
		with removed as (
			delete from inbox.item_entries as l
			where l.item_id = any(${ids}::uuid[]) and ${condition}
			returning l.item_id
		)
		update inbox.items set updated_at = ${NEXT_UPDATED_AT} where id in (select item_id from removed)
	`.execute(trx);
}
