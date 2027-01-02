import { type QueryExecutorProvider, sql } from "kysely";
import { mediaIdsOf } from "../rich-text/media-ids";
import { conditionalColumn, conditionalPath } from "./field-address";
import { collectionVersionsTable } from "./revision-storage";

interface MediaSlot {
	path: string;
	column: string;
	many: boolean;
	selector?: { column: string; option: string };
}
interface MediaMeaning {
	body: boolean;
	slots: MediaSlot[];
}
interface EntryMediaTarget {
	collection: string;
	/** null이면 등록 컬렉션 전체. */
	ids: string[] | null;
}
interface Copy {
	entry_id: string;
	locale: string;
	status: string;
	data: Record<string, unknown>;
}
interface Relation {
	entry_id: string;
	locale: string;
	status: string;
	path: string;
	media_id: string;
}
interface EntryUse {
	source_id: string;
	field_path: string;
	media_id: string;
}
interface Projection {
	ids: string[];
	uses: EntryUse[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELD_TYPES = ["text", "number", "boolean", "date", "select", "media", "relation"];

function badMeaning(): Error {
	return new Error("컬렉션 저장 의미를 확인할 수 없어 미디어 사용처를 교정할 수 없다");
}

function objectOf(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw badMeaning();
	return value as Record<string, unknown>;
}

/** 등록된 저장 의미에서 미디어 필드의 물리 자리만 고른다. 잘못된 의미를 추측하지 않는다. */
function valueSlot(value: unknown, path: string, column: string, selector?: MediaSlot["selector"]): MediaSlot[] {
	const field = objectOf(value);
	if (typeof field.type !== "string" || !FIELD_TYPES.includes(field.type)) throw badMeaning();
	if (field.type !== "media") return [];
	if (typeof field.many !== "boolean") throw badMeaning();
	return [{ path, column, many: field.many, selector }];
}

function slotsOfMeaning(fields: Record<string, unknown>): MediaSlot[] {
	return Object.entries(fields).flatMap(([key, value]) => {
		const field = objectOf(value);
		if (field.type !== "conditional") return valueSlot(field, key, key);
		return Object.entries(objectOf(field.options)).flatMap(([option, branch]) =>
			Object.entries(objectOf(branch)).flatMap(([sub, subfield]) =>
				valueSlot(subfield, conditionalPath(key, option, sub), conditionalColumn(key, option, sub), {
					column: key,
					option,
				}),
			),
		);
	});
}

function mediaMeaning(semantic: string): MediaMeaning {
	let value: unknown;
	try {
		value = JSON.parse(semantic);
	} catch {
		throw badMeaning();
	}
	const meaning = objectOf(value);
	if (typeof meaning.body !== "boolean") throw badMeaning();
	return { body: meaning.body, slots: slotsOfMeaning(objectOf(meaning.fields)) };
}

async function currentStorageSchema(db: QueryExecutorProvider): Promise<string> {
	const { rows } = await sql<{ name: string }>`select current_schema() as name`.execute(db);
	return rows[0].name;
}

async function registeredMeaning(db: QueryExecutorProvider, scope: string, collection: string): Promise<MediaMeaning> {
	const { rows } = await sql<{ semantic: string }>`
		select semantic from ${sql.id(scope, collectionVersionsTable)} where collection=${collection}
	`.execute(db);
	if (rows[0] === undefined) throw badMeaning();
	return mediaMeaning(rows[0].semantic);
}

async function targetIds(db: QueryExecutorProvider, scope: string, target: EntryMediaTarget): Promise<string[]> {
	if (target.ids !== null) return [...new Set(target.ids)];
	const { rows } = await sql<{ id: string }>`select id from ${sql.id(scope, target.collection)} order by id`.execute(
		db,
	);
	return rows.map(({ id }) => id);
}

function* batches<T>(values: readonly T[], size: number): Generator<T[]> {
	for (let offset = 0; offset < values.length; offset += size) yield values.slice(offset, offset + size);
}

function copyKey(copy: Pick<Copy, "entry_id" | "locale" | "status">): string {
	return JSON.stringify([copy.entry_id, copy.locale, copy.status]);
}

function relationPaths(relations: Relation[]): Map<string, Map<string, Set<string>>> {
	const copies = new Map<string, Map<string, Set<string>>>();
	for (const relation of relations) {
		const key = copyKey(relation);
		const paths = copies.get(key) ?? new Map<string, Set<string>>();
		const ids = paths.get(relation.path) ?? new Set<string>();
		ids.add(relation.media_id);
		paths.set(relation.path, ids);
		copies.set(key, paths);
	}
	return copies;
}

function addUses(uses: Map<string, EntryUse>, entry: string, path: string, ids: Iterable<unknown>): void {
	for (const value of ids) {
		if (typeof value !== "string" || !UUID.test(value)) continue;
		const media_id = value.toLowerCase();
		const row = { source_id: entry, field_path: path, media_id };
		uses.set(JSON.stringify([entry, path, media_id]), row);
	}
}

function slotRefs(copy: Copy, slot: MediaSlot, paths?: Map<string, Set<string>>): Iterable<unknown> {
	if (slot.selector !== undefined && copy.data[slot.selector.column] !== slot.selector.option) return [];
	return slot.many ? (paths?.get(slot.path) ?? []) : [copy.data[slot.column]];
}

/** 모든 저장 사본(휴지통을 포함)의 같은 글·경로·미디어 참조는 한 번만 기록한다. */
function projectCopies(meaning: MediaMeaning, copies: Copy[], relations: Relation[]): EntryUse[] {
	const paths = relationPaths(relations);
	const uses = new Map<string, EntryUse>();
	for (const copy of copies) {
		const copyPaths = paths.get(copyKey(copy));
		for (const slot of meaning.slots) {
			addUses(uses, copy.entry_id, slot.path, slotRefs(copy, slot, copyPaths));
		}
		if (meaning.body) addUses(uses, copy.entry_id, "body", mediaIdsOf(copy.data.body));
	}
	return [...uses.values()];
}

async function readCopies(
	db: QueryExecutorProvider,
	scope: string,
	collection: string,
	ids: string[],
): Promise<Copy[]> {
	const { rows } = await sql<Copy>`
		select d.entry_id,d.locale,d.status,to_jsonb(d) as data
		from ${sql.id(scope, `${collection}_data`)} d where d.entry_id=any(${ids}::uuid[])
	`.execute(db);
	return rows;
}

async function readRelations(
	db: QueryExecutorProvider,
	scope: string,
	collection: string,
	ids: string[],
): Promise<Relation[]> {
	const { rows } = await sql<Relation>`
		select entry_id,locale,status,path,media_id from ${sql.id(scope, `${collection}_rels`)}
		where entry_id=any(${ids}::uuid[]) and media_id is not null
	`.execute(db);
	return rows;
}

async function projectTarget(db: QueryExecutorProvider, scope: string, target: EntryMediaTarget): Promise<Projection> {
	const ids = await targetIds(db, scope, target);
	const meaning = await registeredMeaning(db, scope, target.collection);
	const uses: EntryUse[] = [];
	if (!meaning.body && meaning.slots.length === 0) return { ids, uses };
	const hasMany = meaning.slots.some(({ many }) => many);
	for (const batch of batches(ids, 512)) {
		const copies = await readCopies(db, scope, target.collection, batch);
		const relations = hasMany ? await readRelations(db, scope, target.collection, batch) : [];
		for (const row of projectCopies(meaning, copies, relations)) uses.push(row);
	}
	return { ids, uses };
}

/** 참조 미디어 전체를 ID 순서로 잠그고 실제로 남은 행만 돌려준다. */
async function lockExistingMedia(
	db: QueryExecutorProvider,
	scope: string,
	projected: Projection[],
): Promise<Set<string>> {
	const ids = new Set<string>();
	for (const { uses } of projected) for (const { media_id } of uses) ids.add(media_id);
	if (ids.size === 0) return new Set();
	const { rows } = await sql<{ id: string }>`
		select id from ${sql.id(scope, "media")} where id=any(${[...ids]}::uuid[]) order by id for key share
	`.execute(db);
	return new Set(rows.map(({ id }) => id));
}

async function insertUses(db: QueryExecutorProvider, scope: string, uses: EntryUse[]): Promise<void> {
	for (const batch of batches(uses, 4096)) {
		const media = batch.map(({ media_id }) => media_id);
		const sources = batch.map(({ source_id }) => source_id);
		const paths = batch.map(({ field_path }) => field_path);
		await sql`
			insert into ${sql.id(scope, "media_uses")}(media_id,source_kind,source_id,field_path)
			select media_id,'entry',source_id,field_path
			from unnest(${media}::uuid[],${sources}::uuid[],${paths}::text[]) as refs(media_id,source_id,field_path)
		`.execute(db);
	}
}

async function replaceProjection(
	db: QueryExecutorProvider,
	scope: string,
	projection: Projection,
	existing: Set<string>,
): Promise<void> {
	for (const batch of batches(projection.ids, 4096)) {
		await sql`delete from ${sql.id(scope, "media_uses")} where source_kind='entry' and source_id=any(${batch}::uuid[])`.execute(
			db,
		);
	}
	await insertUses(
		db,
		scope,
		projection.uses.filter(({ media_id }) => existing.has(media_id)),
	);
}

/** 같은 저장 사본 추출과 교체를 일반 글 쓰기와 기존 사용처 교정이 쓴다. 대상 범위는 호출자가 먼저 잠근다. */
export async function reindexEntryMediaUses(
	db: QueryExecutorProvider,
	targets: readonly EntryMediaTarget[],
): Promise<void> {
	if (targets.length === 0) return;
	const scope = await currentStorageSchema(db);
	const projected: Projection[] = [];
	for (const target of targets) projected.push(await projectTarget(db, scope, target));
	const existing = await lockExistingMedia(db, scope, projected);
	for (const projection of projected) await replaceProjection(db, scope, projection, existing);
}
