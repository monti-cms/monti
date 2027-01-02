import { sql } from "kysely";
import { collectionVersionsTable } from "../../db/revision-storage";
import { MontiError } from "../../engine/errors";
import type { ReadContext } from "../../engine/types";
import { makeEntryVersion } from "../../entry-version";
import { collectionNames, collectionOf } from "../_shared/collection";
import { type CollectionVersionRow, withCollectionRead } from "../schema/guard";
import { decodeData, everyTarget, type Stored } from "./decode";
import { checkSnapshotVersions, type ReadSnapshot, snapshotColumn, versionMetadata } from "./read-snapshot";
import { slotsOf } from "./slots";
import { type Row, tablesOf } from "./tables";
import type { Entry, PublicationState, Status } from "./types";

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
		.innerJoin(`${collectionVersionsTable} as v`, (join) => join.on("v.collection", "=", name))
		.leftJoin(`${name}_data as p`, (join) =>
			join.onRef("p.entry_id", "=", "d.entry_id").onRef("p.locale", "=", "d.locale").on("p.status", "=", "published"),
		)
		.where("e.trashed_at", "is", null)
		.where(sql<boolean>`v.tableoid = to_regclass(format('%I.%I', current_schema(), ${collectionVersionsTable}::text))`)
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
			"e.source_locale as entry.source_locale",
			"e.folder_id as entry.folder_id",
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

/** 언어별 작업본 revision과 발행본이 마지막으로 동기화한 작업본 revision의 일치 여부로 상태를 정한다. */
function localesOf(copies: Row[], entryId: string, status: Status): Record<string, PublicationState> {
	const mine = copies.filter((copy) => copy.entry_id === entryId);
	const published = new Map(
		mine.filter((copy) => copy.status === "published").map((copy) => [String(copy.locale), copy]),
	);
	if (status === "published") return Object.fromEntries([...published.keys()].map((locale) => [locale, "published"]));
	return Object.fromEntries(
		mine
			.filter((copy) => copy.status === "draft")
			.map((draft) => {
				const live = published.get(String(draft.locale));
				const state: PublicationState =
					live === undefined ? "draft" : draft.revision === live.from_revision ? "published" : "changed";
				return [String(draft.locale), state];
			}),
	);
}

/** JSON 투영이 담은 UTC 기준 밀리초를 기존 DB 조회와 같은 Date로 읽는다. */
function readDate(value: unknown): Date {
	return new Date(value as number);
}

function nullableDate(value: number | null): Date | null {
	return value === null ? null : readDate(value);
}

/** 한 문장이 모은 저장값을 DB를 더 읽지 않고 기존 글 모양으로 바꾼다. */
export function entryFromSnapshot(ctx: ReadContext, value: ReadSnapshot): Entry {
	const collection = collectionOf(ctx, value.collection);
	const row: Row = {
		...value.row,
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
	return {
		id: String(row.entry_id),
		collection: value.collection,
		locale: String(row.locale),
		source_locale: value.source_locale,
		folder_id: value.folder_id,
		slug: row.slug as string | null,
		...data,
		published_at: nullableDate(value.published_at),
		published_updated_at: nullableDate(value.published_updated_at),
		created_at: row.created_at as Date,
		updated_at: row.updated_at as Date,
		version: makeEntryVersion(value.epoch, value.revision),
		published_version:
			value.published_revision === null ? null : makeEntryVersion(value.epoch, value.published_revision),
		locales: localesOf(value.copies, String(row.entry_id), row.status as Status),
	};
}

/** 조회할 키와 언어가 결정된 컬렉션 하나의 사본이다. */
function findPart(ctx: ReadContext, name: string, index: number, key: EntryKey, status: Status) {
	let query = copyJoin(ctx, name, status);
	query = "id" in key ? query.where("e.id", "=", key.id) : query.where("d.slug", "=", key.slug);
	query =
		key.locale === undefined
			? query.whereRef("d.locale", "=", "e.source_locale")
			: query.where("d.locale", "=", key.locale);
	return query.select([snapshotColumn(name, collectionOf(ctx, name), status), sql<number>`${index}::int`.as("rank")]);
}

/** 고른 사본이 없어도 같은 SQL의 메타데이터 행이 반드시 돌아온다. */
async function readFound(ctx: ReadContext, names: string[], whole: boolean, key: EntryKey, status: Status) {
	const parts = names.map((name, index) => findPart(ctx, name, index, key, status));
	const db = tablesOf(ctx.db);
	const metadata = versionMetadata(names, whole);
	if (parts.length === 0)
		return db.selectNoFrom([sql<ReadSnapshot | null>`null::json`.as("snapshot"), metadata]).executeTakeFirstOrThrow();
	return db
		.with("found", () =>
			parts
				.reduce((all, part) => all.unionAll(part))
				.orderBy("rank")
				.limit(1),
		)
		.selectFrom(sql<{ one: number }>`(select 1 as one)`.as("anchor"))
		.leftJoin("found", (join) => join.onTrue())
		.select(["found.snapshot", metadata])
		.$castTo<{ snapshot: ReadSnapshot | null; version_metadata: CollectionVersionRow[] }>()
		.executeTakeFirstOrThrow();
}

/** 고른 컬렉션들에서 한 사본과 독립 메타데이터를 같은 SQL 문으로 읽는다. */
async function findIn(
	ctx: ReadContext,
	names: string[],
	whole: boolean,
	key: EntryKey,
	status: Status,
): Promise<Entry> {
	const strict = status === "draft";
	return withCollectionRead(ctx, names, whole, strict, async (preflight) => {
		const result = await readFound(ctx, names, whole, key, status);
		checkSnapshotVersions(ctx, names, whole, strict, result.version_metadata, preflight);
		if (result.snapshot === null) throw new MontiError("NOT_FOUND", "글을 찾을 수 없다");
		return entryFromSnapshot(ctx, result.snapshot);
	});
}

/** `key`가 가리키는 글의 `status` 행. 없거나 휴지통에 있거나 그 언어가 없으면 거절한다. */
export async function findEntry(ctx: ReadContext, key: EntryKey, status: Status): Promise<Entry> {
	const collection = "collection" in key ? key.collection : undefined;
	return findIn(ctx, collectionNames(ctx, collection), collection === undefined, key, status);
}

/** 이미 고른 컬렉션의 사본만 읽는다. 다른 컬렉션의 스키마로 작업을 확장하지 않는다. */
export async function findEntryIn(ctx: ReadContext, name: string, key: EntryKey, status: Status): Promise<Entry> {
	return findIn(ctx, collectionNames(ctx, name), false, key, status);
}
