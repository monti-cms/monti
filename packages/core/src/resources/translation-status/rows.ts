import { sql } from "kysely";
import { MontiError } from "../../engine/errors";
import type { ReadContext } from "../../engine/types";
import type { Block } from "../../rich-text/types";
import { collectionNames, collectionOf } from "../_shared/collection";
import { copyJoin, entryFromSnapshot } from "../entries/read";
import { checkSnapshotVersions, type ReadSnapshot, snapshotColumn, versionMetadata } from "../entries/read-snapshot";
import { tablesOf } from "../entries/tables";
import type { Entry, EntryData } from "../entries/types";
import { withCollectionRead } from "../schema/guard";

/** 번역 언어 작업본의 `translation_seen`이 담는 것: 번역하는 사람이 확인한 원문 값을 그때 모습 그대로. */
export interface SeenRecord {
	/** 확인한 필드마다 그 원문 값. */
	fields: Record<string, unknown>;
	/** 확인한 원문 본문 블록마다 그 기록, 블록 `id`로. */
	blocks: Record<string, BlockSeen>;
}

/** 확인한 원문 본문 블록 하나: 번역 블록과 연결했거나 번역 제외로 표시했다. */
export interface BlockSeen {
	link?: string;
	exclude?: true;
	seen_value: Block;
}

/** 활성 글의 번역 언어 작업본 하나와 그 글의 원문 작업본의 필드 값·본문. */
export interface TranslationRow {
	id: string;
	collection: string;
	locale: string;
	source_locale: string;
	source: EntryData;
	data: EntryData;
	/** 아무것도 확인하지 않았으면 비어 있다(`{}`). */
	translation_seen: Partial<SeenRecord>;
}

/** 조회할 번역 언어 작업본의 조건. 단건 조회는 없는 번역이어도 원문을 읽어서 거절 이유를 판정한다. */
type TranslationFilter = { kind: "entry"; id: string; locale: string } | { kind: "list"; id?: string; locale?: string };

interface TranslationCopy {
	entry: Entry;
	translation_seen: Partial<SeenRecord>;
}

/** 컬렉션 하나에서 원문과 필요한 번역 언어 작업본을 같이 고르는 공용 투영. */
function copyPart(ctx: ReadContext, name: string, index: number, filter: TranslationFilter) {
	let query = copyJoin(ctx, name, "draft");
	if (filter.id !== undefined) query = query.where("e.id", "=", filter.id);
	if (filter.kind === "entry") {
		query = query.where((eb) =>
			eb.or([eb("d.locale", "=", eb.ref("e.source_locale")), eb("d.locale", "=", filter.locale)]),
		);
	} else {
		query = query.where((eb) => {
			const nonSource = eb("d.locale", "<>", eb.ref("e.source_locale"));
			const translated =
				filter.locale === undefined ? nonSource : eb.and([nonSource, eb("d.locale", "=", filter.locale)]);
			let matching = eb
				.selectFrom(`${name}_data as t`)
				.select("t.entry_id")
				.whereRef("t.entry_id", "=", "e.id")
				.where("t.status", "=", "draft")
				.whereRef("t.locale", "<>", "e.source_locale");
			if (filter.locale !== undefined) matching = matching.where("t.locale", "=", filter.locale);
			// 목록에서는 실제로 고른 번역 언어가 있는 글의 원문만 함께 읽는다.
			return eb.or([translated, eb.and([eb("d.locale", "=", eb.ref("e.source_locale")), eb.exists(matching)])]);
		});
	}
	return query.select([
		snapshotColumn(name, collectionOf(ctx, name), "draft"),
		"d.translation_seen",
		sql<number>`${index}::int`.as("rank"),
	]);
}

/** 번역 작업본과 그 원문을 모든 컬렉션에서 같은 SQL 문의 읽기 시점으로 읽는다. */
async function copiesIn(
	ctx: ReadContext,
	names: string[],
	filter: TranslationFilter,
	whole: boolean,
): Promise<TranslationCopy[]> {
	return withCollectionRead(ctx, names, whole, true, async (preflight) => {
		const parts = names.map((name, index) => copyPart(ctx, name, index, filter));
		const db = tablesOf(ctx.db);
		const metadata = versionMetadata(names, whole);
		if (parts.length === 0) {
			const result = await db.selectNoFrom(metadata).executeTakeFirstOrThrow();
			checkSnapshotVersions(ctx, names, whole, true, result.version_metadata, preflight);
			return [];
		}
		const rows = await db
			.with("copies", () => parts.reduce((all, part) => all.unionAll(part)))
			.selectFrom(sql<{ one: number }>`(select 1 as one)`.as("anchor"))
			.leftJoin("copies", (join) => join.onTrue())
			.select(["copies.snapshot", "copies.translation_seen", metadata])
			.orderBy("copies.rank")
			.execute();
		const first = rows[0];
		if (first === undefined) throw new Error("번역 조회의 메타데이터 행이 없다");
		checkSnapshotVersions(ctx, names, whole, true, first.version_metadata, preflight);
		return rows.flatMap(({ snapshot, translation_seen }) =>
			snapshot === null
				? []
				: [
						{
							entry: entryFromSnapshot(ctx, snapshot as ReadSnapshot),
							translation_seen: translation_seen as Partial<SeenRecord>,
						},
					],
		);
	});
}

/** 다른 컬렉션의 같은 id와도 섞이지 않는 글의 키. */
function entryKey(entry: Entry): string {
	return `${entry.collection}:${entry.id}`;
}

function rowOf(source: Entry, { entry, translation_seen }: TranslationCopy): TranslationRow {
	return {
		id: entry.id,
		collection: entry.collection,
		locale: entry.locale,
		source_locale: entry.source_locale,
		source,
		data: entry,
		translation_seen,
	};
}

/** 선택한 컬렉션들의 활성 글에서 조건에 맞는 비원문 언어 작업본마다 원문과 짝을 지어 반환한다. */
export async function translationRowsIn(
	ctx: ReadContext,
	names: string[],
	filter: { id?: string; locale?: string },
	whole: boolean,
): Promise<TranslationRow[]> {
	const copies = await copiesIn(ctx, names, { ...filter, kind: "list" }, whole);
	const sources = new Map(
		copies.filter(({ entry }) => entry.locale === entry.source_locale).map(({ entry }) => [entryKey(entry), entry]),
	);
	return copies.flatMap((copy) => {
		if (copy.entry.locale === copy.entry.source_locale) return [];
		const source = sources.get(entryKey(copy.entry));
		if (source === undefined) throw new Error("활성 글의 원문 작업본이 없다");
		return [rowOf(source, copy)];
	});
}

/** 활성 글 하나의 번역 언어 작업본. 원문 언어는 거절하고, 글이 없거나 휴지통이거나 그 언어가 없으면 찾지 못한다. */
export async function findTranslation(
	ctx: ReadContext,
	key: { id: string; locale: string },
	collection?: string,
): Promise<TranslationRow> {
	const copies = await copiesIn(
		ctx,
		collectionNames(ctx, collection),
		{ ...key, kind: "entry" },
		collection === undefined,
	);
	const source = copies.find(({ entry }) => entry.locale === entry.source_locale)?.entry;
	if (source === undefined) throw new MontiError("NOT_FOUND", "글을 찾을 수 없다");
	if (key.locale === source.locale) throw new MontiError("BAD_REQUEST", "원문 언어에는 번역 상태가 없다");
	const copy = copies.find(({ entry }) => entry.collection === source.collection && entry.locale === key.locale);
	if (copy === undefined) throw new MontiError("NOT_FOUND", "글에 이 언어가 없다");
	return rowOf(source, copy);
}

/** 행에 담긴 기록. 비어 있는 쪽은 아무것도 확인하지 않은 것으로 본다. */
export function seenOf(row: TranslationRow): SeenRecord {
	return { fields: row.translation_seen.fields ?? {}, blocks: row.translation_seen.blocks ?? {} };
}
