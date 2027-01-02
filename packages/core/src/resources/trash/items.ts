import { sql } from "kysely";
import { MontiError } from "../../engine/errors";
import type { CollectionSchema, ReadContext, StorageAdapter } from "../../engine/types";
import { checkSnapshotVersions, versionMetadata } from "../entries/read-snapshot";
import { tablesOf } from "../entries/tables";
import { type CollectionVersionRow, withCollectionRead } from "../schema/guard";

/** 휴지통 동작이 돌려주는 휴지통의 글·폴더·미디어. */
export type TrashItem =
	| { kind: "entry"; id: string; scope: string; name: string | null; trashed_at: Date }
	| { kind: "folder"; id: string; scope: string; name: string; trashed_at: Date }
	| {
			kind: "media";
			id: string;
			scope: "media";
			name: string;
			mime_type: string;
			url: string | null;
			trashed_at: Date;
	  };

export type TrashRef = Pick<TrashItem, "kind" | "id">;

/** 동작이 다루는 항목과 그 `scope`: 글은 컬렉션, 폴더는 자기 `scope`, 미디어는 `"media"`. */
export interface TrashTarget extends TrashRef {
	scope: string;
}

/** 동작이 대상을 찾을 때 쓰는 최소 행: `<collection>_data`의 필드 열에 닿지 않는다. */
interface TargetRow extends TrashTarget {
	trashed_at: Date | null;
	together: boolean;
}

/** `list`·`get`이 DB에서 읽어 `TrashItem`으로 바꾸기 전의 행(활성·휴지통 모두). */
interface ItemRow extends TargetRow {
	name: string | null;
	mime_type: string | null;
	media_key: string | null;
}

/** `list`·`get`이 휴지통에서 읽어 `TrashItem`으로 바꾸기 전의 행. */
interface ShownRow extends TrashTarget {
	name: string | null;
	mime_type: string | null;
	media_key: string | null;
	trashed_at: Date;
}

/** 메타데이터 행 하나와 실제 휴지통 행은 같은 SQL의 읽기 시점에 속한다. */
type ShownSnapshot =
	| (ShownRow & { version_metadata: null })
	| ({ [K in keyof ShownRow]: null } & { version_metadata: CollectionVersionRow[] });

const SHOWN = [
	"item.kind",
	"item.id",
	"item.scope",
	"item.name",
	"item.mime_type",
	"item.media_key",
	"item.trashed_at",
] as const;

const TARGET = ["item.kind", "item.id", "item.scope"] as const;

/** `= any(ids)`: `ids` 가운데 하나와 같다. `ids`가 비면 아무것도 고르지 않는다. */
export function anyOf(ids: string[]) {
	return sql<string>`any(${ids}::uuid[])`;
}

function kindOf(kind: TrashItem["kind"]) {
	return sql<TrashItem["kind"]>`${sql.lit(kind)}`.as("kind");
}

function scopeOf(scope: string) {
	return sql<string>`${scope}::text`.as("scope");
}

function emptyText(alias: "mime_type" | "media_key") {
	return sql<string | null>`null::text`.as(alias);
}

/** `parent`로 붙인 상위 폴더의 `trashed_at`이 `table` 행의 `trashed_at`과 같은지. */
function together(table: string) {
	return sql<boolean>`${sql.ref("parent.trashed_at")} is not distinct from ${sql.ref(`${table}.trashed_at`)}`.as(
		"together",
	);
}

/** 컬렉션에서 글 대표 이름으로 쓸 최상위 `text` 필드 열 이름(`title` → `name` → 첫 `text` 필드). */
function titleColumn(collection: CollectionSchema): string | undefined {
	if (collection.fields.title?.type === "text") return "title";
	if (collection.fields.name?.type === "text") return "name";
	for (const [key, field] of Object.entries(collection.fields)) {
		if (field.type === "text") return key;
	}
	return undefined;
}

/** 글의 이름 식: 대표 최상위 `text` 필드의 비어 있지 않은 값, 없으면 원문 언어 작업본의 `slug`. */
function entryName(collection: CollectionSchema) {
	const column = titleColumn(collection);
	if (column === undefined) return sql<string | null>`d.slug`.as("name");
	return sql<string | null>`coalesce(nullif(${sql.ref(`d.${column}`)}, ''), d.slug)`.as("name");
}

/** 대상 조회용 컬렉션 `name`의 글 행: `<collection>`만 읽어 스키마 필드 열에 의존하지 않는다. */
function entryTargetRows(ctx: ReadContext, name: string) {
	return tablesOf(ctx.db)
		.selectFrom(`${name} as e`)
		.leftJoin("folders as parent", "parent.id", "e.folder_id")
		.select([kindOf("entry"), "e.id", scopeOf(name), "e.trashed_at", together("e")])
		.$castTo<TargetRow>();
}

function folderTargetRows(ctx: ReadContext) {
	return ctx.db
		.selectFrom("folders")
		.leftJoin("folders as parent", "parent.id", "folders.parent_id")
		.select([kindOf("folder"), "folders.id", "folders.scope", "folders.trashed_at", together("folders")])
		.$castTo<TargetRow>();
}

function mediaTargetRows(ctx: ReadContext) {
	return ctx.db
		.selectFrom("media")
		.leftJoin("folders as parent", "parent.id", "media.folder_id")
		.select([kindOf("media"), "media.id", scopeOf("media"), "media.trashed_at", together("media")])
		.$castTo<TargetRow>();
}

/** 컬렉션 `name`의 글들: 원문 언어 작업본의 대표 `text` 필드 값(비어 있으면 `slug`)이 이름이다. */
function entryRows(ctx: ReadContext, name: string) {
	return tablesOf(ctx.db)
		.selectFrom(`${name} as e`)
		.innerJoin(`${name}_data as d`, (join) =>
			join.onRef("d.entry_id", "=", "e.id").onRef("d.locale", "=", "e.source_locale").on("d.status", "=", "draft"),
		)
		.leftJoin("folders as parent", "parent.id", "e.folder_id")
		.select([
			kindOf("entry"),
			"e.id",
			scopeOf(name),
			entryName(ctx.schema.collections[name]),
			emptyText("mime_type"),
			emptyText("media_key"),
			"e.trashed_at",
			together("e"),
		])
		.$castTo<ItemRow>();
}

function folderRows(ctx: ReadContext) {
	return ctx.db
		.selectFrom("folders")
		.leftJoin("folders as parent", "parent.id", "folders.parent_id")
		.select([
			kindOf("folder"),
			"folders.id",
			"folders.scope",
			"folders.name",
			emptyText("mime_type"),
			emptyText("media_key"),
			"folders.trashed_at",
			together("folders"),
		])
		.$castTo<ItemRow>();
}

/** 미디어들: `filename`이 이름이다. */
function mediaRows(ctx: ReadContext) {
	return ctx.db
		.selectFrom("media")
		.leftJoin("folders as parent", "parent.id", "media.folder_id")
		.select([
			kindOf("media"),
			"media.id",
			scopeOf("media"),
			"media.filename as name",
			"media.mime_type",
			"media.key as media_key",
			"media.trashed_at",
			together("media"),
		])
		.$castTo<ItemRow>();
}

/** DB 행을 `kind`별 `TrashItem`으로 바꾼다. */
function itemOf(row: ShownRow, storage: StorageAdapter | undefined): TrashItem {
	if (row.kind === "media") {
		return {
			kind: "media",
			id: row.id,
			scope: row.scope as "media",
			name: row.name as string,
			mime_type: row.mime_type as string,
			url: storage === undefined ? null : storage.url(row.media_key as string),
			trashed_at: row.trashed_at,
		};
	}
	if (row.kind === "folder") {
		return { kind: "folder", id: row.id, scope: row.scope, name: row.name as string, trashed_at: row.trashed_at };
	}
	return { kind: "entry", id: row.id, scope: row.scope, name: row.name, trashed_at: row.trashed_at };
}

/** 대상 조회용 전체 항목(`move`·`restore`·`delete`): 컬렉션 데이터 열을 읽지 않는다. */
function allTargets(ctx: ReadContext) {
	let rows = folderTargetRows(ctx).unionAll(mediaTargetRows(ctx));
	for (const name of Object.keys(ctx.schema.collections)) rows = rows.unionAll(entryTargetRows(ctx, name));
	return ctx.db.selectFrom(rows.as("item"));
}

/** 조회용 휴지통 항목(`list`·`get`): 이름과 미디어 메타를 함께 읽는다. */
function trashedItems(ctx: ReadContext) {
	let rows = folderRows(ctx).unionAll(mediaRows(ctx));
	for (const name of Object.keys(ctx.schema.collections)) rows = rows.unionAll(entryRows(ctx, name));
	return ctx.db.selectFrom(rows.as("item")).where("item.trashed_at", "is not", null);
}

/** 휴지통 대상: `trashed_at`이 있는 것. */
function trashedTargets(ctx: ReadContext) {
	return allTargets(ctx).where("item.trashed_at", "is not", null);
}

/** 자기 줄이 있는 휴지통 항목: 상위 폴더와 함께 들어간 것을 뺀 나머지. */
export function listedTargets(ctx: ReadContext) {
	return trashedTargets(ctx).where("item.together", "=", false).select(TARGET);
}

/** 전체 컬렉션의 휴지통 작업본과 적용 정의를 같은 읽기 시점에서 확인한다. */
async function readItems(ctx: ReadContext, id?: string): Promise<TrashItem[]> {
	const names = Object.keys(ctx.schema.collections);
	return withCollectionRead(ctx, names, true, true, async (preflight) => {
		const query = trashedItems(ctx).select(SHOWN);
		const shown = id === undefined ? query.where("item.together", "=", false) : query.where("item.id", "=", id);
		const metadata = ctx.db
			.selectNoFrom([
				sql<null>`null::text`.as("kind"),
				sql<null>`null::uuid`.as("id"),
				sql<null>`null::text`.as("scope"),
				sql<null>`null::text`.as("name"),
				sql<null>`null::text`.as("mime_type"),
				sql<null>`null::text`.as("media_key"),
				sql<null>`null::timestamptz`.as("trashed_at"),
				versionMetadata(names, true),
			])
			.$castTo<ShownSnapshot>();
		const rows = await ctx.db
			.selectFrom(shown.as("shown"))
			.selectAll("shown")
			.select(sql<null>`null::json`.as("version_metadata"))
			.$castTo<ShownSnapshot>()
			.unionAll(metadata)
			.orderBy("trashed_at", (order) => order.desc().nullsFirst())
			.execute();
		// 실제 휴지통 행의 시각은 null이 아니므로, 조회 결과가 비어도 메타데이터 행이 맨 앞에 한 번만 온다.
		const first = rows[0];
		if (first === undefined || first.id !== null) throw new Error("휴지통 조회의 스키마 메타데이터 행이 없다");
		checkSnapshotVersions(ctx, names, true, true, first.version_metadata, preflight);
		return rows.flatMap((row) => (row.id === null ? [] : [itemOf(row, ctx.storage)]));
	});
}

/** 휴지통 항목 `id`. 휴지통 항목이 아니면(없거나 활성이면) 거절한다. */
export async function findItem(ctx: ReadContext, id: string): Promise<TrashItem> {
	const row = (await readItems(ctx, id))[0];
	if (row === undefined) throw new MontiError("NOT_FOUND", "이 id의 휴지통 항목이 없다");
	return row;
}

/** 지정한 휴지통 항목을 한 문장으로 찾고, 중복을 뺀 입력 순서를 유지한다. 하나라도 휴지통에 없으면 거절한다. */
export async function findTargets(ctx: ReadContext, ids: string[]): Promise<TrashTarget[]> {
	const unique = [...new Set(ids)];
	if (unique.length === 0) return [];
	const rows = await trashedTargets(ctx).select(TARGET).where("item.id", "=", anyOf(unique)).execute();
	const byId = new Map<string, TrashTarget>();
	for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
	return unique.map((id) => {
		const target = byId.get(id);
		if (target === undefined) throw new MontiError("NOT_FOUND", "이 id의 휴지통 항목이 없다");
		return target;
	});
}

/** 휴지통 항목 `id`와 그 `scope`. 휴지통 항목이 아니면 거절한다. */
export async function findTarget(ctx: ReadContext, id: string): Promise<TrashTarget> {
	return (await findTargets(ctx, [id]))[0];
}

/** 활성 항목 `id`와 그 `scope`. 활성 항목이 아니면(없거나 휴지통에 있으면) 거절한다. */
export async function findActive(ctx: ReadContext, id: string): Promise<TrashTarget> {
	const target = await allTargets(ctx)
		.select(TARGET)
		.where("item.id", "=", id)
		.where("item.trashed_at", "is", null)
		.executeTakeFirst();
	if (target === undefined) throw new MontiError("NOT_FOUND", "이 id의 활성 글·폴더·미디어가 없다");
	return target;
}

/** 자기 줄이 있는 휴지통 항목들: 최근에 버린 것부터. */
export function listItems(ctx: ReadContext): Promise<TrashItem[]> {
	return readItems(ctx);
}
