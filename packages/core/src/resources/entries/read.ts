import { sql } from "kysely";
import { MontiError } from "../../engine/errors";
import type { CollectionSchema, ReadContext } from "../../engine/types";
import { collectionNames, collectionOf } from "../_shared/collection";
import { foundOf, isIn, type References, referencesIn } from "./active";
import { decodeData, everyTarget, type Stored } from "./decode";
import { type ReadSnapshot, snapshotColumn } from "./read-snapshot";
import { slotsOf } from "./slots";
import { type Row, tablesOf } from "./tables";
import type { Entry, EntryData, PublicationState, Status } from "./types";

/** 조회 입력의 `draft`가 고르는 사본: `true`면 작업본, 아니면(기본) 발행본. */
export function copyStatus(draft: boolean | undefined): Status {
	return draft === true ? "draft" : "published";
}

/** `entries.get`이 읽는 글: `id`와 `locale`(생략하면 원문 언어)로, 또는 컬렉션·언어·슬러그로. */
export type EntryKey = { id: string; locale?: string } | { collection: string; locale: string; slug: string };

/**
 * 컬렉션 `name`의 활성 글들의 `status` 행(테이블 `d`)을 글(`e`), 같은 글·언어의 발행본(`p`)과 합친 조회. 고를 열은 쓰는
 * 쪽이 정한다.
 */
export function copyJoin(ctx: ReadContext, name: string, status: Status) {
	return tablesOf(ctx.db)
		.selectFrom(`${name} as e`)
		.innerJoin(`${name}_data as d`, "d.entry_id", "e.id")
		.leftJoin(`${name}_data as p`, (join) =>
			join.onRef("p.entry_id", "=", "d.entry_id").onRef("p.locale", "=", "d.locale").on("p.status", "=", "published"),
		)
		.where("e.trashed_at", "is", null)
		.where("d.status", "=", status);
}

/**
 * `copyJoin`의 조회에서 `status` 행 전체와 글의 열, 같은 글·언어의 발행본이 발행·수정된 시각을 함께 고른다.
 * 발행본의 별칭에는 스키마 필드 키에 쓸 수 없는 점을 넣어 사용자가 만든 필드 열과 겹치지 않게 한다.
 */
function selectCopies(query: ReturnType<typeof copyJoin>) {
	return query
		.selectAll("d")
		.select([
			"e.source_locale",
			"e.folder_id",
			"p.published_at as live.published_at",
			"p.updated_at as live.updated_at",
		]);
}

/** 컬렉션 `name`의 활성 글들의 `status` 행 전체와 글의 열. */
export function copyQuery(ctx: ReadContext, name: string, status: Status) {
	return selectCopies(copyJoin(ctx, name, status));
}

/** 행들이 속한 글의 `id`들. 한 번씩만 든다. */
function idsOf(rows: Row[]): string[] {
	return [...new Set(rows.map((row) => String(row.entry_id)))];
}

/** `rows`의 `<collection>_rels` 행들을 행마다 `position` 순으로 묶는다. 발행본만 읽을 때는 발행본 관계 행만 조회한다. */
export async function storedOf(ctx: ReadContext, name: string, rows: Row[]): Promise<Stored[]> {
	const ids = idsOf(rows);
	const publishedOnly = rows.length > 0 && rows.every((row) => row.status === "published");
	// `in ()`는 SQL이 아니다: 행이 없으면 묶을 것도 없다.
	let query = tablesOf(ctx.db).selectFrom(`${name}_rels`).selectAll().where("entry_id", "in", ids);
	if (publishedOnly) query = query.where("status", "=", "published");
	const rels = ids.length === 0 ? [] : await query.orderBy("position").execute();
	return rows.map((row) => ({
		row,
		rels: rels.filter((rel) => rel.entry_id === row.entry_id && rel.locale === row.locale && rel.status === row.status),
	}));
}

/**
 * 저장된 행들의 필드 값과 본문. 발행본은 휴지통에 있는 참조 대상을 필드에서 빈칸으로 거르고, 작업본은 편집기가 그 참조를
 * 보고 그대로 둘 수 있도록 저장된 참조를 거르지 않는다.
 */
async function dataOf(ctx: ReadContext, collection: CollectionSchema, stored: Stored[]): Promise<EntryData[]> {
	const published = (one: Stored) => one.row.status === "published";
	const refs: References = new Map();
	for (const one of stored.filter(published)) {
		referencesIn(collection, decodeData(collection, one, everyTarget).fields, refs);
	}
	const isActive = isIn(await foundOf(ctx, refs));
	return stored.map((one) => decodeData(collection, one, published(one) ? isActive : everyTarget));
}

/** 행들이 속한 글의 언어·상태 행의 키와 `updated_at`. 발행본만 읽을 때는 작업본을 조회하지 않는다. */
async function copiesOf(ctx: ReadContext, name: string, rows: Row[]): Promise<Row[]> {
	const ids = idsOf(rows);
	if (ids.length === 0) return [];
	const publishedOnly = rows.every((row) => row.status === "published");
	let query = tablesOf(ctx.db)
		.selectFrom(`${name}_data`)
		.select(["entry_id", "locale", "status", "updated_at"])
		.where("entry_id", "in", ids);
	if (publishedOnly) query = query.where("status", "=", "published");
	return query.execute();
}

/** 작업본과 발행본(없으면 undefined)의 `updated_at`으로 정하는 한 언어의 발행 상태. */
function stateOf(draft: Date, published: Date | undefined): PublicationState {
	if (published === undefined) return "draft";
	return draft > published ? "changed" : "published";
}

/**
 * 글 `entryId`의 언어별 발행 상태. 발행본(`draft` 생략·`false`)을 읽을 때는 발행된 언어만 `"published"`로 담아, 발행하지
 * 않은 번역이나 고치는 중인 작업본을 드러내지 않는다.
 */
function localesOf(copies: Row[], entryId: string, status: Status): Record<string, PublicationState> {
	const mine = copies.filter((copy) => copy.entry_id === entryId);
	const published = new Map(
		mine.filter((copy) => copy.status === "published").map((copy) => [String(copy.locale), copy.updated_at as Date]),
	);
	if (status === "published") return Object.fromEntries([...published.keys()].map((locale) => [locale, "published"]));
	const drafts = mine.filter((copy) => copy.status === "draft");
	return Object.fromEntries(
		drafts.map((copy) => [String(copy.locale), stateOf(copy.updated_at as Date, published.get(String(copy.locale)))]),
	);
}

/** 같은 글의 언어별 상태와 저장된 내용에서 반환할 글 모양을 만든다. */
function entryOf(name: string, row: Row, data: EntryData, copies: Row[]): Entry {
	return {
		id: String(row.entry_id),
		collection: name,
		locale: String(row.locale),
		source_locale: String(row.source_locale),
		folder_id: row.folder_id as string | null,
		slug: row.slug as string | null,
		...data,
		published_at: row["live.published_at"] as Date | null,
		published_updated_at: row["live.updated_at"] as Date | null,
		created_at: row.created_at as Date,
		updated_at: row.updated_at as Date,
		locales: localesOf(copies, String(row.entry_id), row.status as Status),
	};
}

/** `copyQuery`가 읽은 행들을 돌려줄 글 모양으로 바꾼다. */
export async function entriesOf(ctx: ReadContext, name: string, rows: Row[]): Promise<Entry[]> {
	const stored = await storedOf(ctx, name, rows);
	const data = await dataOf(ctx, collectionOf(ctx, name), stored);
	const copies = await copiesOf(ctx, name, rows);
	return rows.map((row, index) => entryOf(name, row, data[index], copies));
}

/** JSON 투영은 날짜를 문자열로 돌려준다. 기존 DB 조회와 같은 Date로 읽는다. */
function readDate(value: unknown): Date {
	return value instanceof Date ? value : new Date(String(value));
}

function nullableDate(value: string | null): Date | null {
	return value === null ? null : readDate(value);
}

/** 한 문장이 모은 저장값을 DB를 더 읽지 않고 기존 글 모양으로 바꾼다. */
export function entryFromSnapshot(ctx: ReadContext, value: ReadSnapshot): Entry {
	const collection = collectionOf(ctx, value.collection);
	const row: Row = {
		...value.row,
		source_locale: value.source_locale,
		folder_id: value.folder_id,
		"live.published_at": nullableDate(value.published_at),
		"live.updated_at": nullableDate(value.published_updated_at),
		created_at: readDate(value.row.created_at),
		updated_at: readDate(value.row.updated_at),
	};
	for (const { field, column } of slotsOf(collection)) {
		if (field.type === "date" && row[column] !== null && row[column] !== undefined) row[column] = readDate(row[column]);
	}
	const active = new Map(Object.entries(value.active_targets).map(([table, ids]) => [table, new Set(ids)]));
	const data = decodeData(
		collection,
		{ row, rels: value.rels },
		row.status === "published" ? (table, id) => active.get(table)?.has(id) === true : everyTarget,
	);
	const copies = value.copies.map((copy) => ({ ...copy, updated_at: readDate(copy.updated_at) }));
	return entryOf(value.collection, row, data, copies);
}

/** `key`가 가리키는 글의 `status` 행. 없거나 휴지통에 있거나 그 언어가 없으면 거절한다. */
export async function findEntry(ctx: ReadContext, key: EntryKey, status: Status): Promise<Entry> {
	const names = collectionNames(ctx, "collection" in key ? key.collection : undefined);
	const parts = names.map((name, index) => {
		let query = copyJoin(ctx, name, status);
		query = "id" in key ? query.where("e.id", "=", key.id) : query.where("d.slug", "=", key.slug);
		query =
			key.locale === undefined
				? query.whereRef("d.locale", "=", "e.source_locale")
				: query.where("d.locale", "=", key.locale);
		return query.select([snapshotColumn(name, collectionOf(ctx, name), status), sql<number>`${index}::int`.as("rank")]);
	});
	const result =
		parts.length === 0
			? undefined
			: await parts
					.reduce((all, part) => all.unionAll(part))
					.orderBy("rank")
					.limit(1)
					.executeTakeFirst();
	if (result === undefined) throw new MontiError("NOT_FOUND", "글을 찾을 수 없다");
	return entryFromSnapshot(ctx, result.snapshot);
}
