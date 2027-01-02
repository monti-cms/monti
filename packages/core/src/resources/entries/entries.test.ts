import { randomUUID } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../__test__/database";
import { createMemoryStorage } from "../../__test__/memory-storage";
import { reviewedPublication } from "../../__test__/publication";
import { gate, holdingAfter, overlap, waitForLockWaits } from "../../__test__/race";
import { between } from "../../__test__/time";
import { migrate } from "../../db/migrate";
import { coreMigrations } from "../../db/migrations";
import type { Database } from "../../db/types";
import { createMonti } from "../../engine/engine";
import type { MontiConfig, Schema } from "../../engine/types";
import { compareEntryVersions } from "../../entry-version";
import { validateDoc } from "../../rich-text/validate-doc";
import { media } from "../media/media";
import { applySchemaUpdate, syncSchemaTables } from "../schema/sync-tables";
import { trash } from "../trash/trash";
import { entries } from "./entries";
import type { FieldWhere } from "./list-input";
import type { Entry } from "./types";

type Row = Record<string, unknown>;

let testDb: TestDatabase;
let db: Kysely<Database>;
/** 컬렉션별 테이블을 이름으로 읽고 쓰는 연결. */
let tables: Kysely<Record<string, Row>>;

const POSTS = "posts";
const PAGES = "pages";
const TOPICS = "topics";
const NOTES = "notes";
const CARDS = "cards";
const SERIES = "series";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PUBLISHED_AT = new Date("2026-11-01T09:00:00.000Z");

const VERSION_PATTERN = /^v1:[1-9][0-9]*:[1-9][0-9]*$/;
function revisionOf(version: string): bigint {
	if (!VERSION_PATTERN.test(version)) throw new Error("버전 형식이 잘못되었다");
	return BigInt(version.split(":")[2]);
}
function laterVersion(next: string, previous: string): boolean {
	if (!VERSION_PATTERN.test(next) || !VERSION_PATTERN.test(previous)) return false;
	const [, a, b] = next.split(":");
	const [, c, d] = previous.split(":");
	return BigInt(a) > BigInt(c) || (a === c && BigInt(b) > BigInt(d));
}
async function storedVersion(collection: string, row: Row | undefined): Promise<string | null> {
	if (row === undefined) return null;
	const registered = await tables
		.selectFrom("__monti_collection_versions")
		.select("epoch")
		.where("collection", "=", collection)
		.executeTakeFirstOrThrow();
	return `v1:${String(registered.epoch)}:${String(row.__monti_revision)}`;
}
function testNextRevision() {
	return sql<string>`nextval(format('%I.%I', current_schema(), '__monti_revision_seq')::regclass)`;
}

/**
 * `posts`는 본문과 모든 필드 종류를 가지고, 조건부 필드의 두 분기에 같은 이름의 하위 미디어 필드(`image`)가 있다.
 * `pages`는 `topic`을 여러 개 고르고, `topics`는 본문이 없다. `notes`는 필수 필드(다건 `select` 포함)와 첫 분기에 필수
 * 하위 필드·관계를 가진 조건부 필드를 가진다. `cards`는 필수 관계와 선택 미디어를 가진다. `series`는 `topics`가 아닌
 * 컬렉션(`pages`)을 가리키는 다건 관계만 가진다.
 */
const SCHEMA: Schema = {
	locales: ["ko", "en"],
	collections: {
		[POSTS]: {
			body: true,
			fields: {
				title: { type: "text", max: 20, required: true },
				views: { type: "number" },
				featured: { type: "boolean" },
				date: { type: "date" },
				category: { type: "select", options: ["news", "tech"] },
				tags: { type: "select", options: ["news", "tech"], many: true },
				cover: { type: "media", many: false },
				gallery: { type: "media", many: true },
				topic: { type: "relation", to: TOPICS, many: false },
				related: { type: "relation", to: TOPICS, many: true },
				layout: {
					type: "conditional",
					options: {
						hero: {
							fields: {
								image: { type: "media" },
								caption: { type: "text" },
								link: { type: "relation", to: TOPICS },
								photos: { type: "media", many: true },
							},
						},
						plain: { fields: { note: { type: "text" }, image: { type: "media" } } },
					},
				},
			},
		},
		[PAGES]: { fields: { topic: { type: "relation", to: TOPICS, many: true } } },
		[TOPICS]: { fields: { name: { type: "text" } } },
		[NOTES]: {
			fields: {
				title: { type: "text", required: true },
				rank: { type: "number", required: true },
				pinned: { type: "boolean", required: true },
				labels: { type: "select", options: ["a", "b"], many: true, required: true },
				kind: {
					type: "conditional",
					options: {
						link: { fields: { url: { type: "text", required: true }, topic: { type: "relation", to: TOPICS } } },
						plain: { fields: { note: { type: "text" } } },
					},
				},
			},
		},
		[CARDS]: {
			fields: {
				topic: { type: "relation", to: TOPICS, required: true },
				cover: { type: "media", required: false },
			},
		},
		[SERIES]: { fields: { pages: { type: "relation", to: PAGES, many: true } } },
	},
};

/** 설정이 기본 블록에 더하는 블록 하나. */
const GALLERY = { type: "gallery", holds: "nothing" } as const;

const CONFIG: MontiConfig = { name: "Monti Blog", dev: false, blocks: [GALLERY] };

/** `validateDoc`을 통과하고 미디어를 참조하지 않는 본문. */
const PLAIN = { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };

/** 문제가 둘인 본문: 갤러리 블록의 `id`가 비어 있고 두 번째 블록의 종류가 등록되지 않았다. */
const BROKEN = {
	blocks: [
		{ id: "", type: "gallery" },
		{ id: "x1", type: "unregistered" },
	],
};

/** 이미지 블록 하나가 `mediaId`를 참조하는 본문. */
function imageDoc(mediaId: string) {
	return { blocks: [{ id: "i1", type: "image", attrs: { mediaId } }] };
}

/** 실행이 거절되면 그 오류 코드, 성공하면 null. */
async function codeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code: string }) => error.code,
	);
}

function montiOf(schema: Schema = SCHEMA) {
	return createMonti(db, { entries }, [], {
		schema,
		config: CONFIG,
		schemaFile: "unused-schema-file",
		configFile: "unused-config-file",
	});
}

/** `posts` 글의 작업본을 읽는 문장(`entries`가 글을 찾을 때 가장 먼저 실행한다). */
const DRAFT_READ = /from "posts" as "e" inner join "posts_data" as "d"/;
const OWNER_READ = /select "id" from "posts".*where "id" =/;
/** 모든 사본의 미디어 사용처를 갱신한 직후 커밋 전의 경합을 만든다. */
const USES_REFRESH = /^\s*insert into (?:"[^"]+"\.)?"media_uses"/i;
/** 폴더 트리 안의 `posts` 글을 읽는 문장(폴더의 휴지통 이동이 함께 보낼 글을 모을 때 실행한다). */
const TREE_ENTRIES_READ = /from "posts" as "item"/;
/** `posts` 작업본의 슬러그가 비어 있는지 확인하는 문장. */
const SLUG_CHECK = /"d"\."slug" = \$/;

/**
 * 휴지통 동작도 쓰는 엔진. `hold`를 주면 SQL이 `pattern`에 맞는 첫 문장을 실행한 직후 `hold`가 끝날 때까지 멈춘다.
 */
function heldMonti(pattern?: RegExp, hold?: () => Promise<void>, schema = SCHEMA) {
	const on = pattern === undefined || hold === undefined ? db : holdingAfter(db, pattern, hold);
	return createMonti(on, { entries, trash }, [], {
		schema,
		config: CONFIG,
		schemaFile: "unused-schema-file",
		configFile: "unused-config-file",
	});
}

/** 실제 DB 세션의 타임존이 달라도 같은 사본을 돌려주는지 확인한다. */
async function readInZones<T>(schema: Schema, read: (monti: ReturnType<typeof montiOf>) => Promise<T>): Promise<T[]> {
	return db.connection().execute(async (connection) => {
		const previous = await sql<{ zone: string }>`select current_setting('TimeZone') as zone`.execute(connection);
		try {
			const results: T[] = [];
			for (const zone of ["Asia/Seoul", "UTC"]) {
				await sql`select set_config('TimeZone', ${zone}, false)`.execute(connection);
				const monti = createMonti(connection, { entries }, [], {
					schema,
					config: CONFIG,
					schemaFile: "unused-schema-file",
					configFile: "unused-config-file",
				});
				results.push(await read(monti));
			}
			return results;
		} finally {
			await sql`select set_config('TimeZone', ${previous.rows[0].zone}, false)`.execute(connection);
		}
	});
}

/** 서울의 옛 초 단위 UTC 오프셋과 다음 현지 연도로 넘어가는 날짜. */
const HISTORICAL = "1900-01-01T00:00:00.123Z";
const YEAR_END = "9999-12-31T23:59:59.999Z";
const FIRST_YEAR = "0001-01-01T00:00:00.123Z";
const POSITIVE_FRACTION = "2026-11-01T00:00:00.123Z";

/** 먼저 읽은 행을 돌려주기 전에 별도 쓰기의 커밋을 기다린 읽기. */
async function readAcrossCommit<T>(read: (hold: () => Promise<void>) => Promise<T>, write: () => Promise<unknown>) {
	const [reader, writer] = await overlap(db, read, write, { commits: true });
	if (writer.code !== null || reader.code !== null || reader.value === undefined) {
		throw new Error(`조회와 별도 커밋이 겹치지 않았다: ${reader.code}, ${writer.code}`);
	}
	return reader.value;
}

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
	await syncSchemaTables(testDb.db, SCHEMA);
	db = testDb.db as Kysely<Database>;
	tables = testDb.db.withTables<Record<string, Row>>();
});

afterEach(async () => {
	await testDb.drop();
});

async function seedMedia(trashed = false): Promise<string> {
	const id = randomUUID();
	await db
		.insertInto("media")
		.values({
			id,
			folder_id: null,
			key: randomUUID(),
			filename: "image.png",
			mime_type: "image/png",
			size: 1024,
			trashed_at: trashed ? new Date() : null,
		})
		.execute();
	return id;
}

async function trashMedia(id: string): Promise<void> {
	await db.updateTable("media").set({ trashed_at: new Date() }).where("id", "=", id).execute();
}

interface FolderSeed {
	scope?: string;
	parent_id?: string | null;
	trashed?: boolean;
}

async function seedFolder(seed: FolderSeed = {}): Promise<string> {
	const id = randomUUID();
	await db
		.insertInto("folders")
		.values({
			id,
			scope: seed.scope ?? POSTS,
			parent_id: seed.parent_id ?? null,
			name: id,
			trashed_at: seed.trashed ? new Date() : null,
		})
		.execute();
	return id;
}

/** `<collection>_rels`의 한 줄: `path`의 `position`번째 대상이 `column` 열의 `id`다. */
interface RelSeed {
	path: string;
	column: string;
	ids: string[];
}

interface CopySeed {
	slug?: string | null;
	columns?: Row;
	rels?: RelSeed[];
	published_at?: Date | null;
	translation_seen?: Row;
}

/** 글 하나의 한 언어·상태 행을 `<collection>_data`에 넣고, 다건 참조를 `<collection>_rels`에 넣는다. */
async function seedCopy(collection: string, entry_id: string, locale: string, status: string, seed: CopySeed = {}) {
	const row = {
		entry_id,
		locale,
		status,
		slug: seed.slug === undefined ? `entry-${randomUUID()}` : seed.slug,
		published_at: seed.published_at === undefined ? (status === "published" ? PUBLISHED_AT : null) : seed.published_at,
		translation_seen: JSON.stringify(seed.translation_seen ?? {}),
		...seed.columns,
	};
	await tables.insertInto(`${collection}_data`).values(row).execute();
	if (status === "published") {
		const draft = await dataRow(collection, entry_id, locale, "draft");
		const live = await dataRow(collection, entry_id, locale, "published");
		if (draft !== undefined && live !== undefined && (draft.updated_at as Date) <= (live.updated_at as Date)) {
			await tables
				.updateTable(`${collection}_data`)
				.set({ __monti_published_from_revision: draft.__monti_revision })
				.where("entry_id", "=", entry_id)
				.where("locale", "=", locale)
				.where("status", "=", "published")
				.execute();
		}
	}
	for (const { path, column, ids } of seed.rels ?? []) {
		for (const [position, id] of ids.entries()) {
			await tables
				.insertInto(`${collection}_rels`)
				.values({ entry_id, locale, status, path, position, [column]: id })
				.execute();
		}
	}
	return row;
}

interface EntrySeed extends CopySeed {
	collection?: string;
	locale?: string;
	folder_id?: string | null;
	trashed?: boolean;
}

/** 글 하나와 원문 언어(따로 주지 않으면 `ko`) 작업본을 넣는다. */
async function seedEntry(seed: EntrySeed = {}) {
	const collection = seed.collection ?? POSTS;
	const row = {
		id: randomUUID(),
		source_locale: seed.locale ?? "ko",
		folder_id: seed.folder_id ?? null,
		trashed_at: seed.trashed ? new Date() : null,
	};
	await tables.insertInto(collection).values(row).execute();
	const draft = await seedCopy(collection, row.id, row.source_locale, "draft", seed);
	return { ...row, collection, slug: draft.slug };
}

async function trashEntry(collection: string, id: string): Promise<void> {
	await tables.updateTable(collection).set({ trashed_at: new Date() }).where("id", "=", id).execute();
}

/** 작업본과 다른 `slug`·제목의 원문 언어 발행본을 가진 `posts` 활성 글. */
async function seedPublishedEntry(seed: EntrySeed = {}) {
	const entry = await seedEntry({ columns: { title: "Draft" }, ...seed });
	const slug = `live-${randomUUID()}`;
	const published = await seedCopy(entry.collection, entry.id, entry.source_locale, "published", {
		slug,
		columns: { title: "Live" },
	});
	return { entry, published: { ...published, slug } };
}

/** `ko`·`en`·`ja` 세 언어를 쓰는 스키마: 세 언어의 발행 상태를 함께 보는 검사만 쓴다. */
const THREE_LOCALES: Schema = { ...SCHEMA, locales: ["ko", "en", "ja"] };

/** 세 언어를 가진 `topics` 글: `ko`는 발행 뒤 그대로, `en`은 발행 뒤 작업본을 고쳤고, `ja`는 발행하지 않았다. */
async function seedThreeStates() {
	const monti = montiOf(THREE_LOCALES);
	const entry = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "three" });
	const en = await monti.entries.addLocale({ id: entry.id, locale: "en" });
	await monti.entries.addLocale({ id: entry.id, locale: "ja" });
	await monti.entries.publish(reviewedPublication(entry));
	await monti.entries.publish(reviewedPublication(en));
	await monti.entries.update({ id: entry.id, locale: "en", fields: { name: "고친 이름" } });
	return { monti, entry };
}

/** 실제 생성과 발행으로 만든 발행된 `topics` 글과, 발행 직후의 작업본. */
async function publishedTopic(name = "이름", slug = "topic") {
	const monti = montiOf();
	const created = await monti.entries.create({ collection: TOPICS, locale: "ko", slug, fields: { name } });
	await monti.entries.publish(reviewedPublication(created));
	return { monti, draft: await monti.entries.get({ id: created.id, draft: true }) };
}

interface UseSeed {
	media_id: string;
	source_kind: string;
	source_id: string;
	field_path: string;
}

async function seedUse(use: UseSeed): Promise<UseSeed> {
	await db.insertInto("media_uses").values(use).execute();
	return use;
}

/** 글의 `cover` 필드가 `media_id`를 참조하는 `media_uses` 행. */
function coverUse(source_id: string, media_id: string): UseSeed {
	return { media_id, source_kind: "entry", source_id, field_path: "cover" };
}

/** `cover`가 `mediaId`를 참조하는 `posts` 글과 그 `media_uses` 행. */
async function seedEntryUsing(mediaId: string, seed: EntrySeed = {}) {
	const entry = await seedEntry({ ...seed, columns: { cover: mediaId, ...seed.columns } });
	const use = await seedUse(coverUse(entry.id, mediaId));
	return { entry, use };
}

async function entryRows(collection: string) {
	return tables.selectFrom(collection).selectAll().execute();
}

async function entryRow(collection: string, id: string) {
	return tables.selectFrom(collection).selectAll().where("id", "=", id).executeTakeFirstOrThrow();
}

/** `<collection>_data`의 행들. `entry_id`를 주면 그 글의 행만 `locale`, `status` 순으로 돌려준다. */
async function dataRows(collection: string, entry_id?: string) {
	let query = tables.selectFrom(`${collection}_data`).selectAll();
	if (entry_id !== undefined) query = query.where("entry_id", "=", entry_id);
	return query.orderBy("entry_id").orderBy("locale").orderBy("status").execute();
}

async function dataRow(collection: string, entry_id: string, locale: string, status: string) {
	return tables
		.selectFrom(`${collection}_data`)
		.selectAll()
		.where("entry_id", "=", entry_id)
		.where("locale", "=", locale)
		.where("status", "=", status)
		.executeTakeFirst();
}

/** 글의 `<collection>_rels` 행들에서 `column` 열을 `id`로 꺼내 언어·상태·경로·순서대로 돌려준다. */
async function relsRows(collection: string, entry_id: string, column: string) {
	const rows = await tables
		.selectFrom(`${collection}_rels`)
		.selectAll()
		.where("entry_id", "=", entry_id)
		.orderBy("locale")
		.orderBy("status")
		.orderBy("path")
		.orderBy("position")
		.execute();
	return rows
		.filter((row) => row[column] !== null)
		.map((row) => ({
			locale: row.locale,
			status: row.status,
			path: row.path,
			position: row.position,
			id: row[column],
		}));
}

/** 직접 DB에 준비한 fixture에서 실제 두 사본의 검토 버전을 읽는다. */
async function reviewedSeed(
	entry: Pick<Entry, "id" | "collection" | "source_locale">,
	locale = entry.source_locale,
	observedLocale = locale,
) {
	const draft = await storedVersion(
		entry.collection,
		await dataRow(entry.collection, entry.id, observedLocale, "draft"),
	);
	const published = await storedVersion(
		entry.collection,
		await dataRow(entry.collection, entry.id, observedLocale, "published"),
	);
	if (draft === null) throw new Error("검토할 작업본이 없다");
	return { id: entry.id, locale, expected_version: draft, expected_published_version: published };
}

async function useRows(source_kind: "entry" | "template", source_id: string) {
	return db
		.selectFrom("media_uses")
		.selectAll()
		.where("source_kind", "=", source_kind)
		.where("source_id", "=", source_id)
		.orderBy("field_path")
		.orderBy("media_id")
		.execute();
}

async function allUseRows() {
	return db.selectFrom("media_uses").selectAll().execute();
}

function idsOf(rows: { id: string }[]): string[] {
	return rows.map((row) => row.id).sort();
}

/** 테이블 행들의 `id`를 정렬해 돌려준다. */
function rowIds(rows: Row[]): string[] {
	return rows.map((row) => String(row.id)).sort();
}

/** 글마다 `id`와 `locale`을 `id` 순으로: 행이 돌아오는 순서에 기대지 않는다. */
function idsAndLocales(rows: { id: string; locale: string }[]) {
	return rows.map(({ id, locale }) => ({ id, locale })).sort((a, b) => a.id.localeCompare(b.id));
}

function sortedIds(ids: string[]): string[] {
	return [...ids].sort();
}

/** 목록 결과의 `id`들(정렬)과 전체 개수. */
function pageOf(output: { items: { id: string }[]; total: number }) {
	return { ids: idsOf(output.items), total: output.total };
}

/** 목록 결과의 `id`들을 돌려받은 순서 그대로. */
function orderOf(output: { items: { id: string }[] }): string[] {
	return output.items.map((item) => item.id);
}

const PRODUCTS = "products";

/**
 * 목록의 검색·필터·정렬을 보는 스키마: `SCHEMA`에 본문 없는 `products`를 더한다. `products`는 글자(`title`, `summary`,
 * `code`), 하나를 고르는 선택지(`category`), 참거짓(`featured`), 여러 개를 고르는 선택지(`tags`)와 관계(`authors`),
 * 숫자(`price`), 날짜(`event_at`), 조건부(`kind`) 필드를 가진다.
 */
const LIST_SCHEMA: Schema = {
	...SCHEMA,
	collections: {
		...SCHEMA.collections,
		[PRODUCTS]: {
			fields: {
				title: { type: "text" },
				summary: { type: "text" },
				code: { type: "text" },
				category: { type: "select", options: ["dev", "design", "news"] },
				featured: { type: "boolean" },
				tags: { type: "select", options: ["news", "dev", "design", "ops"], many: true },
				authors: { type: "relation", to: TOPICS, many: true },
				price: { type: "number" },
				event_at: { type: "date" },
				kind: { type: "conditional", options: { boxed: { fields: { note: { type: "text" } } } } },
			},
		},
	},
};

/** `products` 테이블을 더 만들고 `LIST_SCHEMA`로 도는 엔진. */
async function listMonti() {
	await syncSchemaTables(testDb.db, LIST_SCHEMA);
	return montiOf(LIST_SCHEMA);
}

/** 순서를 정해 둔 시각: `day`일째 자정(UTC). */
function dayOf(day: number): Date {
	return new Date(Date.UTC(2026, 0, day));
}

// ---- 1. 생성 ----

it("ENT-CRT-1 필수 정보만으로 빈 초안 작업본을 만들면 슬러그와 필수 필드를 비워 둔 채 기본값을 채운다", async () => {
	const before = new Date();
	const output = await montiOf().entries.create({ collection: NOTES, locale: "ko" });
	const after = new Date();

	const { version, published_version, ...entry } = output;
	// ENT-CRT-1.1
	expect(entry).toStrictEqual({
		id: expect.stringMatching(UUID),
		collection: NOTES,
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: null,
		fields: {},
		published_at: null,
		published_updated_at: null,
		created_at: expect.any(Date),
		updated_at: expect.any(Date),
		locales: expect.any(Object),
	});
	// ENT-CRT-1.2
	expect(await entryRows(NOTES)).toEqual([{ id: output.id, source_locale: "ko", folder_id: null, trashed_at: null }]);
	// ENT-CRT-1.3
	expect(await dataRows(NOTES)).toMatchObject([
		{ entry_id: output.id, locale: "ko", status: "draft", slug: null, translation_seen: {} },
	]);
	// ENT-CRT-1.4
	expect({
		stamps: [output.created_at, output.updated_at].every(between(before, after)),
		locales: output.locales,
	}).toEqual({ stamps: true, locales: { ko: "draft" } });
	// ENT-CRT-1.5
	expect(version).toMatch(VERSION_PATTERN);
	// ENT-CRT-1.5
	expect(version).toBe(await storedVersion(NOTES, await dataRow(NOTES, output.id, "ko", "draft")));
	// ENT-CRT-1.6
	expect(published_version).toBeNull();
});

it("ENT-CRT-2 지정한 슬러그로 작업본을 만든다", async () => {
	const output = await montiOf().entries.create({ collection: POSTS, locale: "ko", slug: "hello" });

	// ENT-CRT-2.1
	expect(output).toMatchObject({ id: expect.stringMatching(UUID), slug: "hello" });
	// ENT-CRT-2.2
	expect(rowIds(await entryRows(POSTS))).toEqual([output.id]);
	// ENT-CRT-2.3
	expect(await dataRows(POSTS)).toMatchObject([{ entry_id: output.id, status: "draft", slug: "hello" }]);
});

it("ENT-CRT-3 단일 값 필드와 본문, 폴더를 담아 작업본을 저장한다", async () => {
	const folder = await seedFolder();
	const fields = {
		title: "Hello",
		views: 3.5,
		featured: true,
		date: "2026-11-20T01:00:00.000Z",
		category: "news",
		tags: ["news", "tech"],
	};

	const output = await montiOf().entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "hello",
		folder_id: folder,
		fields,
		body: PLAIN,
	});

	// ENT-CRT-3.1
	expect({ folder_id: output.folder_id, slug: output.slug, fields: output.fields, body: output.body }).toEqual({
		folder_id: folder,
		slug: "hello",
		fields,
		body: PLAIN,
	});
	// ENT-CRT-3.2
	expect(await entryRow(POSTS, output.id)).toMatchObject({ id: output.id, folder_id: folder });
	// ENT-CRT-3.3
	expect(await dataRow(POSTS, output.id, "ko", "draft")).toMatchObject({
		slug: "hello",
		body: PLAIN,
		...fields,
		date: new Date(fields.date),
	});
});

it("ENT-CRT-4 단건·다건 미디어와 관계 및 조건부 필드를 데이터 테이블과 연결 테이블에 저장한다", async () => {
	const [cover, first, second, image, photo] = [
		await seedMedia(),
		await seedMedia(),
		await seedMedia(),
		await seedMedia(),
		await seedMedia(),
	];
	const [topic, related1, related2, link] = [
		await seedEntry({ collection: TOPICS }),
		await seedEntry({ collection: TOPICS }),
		await seedEntry({ collection: TOPICS }),
		await seedEntry({ collection: TOPICS }),
	];
	const fields = {
		cover,
		gallery: [second, first],
		topic: topic.id,
		related: [related2.id, related1.id],
		layout: { option: "hero", fields: { image, caption: "Cap", link: link.id, photos: [photo] } },
	};

	const output = await montiOf().entries.create({ collection: POSTS, locale: "ko", fields });

	// ENT-CRT-4.1
	expect(output.fields).toEqual(fields);
	// ENT-CRT-4.2
	expect(await dataRow(POSTS, output.id, "ko", "draft")).toMatchObject({
		cover,
		topic: topic.id,
		layout: "hero",
		layout__hero__image: image,
		layout__hero__caption: "Cap",
		layout__hero__link: link.id,
		layout__plain__note: null,
	});
	// ENT-CRT-4.3
	expect({
		media: await relsRows(POSTS, output.id, "media_id"),
		topics: await relsRows(POSTS, output.id, "topics_id"),
	}).toEqual({
		media: [
			{ locale: "ko", status: "draft", path: "gallery", position: 0, id: second },
			{ locale: "ko", status: "draft", path: "gallery", position: 1, id: first },
			{ locale: "ko", status: "draft", path: "layout.hero.photos", position: 0, id: photo },
		],
		topics: [
			{ locale: "ko", status: "draft", path: "related", position: 0, id: related2.id },
			{ locale: "ko", status: "draft", path: "related", position: 1, id: related1.id },
		],
	});
});

it("ENT-CRT-5 본문·최상위 미디어·조건부 하위 미디어의 참조를 경로별로 한 번씩 사용처에 기록한다", async () => {
	const [first, second, third] = [await seedMedia(), await seedMedia(), await seedMedia()];
	const body = {
		blocks: [
			{ id: "b1", type: "image", attrs: { mediaId: first } },
			{ id: "b2", type: "image", attrs: { mediaId: third } },
		],
	};

	const output = await montiOf().entries.create({
		collection: POSTS,
		locale: "ko",
		fields: {
			gallery: [first, first.toUpperCase()],
			layout: { option: "hero", fields: { image: second } },
		},
		body,
	});

	const expected: UseSeed[] = [
		{ media_id: first, field_path: "body" },
		{ media_id: third, field_path: "body" },
		{ media_id: first, field_path: "gallery" },
		{ media_id: second, field_path: "layout.hero.image" },
	].map((use) => ({ ...use, source_kind: "entry", source_id: output.id }));
	const sorted = (rows: UseSeed[]) =>
		[...rows].sort((a, b) => `${a.field_path}${a.media_id}`.localeCompare(`${b.field_path}${b.media_id}`));
	// ENT-CRT-5.1
	expect(sorted(await useRows("entry", output.id))).toEqual(sorted(expected));
});

it("ENT-CRT-6 스키마에 없는 컬렉션에는 글을 만들 수 없다", async () => {
	// ENT-CRT-6.1
	await expect(montiOf().entries.create({ collection: "constructor", locale: "ko" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
});

it("ENT-CRT-7 스키마에 없는 언어 코드로는 글을 만들 수 없다", async () => {
	// ENT-CRT-7.1
	await expect(montiOf().entries.create({ collection: POSTS, locale: "ja" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-CRT-7.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-8 다른 범위의 폴더에는 글을 넣을 수 없다", async () => {
	const folder = await seedFolder({ scope: "media" });

	// ENT-CRT-8.1
	await expect(montiOf().entries.create({ collection: POSTS, locale: "ko", folder_id: folder })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-CRT-8.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-9 스키마에 정의되지 않은 필드가 들어 있으면 글을 만들 수 없다", async () => {
	// ENT-CRT-9.1
	await expect(
		montiOf().entries.create({ collection: POSTS, locale: "ko", fields: { unknown: "x" } }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-9.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-10 필드의 타입이나 길이 제한에 어긋난 값이면 글을 만들 수 없다", async () => {
	const monti = montiOf();

	const codes = [
		await codeOf(monti.entries.create({ collection: POSTS, locale: "ko", fields: { views: "3" } })),
		await codeOf(monti.entries.create({ collection: POSTS, locale: "ko", fields: { title: "x".repeat(21) } })),
	];

	// ENT-CRT-10.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-CRT-10.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-11 조건부 필드에서 선택한 분기에 없는 하위 필드가 들어 있으면 글을 만들 수 없다", async () => {
	// ENT-CRT-11.1
	await expect(
		montiOf().entries.create({
			collection: POSTS,
			locale: "ko",
			fields: { layout: { option: "hero", fields: { note: "x" } } },
		}),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-11.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-12 본문을 쓰지 않는 컬렉션에는 본문을 넣을 수 없다", async () => {
	// ENT-CRT-12.1
	await expect(
		montiOf().entries.create({ collection: TOPICS, locale: "ko", fields: {}, body: PLAIN }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-12.2
	expect(await entryRows(TOPICS)).toEqual([]);
});

it("ENT-CRT-13 본문 형식이 맞지 않으면 문제 목록을 담아 글 생성을 거절한다", async () => {
	const error = await montiOf()
		.entries.create({ collection: POSTS, locale: "ko", fields: {}, body: BROKEN })
		.catch((caught: unknown) => caught);

	// ENT-CRT-13.1
	expect(error).toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-13.2
	expect(error).toHaveProperty("details", validateDoc(BROKEN, CONFIG));
	// ENT-CRT-13.3
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-14 필드나 본문이 휴지통에 있는 미디어를 참조하면 글을 만들 수 없다", async () => {
	const trashed = await seedMedia(true);

	const codes = [
		await codeOf(montiOf().entries.create({ collection: POSTS, locale: "ko", fields: { cover: trashed } })),
		await codeOf(montiOf().entries.create({ collection: POSTS, locale: "ko", body: imageDoc(trashed) })),
	];

	// ENT-CRT-14.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-CRT-14.2
	expect(await entryRows(POSTS)).toEqual([]);
	// ENT-CRT-14.3
	expect(await allUseRows()).toEqual([]);
});

it("ENT-CRT-15 관계 필드에 대상 컬렉션이 아닌 다른 컬렉션의 글은 연결할 수 없다", async () => {
	const page = await seedEntry({ collection: PAGES });

	// ENT-CRT-15.1
	await expect(
		montiOf().entries.create({ collection: POSTS, locale: "ko", fields: { topic: page.id } }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-15.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-16 슬러그 형식이 맞지 않으면 글을 만들 수 없다", async () => {
	// ENT-CRT-16.1
	await expect(
		montiOf().entries.create({ collection: POSTS, locale: "ko", slug: "hello world" }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-CRT-16.2
	expect(await entryRows(POSTS)).toEqual([]);
});

it("ENT-CRT-17 같은 컬렉션과 언어에 같은 슬러그의 활성 글이 이미 있으면 글을 만들 수 없다", async () => {
	const existing = await seedEntry({ slug: "hello" });

	// ENT-CRT-17.1
	await expect(montiOf().entries.create({ collection: POSTS, locale: "ko", slug: "hello" })).rejects.toMatchObject({
		code: "CONFLICT",
	});
	// ENT-CRT-17.2
	expect(rowIds(await entryRows(POSTS))).toEqual([existing.id]);
});

// ---- 2. 조회 ----

it("ENT-CRT-18 같은 컬렉션과 언어에 같은 슬러그로 글을 동시에 두 번 만들면 한 건만 성공하고 나머지는 거절된다", async () => {
	const input = { collection: POSTS, locale: "ko", slug: "same", fields: { title: "제목" } };

	// 첫 생성이 슬러그가 비어 있음을 확인한 직후 멈춘 동안 두 번째 생성이 시작된다.
	const [first, second] = await overlap(
		db,
		(hold) => heldMonti(SLUG_CHECK, hold).entries.create(input),
		() => montiOf().entries.create(input),
	);
	const same = (await dataRows(POSTS)).filter((row) => row.status === "draft" && row.slug === "same");

	// ENT-CRT-18.1
	expect([first.code, second.code].sort()).toEqual(["CONFLICT", null]);
	// ENT-CRT-18.2
	expect(same.filter((row) => row.locale === "ko")).toHaveLength(1);
});

it("ENT-READ-1 기본 단건 조회는 발행된 글의 원문 언어 발행본을 돌려준다", async () => {
	const { entry, published } = await seedPublishedEntry({ columns: { title: "Draft", updated_at: dayOf(6) } });
	await tables
		.updateTable(`${POSTS}_data`)
		.set({
			date: "1900-01-01T00:00:00.123987Z",
			published_at: "1900-01-01T00:00:00.123987Z",
			created_at: HISTORICAL,
			updated_at: HISTORICAL,
		})
		.where("entry_id", "=", entry.id)
		.where("status", "=", "published")
		.execute();
	const [oldImage, newImage] = [await seedMedia(), await seedMedia()];
	await tables
		.insertInto(`${POSTS}_rels`)
		.values({
			entry_id: entry.id,
			locale: "ko",
			status: "published",
			path: "gallery",
			position: 0,
			media_id: oldImage,
		})
		.execute();
	const live = await dataRow(POSTS, entry.id, "ko", "published");
	const output = await montiOf().entries.get({ id: entry.id });
	const zoned = await readInZones(SCHEMA, (monti) => monti.entries.get({ id: entry.id }));
	const overlapped = await readAcrossCommit(
		(hold) => heldMonti(DRAFT_READ, hold).entries.get({ id: entry.id }),
		() =>
			tables.transaction().execute(async (trx) => {
				await trx
					.updateTable(`${POSTS}_data`)
					.set({ title: "New live", updated_at: dayOf(7), __monti_revision: testNextRevision() })
					.where("entry_id", "=", entry.id)
					.where("locale", "=", "ko")
					.where("status", "=", "published")
					.execute();
				await trx
					.updateTable(`${POSTS}_rels`)
					.set({ media_id: newImage })
					.where("entry_id", "=", entry.id)
					.where("locale", "=", "ko")
					.where("status", "=", "published")
					.execute();
			}),
	);
	const reads = [output, ...zoned, overlapped];
	const identity = { id: entry.id, collection: POSTS, source_locale: "ko", folder_id: null, locale: "ko" };
	// ENT-READ-1.1
	expect(reads).toMatchObject(reads.map(() => identity));
	const copy = {
		slug: published.slug,
		fields: { title: "Live", date: HISTORICAL, gallery: [oldImage] },
		published_at: live?.published_at,
		created_at: live?.created_at,
	};
	// ENT-READ-1.2
	expect(reads).toMatchObject(reads.map(() => copy));
	// ENT-READ-1.3
	expect(reads.map((one) => [one.updated_at, one.published_updated_at])).toEqual(
		reads.map(() => [live?.updated_at, live?.updated_at]),
	);
	const liveVersion = await storedVersion(POSTS, live);
	// ENT-READ-1.4
	expect(reads.map((one) => [one.version, one.published_version])).toEqual(reads.map(() => [liveVersion, liveVersion]));
});

it("ENT-READ-2 컬렉션·언어·발행 슬러그로 발행본을 단건 조회한다", async () => {
	const topic = await seedEntry({ collection: TOPICS, columns: { name: "Draft" } });
	await seedCopy(TOPICS, topic.id, "ko", "published", { slug: "shared", columns: { name: "Live" } });
	// 컬렉션을 보지 않고 찾으면 먼저 나오는 `posts`에 같은 언어·발행 슬러그의 글이 있다.
	const post = await seedEntry({ columns: { title: "Draft" } });
	await seedCopy(POSTS, post.id, "ko", "published", { slug: "shared", columns: { title: "Live" } });

	const output = await montiOf().entries.get({ collection: TOPICS, locale: "ko", slug: "shared" });

	// ENT-READ-2.1
	expect(output).toMatchObject({
		id: topic.id,
		slug: "shared",
		fields: { name: "Live" },
		published_at: PUBLISHED_AT,
	});
});

it("ENT-READ-3 초안 상태로 단건 조회하면 발행본이 있더라도 작업본을 돌려준다", async () => {
	// 사용자가 만든 필드 키는 내부 발행본 조회 별칭과 겹칠 수 없다.
	const schema: Schema = {
		...SCHEMA,
		collections: {
			...SCHEMA.collections,
			[POSTS]: {
				...SCHEMA.collections[POSTS],
				fields: {
					...SCHEMA.collections[POSTS].fields,
					live_at: { type: "text" },
					live_updated_at: { type: "text" },
					version: { type: "text" },
					revision: { type: "text" },
					published_version: { type: "text" },
					timeline: {
						type: "conditional",
						options: {
							historical: {
								fields: {
									since: { type: "date" },
									first: { type: "date" },
									recent: { type: "date" },
									empty: { type: "date" },
								},
							},
							boundary: { fields: { until: { type: "date" } } },
						},
					},
				},
			},
		},
	};
	await syncSchemaTables(testDb.db, schema);
	const [oldImage, newImage] = [await seedMedia(), await seedMedia()];
	const columns = {
		title: "Draft",
		live_at: "사용자 발행일",
		live_updated_at: "사용자 수정일",
		version: "사용자 버전",
		revision: "사용자 revision",
		published_version: "사용자 발행 버전",
	};
	const fields = {
		...columns,
		gallery: [oldImage],
		date: YEAR_END,
		timeline: { option: "historical", fields: { since: HISTORICAL, first: FIRST_YEAR, recent: POSITIVE_FRACTION } },
	};
	const { entry } = await seedPublishedEntry({
		columns: {
			...columns,
			date: YEAR_END,
			timeline: "historical",
			timeline__historical__since: "1900-01-01T00:00:00.123987Z",
			timeline__historical__first: FIRST_YEAR,
			timeline__historical__recent: "2026-11-01T00:00:00.123987Z",
			updated_at: YEAR_END,
			created_at: HISTORICAL,
		},
		rels: galleryOf(oldImage),
	});
	await tables
		.updateTable(`${POSTS}_data`)
		.set({ published_at: YEAR_END, updated_at: HISTORICAL })
		.where("entry_id", "=", entry.id)
		.where("status", "=", "published")
		.execute();
	const draft = await dataRow(POSTS, entry.id, "ko", "draft");
	const published = await dataRow(POSTS, entry.id, "ko", "published");

	const output = await montiOf(schema).entries.get({ id: entry.id, draft: true });
	const zoned = await readInZones(schema, (monti) => monti.entries.get({ id: entry.id, draft: true }));
	const overlapped = await readAcrossCommit(
		(hold) => heldMonti(DRAFT_READ, hold, schema).transaction((tx) => tx.entries.get({ id: entry.id, draft: true })),
		() =>
			tables.transaction().execute(async (trx) => {
				await trx
					.updateTable(`${POSTS}_data`)
					.set({ title: "New draft", updated_at: dayOf(7), __monti_revision: testNextRevision() })
					.where("entry_id", "=", entry.id)
					.where("locale", "=", "ko")
					.where("status", "=", "draft")
					.execute();
				await trx
					.updateTable(`${POSTS}_rels`)
					.set({ media_id: newImage })
					.where("entry_id", "=", entry.id)
					.where("locale", "=", "ko")
					.where("status", "=", "draft")
					.execute();
			}),
	);

	const reads = [output, ...zoned, overlapped];
	// ENT-READ-3.1
	expect(reads.map(({ slug, fields, created_at }) => ({ slug, fields, created_at }))).toEqual(
		reads.map(() => ({ slug: entry.slug, fields, created_at: draft?.created_at })),
	);
	// ENT-READ-3.2
	expect(reads.map((one) => one.published_at)).toEqual(reads.map(() => published?.published_at));
	// ENT-READ-3.3
	expect(reads.map((one) => [one.updated_at, one.published_updated_at])).toEqual(
		reads.map(() => [draft?.updated_at, published?.updated_at]),
	);
	const draftVersion = await storedVersion(POSTS, draft);
	const liveVersion = await storedVersion(POSTS, published);
	// ENT-READ-3.4
	expect(reads.map((one) => [one.version, one.published_version])).toEqual(
		reads.map(() => [draftVersion, liveVersion]),
	);
});

it("ENT-READ-4 아직 발행하지 않은 글은 기본 발행본 조회에서 찾을 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-READ-4.1
	await expect(montiOf().entries.get({ id: entry.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

it("ENT-READ-5 휴지통에 있는 글은 초안 상태로도 조회할 수 없다", async () => {
	const { entry } = await seedPublishedEntry({ trashed: true });

	// ENT-READ-5.1
	await expect(montiOf().entries.get({ id: entry.id, draft: true })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
});

it("ENT-READ-6 조건 없이 목록을 조회하면 활성 글의 발행된 원문 언어만 돌려준다", async () => {
	const { entry: both, published } = await seedPublishedEntry();
	await seedCopy(POSTS, both.id, "en", "draft");
	await seedCopy(POSTS, both.id, "en", "published");
	const onlyEn = await seedEntry();
	await seedCopy(POSTS, onlyEn.id, "en", "draft");
	await seedCopy(POSTS, onlyEn.id, "en", "published");
	await seedPublishedEntry({ trashed: true });

	await tables
		.updateTable(`${POSTS}_data`)
		.set({ date: YEAR_END, published_at: HISTORICAL, updated_at: YEAR_END, created_at: HISTORICAL })
		.where("entry_id", "=", both.id)
		.where("locale", "=", "ko")
		.where("status", "=", "published")
		.execute();
	const live = await dataRow(POSTS, both.id, "ko", "published");
	const output = await montiOf().entries.list();
	const zoned = await readInZones(SCHEMA, (monti) => monti.entries.list());
	const reads = [output, ...zoned];

	const items = reads.map((one) => one.items[0]);

	// ENT-READ-6.1
	expect(reads.map((one) => ({ entries: idsAndLocales(one.items), total: one.total }))).toEqual(
		reads.map(() => ({ entries: [{ id: both.id, locale: "ko" }], total: 1 })),
	);
	// ENT-READ-6.2
	expect(
		items.map(({ slug, fields, published_at, created_at }) => ({ slug, fields, published_at, created_at })),
	).toEqual(
		items.map(() => ({
			slug: published.slug,
			fields: { title: "Live", date: YEAR_END },
			published_at: live?.published_at,
			created_at: live?.created_at,
		})),
	);
	// ENT-READ-6.3
	expect(items.map((item) => item.published_updated_at)).toEqual(items.map(() => live?.updated_at));
	const version = await storedVersion(POSTS, live);
	// ENT-READ-6.4
	expect(items.map((item) => [item.version, item.published_version])).toEqual(items.map(() => [version, version]));
});

/** `gallery` 필드가 미디어 `id` 하나를 담는 `<collection>_rels` 행. */
function galleryOf(id: string): RelSeed[] {
	return [{ path: "gallery", column: "media_id", ids: [id] }];
}

it("ENT-READ-7 초안 상태로 목록을 조회하면 모든 활성 글의 원문 언어 작업본을 최근 수정순으로 돌려준다", async () => {
	const [draftImage, liveImage, onlyDraftImage] = [await seedMedia(), await seedMedia(), await seedMedia()];
	const publishedEntry = await seedEntry({
		columns: { title: "Draft", date: HISTORICAL, updated_at: HISTORICAL },
		rels: galleryOf(draftImage),
	});
	await seedCopy(POSTS, publishedEntry.id, "ko", "published", {
		columns: { title: "Live", published_at: HISTORICAL, updated_at: HISTORICAL },
		rels: galleryOf(liveImage),
	});
	const unpublished = await seedEntry({
		columns: { title: "Only draft", date: YEAR_END, updated_at: YEAR_END },
		rels: galleryOf(onlyDraftImage),
	});
	await seedPublishedEntry({ trashed: true });

	const output = await montiOf().entries.list({ draft: true });
	const zoned = await readInZones(SCHEMA, (monti) => monti.entries.list({ draft: true }));
	const reads = [output, ...zoned];
	const overlapped = await readAcrossCommit(
		(hold) => heldMonti(/"matched" as/i, hold).transaction((tx) => tx.entries.list({ draft: true })),
		() => heldMonti().trash.move({ id: unpublished.id }),
	);
	const byId = reads.map((one) => new Map(one.items.map((entry) => [entry.id, entry])));
	const expected = {
		entries: [
			{ id: publishedEntry.id, fields: { title: "Draft", date: HISTORICAL, gallery: [draftImage] } },
			{ id: unpublished.id, fields: { title: "Only draft", date: YEAR_END, gallery: [onlyDraftImage] } },
		].sort((a, b) => a.id.localeCompare(b.id)),
		total: 2,
	};

	// ENT-READ-7.1
	expect(
		[...reads, overlapped].map((one) => ({
			entries: one.items.map(({ id, fields }) => ({ id, fields })).sort((a, b) => a.id.localeCompare(b.id)),
			total: one.total,
		})),
	).toEqual([...reads, overlapped].map(() => expected));
	// ENT-READ-7.2
	expect(byId.map((items) => items.get(publishedEntry.id)?.published_at)).toEqual(
		reads.map(() => new Date(HISTORICAL)),
	);
	// ENT-READ-7.3
	expect(byId.map((items) => items.get(unpublished.id)?.published_at)).toEqual(reads.map(() => null));
	// ENT-READ-7.4
	expect(reads.map(orderOf)).toEqual(reads.map(() => [unpublished.id, publishedEntry.id]));
	// ENT-READ-7.5
	expect(
		byId.map((items) => [items.get(publishedEntry.id)?.updated_at, items.get(unpublished.id)?.updated_at]),
	).toEqual(reads.map(() => [new Date(HISTORICAL), new Date(YEAR_END)]));
	// ENT-READ-7.6
	expect(
		byId.map((items) => [
			items.get(publishedEntry.id)?.published_updated_at,
			items.get(unpublished.id)?.published_updated_at,
		]),
	).toEqual(reads.map(() => [new Date(HISTORICAL), null]));
	const allReads = [...reads, overlapped];
	const drafts = [
		await storedVersion(POSTS, await dataRow(POSTS, unpublished.id, "ko", "draft")),
		await storedVersion(POSTS, await dataRow(POSTS, publishedEntry.id, "ko", "draft")),
	];
	const liveVersion = await storedVersion(POSTS, await dataRow(POSTS, publishedEntry.id, "ko", "published"));
	// ENT-READ-7.7
	expect(allReads.map((one) => one.items.map((item) => item.version))).toEqual(allReads.map(() => drafts));
	// ENT-READ-7.8
	expect(allReads.map((one) => one.items.map((item) => item.published_version))).toEqual(
		allReads.map(() => [null, liveVersion]),
	);
});

it("ENT-READ-8 컬렉션·언어·폴더를 지정하면 모두 일치하는 해당 폴더 직속 글만 돌려준다", async () => {
	const folder = await seedFolder();
	const child = await seedFolder({ parent_id: folder });
	const direct = await seedEntry({ folder_id: folder });
	await seedEntry({ folder_id: child });
	await seedEntry({ folder_id: null });
	await seedEntry({ folder_id: folder, locale: "en" });
	await seedEntry({ collection: PAGES, folder_id: folder });

	const output = await montiOf().entries.list({ collection: POSTS, locale: "ko", folder_id: folder, draft: true });

	// ENT-READ-8.1
	expect(pageOf(output)).toEqual({ ids: [direct.id], total: 1 });
});

it("ENT-READ-9 폴더를 비워 목록을 조회하면 루트 글만 돌려준다", async () => {
	const root = await seedEntry({ folder_id: null });
	await seedEntry({ folder_id: await seedFolder() });

	const output = await montiOf().entries.list({ folder_id: null, draft: true });

	// ENT-READ-9.1
	expect(pageOf(output)).toEqual({ ids: [root.id], total: 1 });
});

it("ENT-READ-10 역방향 관계 조건으로 목록을 조회하면 해당 대상을 참조하는 글만 돌려준다", async () => {
	const target = await seedEntry({ collection: TOPICS });
	const other = await seedEntry({ collection: TOPICS });
	const post = await seedEntry({ columns: { topic: target.id } });
	await seedCopy(POSTS, post.id, "ko", "published", { columns: { topic: target.id } });
	const page = await seedEntry({ collection: PAGES, rels: [{ path: "topic", column: "topics_id", ids: [target.id] }] });
	await seedCopy(PAGES, page.id, "ko", "published", {
		rels: [{ path: "topic", column: "topics_id", ids: [other.id, target.id] }],
	});
	const draftOnly = await seedEntry({ columns: { topic: target.id } });
	await seedCopy(POSTS, draftOnly.id, "ko", "published", { columns: { topic: other.id } });

	const output = await montiOf().entries.list({ relation: { field: "topic", id: target.id } });

	// ENT-READ-10.1
	expect(pageOf(output)).toEqual({ ids: sortedIds([post.id, page.id]), total: 2 });
});

it("ENT-READ-11 비원문 언어를 지정해 단건 조회하면 해당 언어의 발행본을 돌려준다", async () => {
	const [koLive, enDraft, enLive] = [await seedMedia(), await seedMedia(), await seedMedia()];
	const entry = await seedEntry({ columns: { title: "Draft" } });
	await seedCopy(POSTS, entry.id, "ko", "published", { columns: { title: "Live" }, rels: galleryOf(koLive) });
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { title: "En draft" }, rels: galleryOf(enDraft) });
	const en = await seedCopy(POSTS, entry.id, "en", "published", {
		columns: { title: "En live" },
		rels: galleryOf(enLive),
		published_at: new Date("2026-11-05T00:00:00.000Z"),
	});

	const output = await montiOf().entries.get({ id: entry.id, locale: "en" });

	// ENT-READ-11.1
	expect(output).toMatchObject({ id: entry.id, locale: "en", source_locale: "ko" });
	// ENT-READ-11.2
	expect(output).toMatchObject({
		slug: en.slug,
		fields: { title: "En live", gallery: [enLive] },
		published_at: en.published_at,
	});
});

it("ENT-READ-12 글에 없는 언어를 지정하면 조회할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-READ-12.1
	await expect(montiOf().entries.get({ id: entry.id, locale: "en", draft: true })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
});

it("ENT-READ-13 언어를 생략해 목록을 조회하면 번역 언어가 있어도 글마다 원문 언어 한 행씩만 돌려준다", async () => {
	const ko = await seedEntry();
	await seedCopy(POSTS, ko.id, "en", "draft");
	const en = await seedEntry({ locale: "en" });

	const output = await montiOf().entries.list({ draft: true });

	// ENT-READ-13.1
	expect({ entries: idsAndLocales(output.items), total: output.total }).toEqual({
		entries: idsAndLocales([
			{ id: ko.id, locale: "ko" },
			{ id: en.id, locale: "en" },
		]),
		total: 2,
	});
});

it("ENT-READ-14 발행본 조회에서는 휴지통에 들어간 미디어나 글을 가리키는 참조가 빠진다", async () => {
	const media = await seedMedia();
	const first = await seedEntry({ collection: TOPICS });
	const second = await seedEntry({ collection: TOPICS });
	const references = {
		columns: { cover: media },
		rels: [{ path: "related", column: "topics_id", ids: [first.id, second.id] }],
	};
	const entry = await seedEntry(references);
	await seedCopy(POSTS, entry.id, "ko", "published", references);
	await trashMedia(media);
	await trashEntry(TOPICS, first.id);

	const output = await montiOf().entries.get({ id: entry.id });

	// ENT-READ-14.1
	expect(output.fields).toStrictEqual({ related: [second.id] });
});

it("ENT-READ-15 초안 조회에서는 휴지통에 들어간 미디어나 글을 가리키는 참조도 그대로 보인다", async () => {
	const media = await seedMedia();
	const first = await seedEntry({ collection: TOPICS });
	const second = await seedEntry({ collection: TOPICS });
	const entry = await seedEntry({
		columns: { cover: media },
		rels: [{ path: "related", column: "topics_id", ids: [first.id, second.id] }],
	});
	await trashMedia(media);
	await trashEntry(TOPICS, first.id);

	const output = await montiOf().entries.get({ id: entry.id, draft: true });

	// ENT-READ-15.1
	expect(output.fields).toEqual({ cover: media, related: [first.id, second.id] });
});

it("ENT-READ-16 스키마에 없는 컬렉션으로는 글을 조회할 수 없다", async () => {
	const monti = montiOf({ locales: SCHEMA.locales, collections: { [POSTS]: SCHEMA.collections[POSTS] } });

	const codes = [
		await codeOf(monti.entries.get({ collection: "unknown", locale: "ko", slug: "hello" })),
		await codeOf(monti.entries.list({ collection: "unknown" })),
	];

	// ENT-READ-16.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});

// ---- 3. 수정 ----

it("ENT-READ-17 초안 단건 조회에서 글의 모든 언어 발행 상태(초안·발행됨·바뀜)를 한 번에 돌려준다", async () => {
	const { monti, entry } = await seedThreeStates();

	await tables
		.updateTable(`${TOPICS}_data`)
		.set({ updated_at: HISTORICAL })
		.where("entry_id", "=", entry.id)
		.where("locale", "in", ["ko", "en"])
		.execute();
	await tables
		.updateTable(`${TOPICS}_data`)
		.set({ updated_at: "1900-01-01T00:00:00.124Z" })
		.where("entry_id", "=", entry.id)
		.where("locale", "=", "en")
		.where("status", "=", "draft")
		.execute();
	const zoned = await readInZones(THREE_LOCALES, (monti) => monti.entries.get({ id: entry.id, draft: true }));
	const output = await monti.entries.get({ id: entry.id, draft: true });
	const ja = await monti.entries.get({ id: entry.id, locale: "ja", draft: true });
	const overlapped = await readAcrossCommit(
		(hold) =>
			heldMonti(/from "topics" as "e" inner join "topics_data" as "d"/, hold, THREE_LOCALES).entries.get({
				id: entry.id,
				draft: true,
			}),
		() => monti.entries.publish(reviewedPublication(ja)),
	);
	const expected = { ko: "published", en: "changed", ja: "draft" };

	const reads = [output, ...zoned, overlapped];
	// ENT-READ-17.1
	expect(reads.map((one) => one.locales)).toEqual(reads.map(() => expected));
});

it("ENT-READ-26 초안 목록 조회에서도 각 글의 모든 언어 발행 상태를 한 번에 돌려준다", async () => {
	const { monti, entry } = await seedThreeStates();
	// 다른 글의 언어가 섞이지 않는지 보려고 한 언어만 가진 글을 하나 더 둔다.
	const other = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "other" });

	const output = await monti.entries.list({ draft: true });
	const localesOf = (id: string) => output.items.find((item) => item.id === id)?.locales;

	// ENT-READ-26.1
	expect([localesOf(entry.id), localesOf(other.id)]).toEqual([
		{ ko: "published", en: "changed", ja: "draft" },
		{ ko: "draft" },
	]);
});

it("ENT-READ-18 발행 상태 조건으로 해당 언어 행이 초안·발행됨·바뀜인 글만 골라 돌려준다", async () => {
	const monti = montiOf();
	const unpublished = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "draft" });
	const kept = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "kept" });
	await monti.entries.publish(reviewedPublication(kept));
	await monti.entries.addLocale({ id: kept.id, locale: "en" });
	const changed = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "changed" });
	await monti.entries.publish(reviewedPublication(changed));
	await monti.entries.update({ id: changed.id, fields: { name: "고침" } });

	const output = await monti.entries.list({ collection: TOPICS, draft: true, publication: ["draft", "changed"] });

	// ENT-READ-18.1
	expect(idsOf(output.items)).toEqual(sortedIds([unpublished.id, changed.id]));
	// ENT-READ-18.2
	expect(output.total).toBe(2);
});

/** 자식 블록 안에 서식이 나뉜 두 글자 조각(`"안녕"` + `"하세요"`)으로 된 문단 하나가 있다. */
const SPLIT_GREETING = {
	blocks: [
		{
			id: "q1",
			type: "quote",
			children: [
				{
					id: "q2",
					type: "quote",
					children: [
						{
							id: "p1",
							type: "paragraph",
							content: [
								{ type: "text", text: "안녕", marks: [{ type: "bold" }] },
								{ type: "text", text: "하세요" },
							],
						},
					],
				},
			],
		},
	],
};

/** 검색어가 메타데이터와 서로 다른 블록에만 나뉘어 있어도 맞는 본문으로 세지 않는다. */
const NONMATCHING_GREETING = {
	blocks: [
		{
			id: "g1",
			type: "gallery",
			attrs: {
				children: [{ type: "paragraph", content: [{ type: "text", text: "안녕하세요 paragraph" }] }],
			},
		},
		{ id: "p2", type: "paragraph", content: [{ type: "text", text: "안녕" }] },
		{ id: "p3", type: "paragraph", content: [{ type: "text", text: "하세요" }] },
		{ id: "q3", type: "quote", children: [] },
	],
};

it("ENT-READ-19 검색어를 주면 슬러그·텍스트 필드·본문 글자에서 대소문자 구분 없이 찾고 특수 기호와 블록 구조 이름을 오인하지 않는다", async () => {
	const intro = await seedEntry({ slug: "intro-guide", columns: { title: "100% 할인" } });
	await seedEntry({ columns: { title: "1000 할인" } });
	const monti = await seedEntry({ columns: { title: "Monti CMS" } });
	const special = await seedEntry({ columns: { layout: "plain", layout__plain__note: "Special" } });
	const greeting = await seedEntry({ columns: { body: JSON.stringify(SPLIT_GREETING) } });
	await seedEntry({ columns: { body: JSON.stringify(NONMATCHING_GREETING) } });
	const search = (text: string) => montiOf().entries.list({ draft: true, search: text });

	const [percent, slug, name, note, body, structure] = [
		await search("100%"),
		await search("intro"),
		await search("monti"),
		await search("special"),
		await search("안녕하세요"),
		await search("paragraph"),
	];

	// ENT-READ-19.1
	expect([pageOf(percent), pageOf(slug)]).toEqual([
		{ ids: [intro.id], total: 1 },
		{ ids: [intro.id], total: 1 },
	]);
	// ENT-READ-19.2
	expect(pageOf(name)).toEqual({ ids: [monti.id], total: 1 });
	// ENT-READ-19.3
	expect(pageOf(note)).toEqual({ ids: [special.id], total: 1 });
	// ENT-READ-19.4
	expect(pageOf(body)).toEqual({ ids: [greeting.id], total: 1 });
	// ENT-READ-19.5
	expect(pageOf(structure)).toEqual({ ids: [], total: 0 });
});

/** 문단 하나에 `text`만 든 본문. */
function paragraphOf(text: string) {
	return { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text }] }] };
}

it("ENT-READ-20 검색 대상을 지정하면 고른 위치에서만 찾는다", async () => {
	await seedEntry({ slug: "alpha", columns: { title: "제목" } });
	const title = await seedEntry({ columns: { title: "alpha" } });
	const body = await seedEntry({ columns: { title: "제목", body: JSON.stringify(paragraphOf("alpha")) } });

	const output = await montiOf().entries.list({
		collection: POSTS,
		draft: true,
		search: "alpha",
		search_in: ["title", "body"],
	});

	// ENT-READ-20.1
	expect(idsOf(output.items)).toEqual(sortedIds([title.id, body.id]));
	// ENT-READ-20.2
	expect(output.total).toBe(2);
});

it("ENT-READ-21 단건 필드의 값 일치와 여러 값 포함 조건으로 글을 걸러 돌려준다", async () => {
	const monti = await listMonti();
	const first = await seedEntry({ collection: PRODUCTS, columns: { category: "dev", featured: true, code: "2024" } });
	const second = await seedEntry({
		collection: PRODUCTS,
		columns: { category: "design", featured: false, code: "2025" },
	});
	await seedEntry({ collection: PRODUCTS, columns: { category: "news", featured: false, code: "2026" } });
	const where = (condition: Record<string, FieldWhere>) =>
		monti.entries.list({ collection: PRODUCTS, draft: true, where: condition });

	const [featured, category, code] = [
		await where({ featured: { eq: true } }),
		await where({ category: { in: ["dev", "design"] } }),
		await where({ code: { eq: 2024 } }),
	];

	// ENT-READ-21.1
	expect(pageOf(featured)).toEqual({ ids: [first.id], total: 1 });
	// ENT-READ-21.2
	expect(pageOf(category)).toEqual({ ids: sortedIds([first.id, second.id]), total: 2 });
	// ENT-READ-21.3
	expect(pageOf(code)).toEqual({ ids: [first.id], total: 1 });
});

/** `products`의 `authors` 필드가 `ids`를 가리키는 `<collection>_rels` 행들. */
function authorsOf(ids: string[]): RelSeed[] {
	return [{ path: "authors", column: "topics_id", ids }];
}

it("ENT-READ-27 여러 값을 고르는 필드에서 포함 조건은 지정한 값 중 하나라도 들어 있는 글을 돌려준다", async () => {
	const monti = await listMonti();
	const [authorA, authorB] = [await seedEntry({ collection: TOPICS }), await seedEntry({ collection: TOPICS })];
	const first = await seedEntry({
		collection: PRODUCTS,
		columns: { tags: ["news", "dev"] },
		rels: authorsOf([authorA.id]),
	});
	await seedEntry({ collection: PRODUCTS, columns: { tags: ["design"] }, rels: authorsOf([authorB.id]) });
	const where = (condition: Record<string, FieldWhere>) =>
		monti.entries.list({ collection: PRODUCTS, draft: true, where: condition });

	const [tags, authors] = [
		await where({ tags: { in: ["news", "ops"] } }),
		await where({ authors: { in: [authorA.id] } }),
	];

	// ENT-READ-27.1
	expect(pageOf(tags)).toEqual({ ids: [first.id], total: 1 });
	// ENT-READ-27.2
	expect(pageOf(authors)).toEqual({ ids: [first.id], total: 1 });
});

it("ENT-READ-28 비어 있음 조건으로 값이 없는 글이나 값이 채워진 글만 골라 돌려준다", async () => {
	const monti = await listMonti();
	const authorA = await seedEntry({ collection: TOPICS });
	const unset = await seedEntry({ collection: PRODUCTS });
	const blank = await seedEntry({ collection: PRODUCTS, columns: { summary: "" } });
	const filled = await seedEntry({ collection: PRODUCTS, columns: { summary: "요약" }, rels: authorsOf([authorA.id]) });
	const where = (condition: Record<string, FieldWhere>) =>
		monti.entries.list({ collection: PRODUCTS, draft: true, where: condition });

	const [emptySummary, filledSummary, emptyAuthors] = [
		await where({ summary: { empty: true } }),
		await where({ summary: { empty: false } }),
		await where({ authors: { empty: true } }),
	];

	// ENT-READ-28.1
	expect(pageOf(emptySummary)).toEqual({ ids: sortedIds([unset.id, blank.id]), total: 2 });
	// ENT-READ-28.2
	expect(pageOf(filledSummary)).toEqual({ ids: [filled.id], total: 1 });
	// ENT-READ-28.3
	expect(pageOf(emptyAuthors)).toEqual({ ids: sortedIds([unset.id, blank.id]), total: 2 });
});

it("ENT-READ-22 날짜나 숫자 범위 조건으로 경계값을 포함한 구간 안의 글만 골라 돌려준다", async () => {
	const monti = await listMonti();
	const seedProduct = (event_at: string, price: number, day: number) =>
		seedEntry({ collection: PRODUCTS, columns: { event_at, price, created_at: dayOf(day), updated_at: dayOf(day) } });
	const first = await seedProduct("2026-01-01T00:00:00.000Z", 10, 1);
	const second = await seedProduct("2026-06-01T00:00:00.000Z", 20, 2);
	const third = await seedProduct("2026-12-01T00:00:00.000Z", 30, 3);
	const where = (condition: Record<string, FieldWhere>) =>
		monti.entries.list({ collection: PRODUCTS, draft: true, where: condition });

	const [events, prices, updated] = [
		await where({ event_at: { from: "2026-01-01T00:00:00.000Z", to: "2026-06-01T00:00:00.000Z" } }),
		await where({ price: { from: 20, to: 30 } }),
		await where({ updated_at: { from: dayOf(2).toISOString() } }),
	];

	// ENT-READ-22.1
	expect(pageOf(events)).toEqual({ ids: sortedIds([first.id, second.id]), total: 2 });
	// ENT-READ-22.2
	expect(pageOf(prices)).toEqual({ ids: sortedIds([second.id, third.id]), total: 2 });
	// ENT-READ-22.3
	expect(pageOf(updated)).toEqual({ ids: sortedIds([second.id, third.id]), total: 2 });
});

it("ENT-READ-23 슬러그나 컬렉션 필드로 정렬할 때 빈 값은 내림차순에서도 마지막에 오고 지정한 개수만큼 잘라 전체 개수와 함께 돌려준다", async () => {
	const monti = await listMonti();
	const a = await seedEntry({ collection: PRODUCTS, slug: "a", columns: { title: "Alpha" } });
	const b = await seedEntry({ collection: PRODUCTS, slug: "b", columns: { title: "Beta" } });
	const none = await seedEntry({ collection: PRODUCTS, slug: null, columns: { title: "Gamma" } });

	const bySlug = await monti.entries.list({ collection: PRODUCTS, draft: true, sort: "slug", order: "desc" });
	const byTitle = await monti.entries.list({
		collection: PRODUCTS,
		draft: true,
		sort: "title",
		order: "asc",
		limit: 2,
		offset: 1,
	});

	// ENT-READ-23.1
	expect(orderOf(bySlug)).toEqual([b.id, a.id, none.id]);
	// ENT-READ-23.2
	expect({ ids: orderOf(byTitle), total: byTitle.total }).toEqual({ ids: [b.id, none.id], total: 3 });
});

it("ENT-READ-29 컬렉션을 생략하고 목록을 조회해도 모든 컬렉션의 글을 하나의 순서로 정렬해 페이지로 나눈다", async () => {
	await seedEntry({ collection: POSTS, columns: { updated_at: dayOf(1) } });
	const second = await seedEntry({ collection: PAGES, columns: { updated_at: dayOf(2) } });
	const third = await seedEntry({ collection: POSTS, columns: { updated_at: dayOf(3) } });
	await seedEntry({ collection: PAGES, columns: { updated_at: dayOf(4) } });

	const output = await montiOf().entries.list({
		draft: true,
		sort: "updated_at",
		order: "desc",
		limit: 2,
		offset: 1,
	});

	// ENT-READ-29.1
	expect(orderOf(output)).toEqual([third.id, second.id]);
	// ENT-READ-29.2
	expect(output.total).toBe(4);
});

/** 목록에 담긴 글의 `id`·읽힌 언어·`title`과 `locales`에 `en`이 있는지를 `id` 순으로. */
function fallbackRows(items: Entry[]) {
	return items
		.map((entry) => ({ id: entry.id, locale: entry.locale, title: entry.fields.title, en: "en" in entry.locales }))
		.sort((a, b) => a.id.localeCompare(b.id));
}

it("ENT-READ-31 원문 대체 옵션으로 특정 언어 목록을 조회하면 번역본이 없는 글도 원문으로 함께 돌려주고 선택된 행 기준으로 검색·필터·정렬한다", async () => {
	const monti = montiOf();
	const a = await monti.entries.create({ collection: POSTS, locale: "ko", fields: { title: "한국어 A" } });
	await monti.entries.addLocale({ id: a.id, locale: "en", fields: { title: "Alpha EN" } });
	const b = await monti.entries.create({ collection: POSTS, locale: "ko", fields: { title: "Beta 원문" } });
	await seedCopy(POSTS, a.id, "ko", "published", {
		columns: { title: "한국어 A 공개", updated_at: dayOf(1) },
		published_at: dayOf(2),
	});
	await seedCopy(POSTS, a.id, "en", "published", {
		columns: { title: "Alpha EN 공개", updated_at: dayOf(3) },
		published_at: dayOf(4),
	});
	for (const [locale, date] of [
		["ko", dayOf(5)],
		["en", dayOf(6)],
	] as const) {
		await tables
			.updateTable(`${POSTS}_data`)
			.set({ updated_at: date })
			.where("entry_id", "=", a.id)
			.where("locale", "=", locale)
			.where("status", "=", "draft")
			.execute();
	}
	const list = (input: { sort?: string; order?: "asc"; search?: string }) =>
		monti.entries.list({ collection: POSTS, locale: "en", draft: true, fallback: true, ...input });

	const all = await list({});
	const sorted = await list({ sort: "title", order: "asc" });
	const searched = [await list({ search: "Beta 원문" }), await list({ search: "한국어 A" })];

	// ENT-READ-31.1
	expect({ items: fallbackRows(all.items), total: all.total }).toEqual({
		items: fallbackRows([
			{ ...a, locale: "en", fields: { title: "Alpha EN" }, locales: { ko: "draft", en: "draft" } },
			{ ...b, locale: "ko", fields: { title: "Beta 원문" }, locales: { ko: "draft" } },
		]),
		total: 2,
	});
	// ENT-READ-31.2
	expect(sorted.items.map((entry) => entry.fields.title)).toEqual(["Alpha EN", "Beta 원문"]);
	// ENT-READ-31.3
	expect(searched.map(pageOf)).toEqual([
		{ ids: [b.id], total: 1 },
		{ ids: [], total: 0 },
	]);
	const versions = new Map(
		all.items.map((entry) => [entry.id, [entry.updated_at, entry.published_updated_at, entry.published_at]]),
	);
	// ENT-READ-31.4
	expect([versions.get(a.id), versions.get(b.id)]).toEqual([
		[dayOf(6), dayOf(3), dayOf(4)],
		[b.updated_at, null, null],
	]);
	const tokens = new Map(all.items.map((item) => [item.id, [item.version, item.published_version]]));
	// ENT-READ-31.5
	expect([tokens.get(a.id), tokens.get(b.id)]).toEqual([
		[
			await storedVersion(POSTS, await dataRow(POSTS, a.id, "en", "draft")),
			await storedVersion(POSTS, await dataRow(POSTS, a.id, "en", "published")),
		],
		[b.version, null],
	]);
});

it("ENT-READ-32 원문 대체 목록 조회에서 미번역 발행 상태 조건으로 해당 언어 번역이 없는 글만 골라 돌려준다", async () => {
	const monti = montiOf();
	const live = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "live" });
	await monti.entries.addLocale({ id: live.id, locale: "en", slug: "live" });
	await monti.entries.publish(reviewedPublication(await monti.entries.get({ id: live.id, locale: "en", draft: true })));
	const drafted = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "drafted" });
	await monti.entries.addLocale({ id: drafted.id, locale: "en", slug: "drafted" });
	const untranslated = await monti.entries.create({ collection: TOPICS, locale: "ko", slug: "untranslated" });
	const list = (publication: ("draft" | "untranslated")[]) =>
		monti.entries.list({ collection: TOPICS, locale: "en", draft: true, fallback: true, publication });

	const only = await list(["untranslated"]);
	const mixed = await list(["draft", "untranslated"]);
	const draftOnly = await list(["draft"]);

	// ENT-READ-32.1
	expect({ items: idsAndLocales(only.items), total: only.total }).toEqual({
		items: [{ id: untranslated.id, locale: "ko" }],
		total: 1,
	});
	// ENT-READ-32.2
	expect({ items: idsAndLocales(mixed.items), total: mixed.total }).toEqual({
		items: idsAndLocales([
			{ id: drafted.id, locale: "en" },
			{ id: untranslated.id, locale: "ko" },
		]),
		total: 2,
	});
	// ENT-READ-32.3
	expect({ items: idsAndLocales(draftOnly.items), total: draftOnly.total }).toEqual({
		items: [{ id: drafted.id, locale: "en" }],
		total: 1,
	});
});

it("ENT-READ-30 공개 발행본 조회에서는 미발행 번역과 수정 중인 초안 내용이 드러나지 않는다", async () => {
	const monti = montiOf(THREE_LOCALES);
	const entry = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "secret",
		fields: { title: "공개 제목" },
	});
	await monti.entries.publish(reviewedPublication(entry));
	await monti.entries.update({ id: entry.id, fields: { title: "비밀 초안" } });
	await monti.entries.addLocale({ id: entry.id, locale: "ja" });

	const got = await monti.entries.get({ id: entry.id });
	const listed = await monti.entries.list({ search: "비밀" });

	// ENT-READ-30.1
	expect(got.locales).toEqual({ ko: "published" });
	// ENT-READ-30.2
	expect(pageOf(listed)).toEqual({ ids: [], total: 0 });
});

it("ENT-READ-24 빈 검색어나 허용되지 않은 검색 대상·필드 조건·정렬·페이지 값으로는 목록을 조회할 수 없다", async () => {
	const monti = await listMonti();
	const list = (input: Record<string, unknown>) =>
		codeOf(monti.entries.list({ collection: PRODUCTS, draft: true, ...input } as never));
	const all = async (inputs: Record<string, unknown>[]) => {
		const codes = [];
		for (const input of inputs) codes.push(await list(input));
		return codes;
	};

	const searches = await all([
		{ search: "" },
		{ search_in: ["title"] },
		{ search: "a", search_in: ["body"] },
		{ search: "a", search_in: ["price"] },
	]);
	const wheres = await all([
		{ where: { missing: { eq: "a" } } },
		{ where: { title: {} } },
		{ where: { price: { eq: "abc" } } },
		{ where: { featured: { from: "2026-01-01T00:00:00Z" } } },
		{ where: { featured: { from: "true" } } },
		{ where: { featured: { to: "false" } } },
		{ where: { tags: { eq: "a" } } },
		{ where: { category: { in: [] } } },
	]);
	const sorts = await all([{ sort: "missing" }, { sort: "tags" }, { sort: "kind" }]);
	const pages = await all([{ limit: 0 }, { limit: 201 }, { offset: -1 }, { publication: [] }]);

	// ENT-READ-24.1
	expect(searches).toEqual(searches.map(() => "BAD_REQUEST"));
	// ENT-READ-24.2
	expect(wheres).toEqual(wheres.map(() => "BAD_REQUEST"));
	// ENT-READ-24.3
	expect(sorts).toEqual(sorts.map(() => "BAD_REQUEST"));
	// ENT-READ-24.4
	expect(pages).toEqual(pages.map(() => "BAD_REQUEST"));
});

it("ENT-READ-25 컬렉션을 지정하지 않고 특정 컬렉션의 필드로 검색·필터·정렬할 수 없다", async () => {
	const monti = montiOf();

	// ENT-READ-25.1
	expect(await codeOf(monti.entries.list({ search: "a", search_in: ["title"] }))).toBe("BAD_REQUEST");
	// ENT-READ-25.2
	expect(await codeOf(monti.entries.list({ where: { title: { eq: "a" } } }))).toBe("BAD_REQUEST");
	// ENT-READ-25.3
	expect(await codeOf(monti.entries.list({ sort: "title" }))).toBe("BAD_REQUEST");
});

it("ENT-READ-33 공개 발행본 목록에서 원문 대체를 켜도 미발행 번역 초안은 드러나지 않고 발행된 원문만 대체 반환한다", async () => {
	const monti = montiOf();
	const a = await monti.entries.create({ collection: POSTS, locale: "ko", slug: "a", fields: { title: "공개 원문" } });
	await monti.entries.publish(reviewedPublication(a));
	await monti.entries.addLocale({ id: a.id, locale: "en", slug: "a", fields: { title: "비밀 영어 초안" } });
	const b = await monti.entries.create({ collection: POSTS, locale: "ko", slug: "b", fields: { title: "비공개" } });
	await monti.entries.addLocale({ id: b.id, locale: "en", slug: "b", fields: { title: "비밀 영어" } });
	const list = (search?: string) => monti.entries.list({ collection: POSTS, locale: "en", fallback: true, search });

	const all = await list();
	const searched = await list("비밀");

	// ENT-READ-33.1
	expect({
		items: all.items.map(({ id, locale, fields, locales }) => ({ id, locale, title: fields.title, locales })),
		total: all.total,
	}).toEqual({ items: [{ id: a.id, locale: "ko", title: "공개 원문", locales: { ko: "published" } }], total: 1 });
	// ENT-READ-33.2
	expect(pageOf(searched)).toEqual({ ids: [], total: 0 });
});

it("ENT-READ-34 언어 지정 없이 원문 대체를 켜거나 없는 언어로 대체 조회하거나 대체 옵션 없이 미번역 필터를 쓰면 거절한다", async () => {
	const monti = montiOf();
	const inputs = [
		{ collection: POSTS, fallback: true },
		{ collection: POSTS, locale: "xx", fallback: true },
		{ collection: POSTS, locale: "en", publication: ["untranslated" as const] },
		{ collection: POSTS, publication: ["untranslated" as const] },
	];

	const codes = [];
	for (const input of inputs) codes.push(await codeOf(monti.entries.list(input)));

	// ENT-READ-34.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
});

it("ENT-READ-35 조회한 스키마 세대와 글 사본의 버전은 한 스냅샷의 값이다", async () => {
	const seeded = await seedEntry({ columns: { title: "이전 제목", date: HISTORICAL } });
	let previous = SCHEMA;
	const results = [];
	for (const [kind, field] of [
		["get", "title"],
		["list", "date"],
	] as const) {
		const fields = { ...previous.collections[POSTS].fields };
		delete fields[field];
		const next = {
			...previous,
			collections: { ...previous.collections, [POSTS]: { ...previous.collections[POSTS], fields } },
		};
		const oldRow = await dataRow(POSTS, seeded.id, "ko", "draft");
		const oldVersion = await storedVersion(POSTS, oldRow);
		const oldEntry = await montiOf(previous).entries.get({ id: seeded.id, draft: true });
		const hold = gate();
		const reader = heldMonti(kind === "get" ? DRAFT_READ : /"matched" as/i, hold.pass, previous).transaction(
			async (tx) => {
				if (kind === "get") return tx.entries.get({ id: seeded.id, draft: true });
				return (await tx.entries.list({ collection: POSTS, draft: true })).items[0];
			},
		);
		let writer: Promise<void> | undefined;
		try {
			await Promise.race([
				hold.reached,
				reader.then(() => {
					throw new Error("읽기 SQL 장벽에 닿지 않았다");
				}),
			]);
			writer = db.transaction().execute((trx) => applySchemaUpdate(trx, previous, next));
			await waitForLockWaits(db, 1);
		} finally {
			hold.open();
			await Promise.allSettled([reader, writer]);
		}
		const oldRead = await reader;
		await writer;
		const nextMonti = montiOf(next);
		const newRead =
			kind === "get"
				? await nextMonti.entries.get({ id: seeded.id, draft: true })
				: (await nextMonti.entries.list({ collection: POSTS, draft: true })).items[0];
		const newVersion = await storedVersion(POSTS, await dataRow(POSTS, seeded.id, "ko", "draft"));
		const code = await codeOf(
			nextMonti.entries.update({ id: seeded.id, slug: "stale-editor", expected_version: oldRead.version }),
		);
		results.push({ oldEntry, oldRead, oldVersion, newRead, newVersion, field, code });
		previous = next;
	}
	// ENT-READ-35.1
	expect(
		results.map((one) => [
			one.oldRead.fields,
			one.oldRead.locale,
			one.oldRead.locales,
			one.oldRead.version,
			one.newRead.locale,
			one.newRead.locales,
			one.newRead.version,
		]),
	).toEqual(
		results.map((one) => [
			one.oldEntry.fields,
			"ko",
			{ ko: "draft" },
			one.oldVersion,
			"ko",
			{ ko: "draft" },
			one.newVersion,
		]),
	);
	// ENT-READ-35.2
	expect(
		results.map((one) => [
			Object.hasOwn(one.oldRead.fields, one.field),
			Object.hasOwn(one.newRead.fields, one.field),
			one.oldRead.version !== one.newRead.version,
		]),
	).toEqual(results.map(() => [true, false, true]));
	// ENT-READ-35.3
	expect(results.map((one) => one.code)).toEqual(["CONFLICT", "CONFLICT"]);
});

it("ENT-UPD-1 단건 수정에서 필드·본문 없이 슬러그와 폴더만 주면 지정한 항목만 바꾸고 필드·본문·미디어 사용처·발행본은 유지한다", async () => {
	const media = await seedMedia();
	const folder = await seedFolder();
	const { entry, use } = await seedEntryUsing(media, { columns: { title: "Draft" } });
	const published = await seedCopy(POSTS, entry.id, "ko", "published", { columns: { title: "Live", cover: media } });

	const output = (await montiOf().entries.update({ id: entry.id, slug: "renamed", folder_id: folder })) as Entry;

	// ENT-UPD-1.1
	expect(output).toMatchObject({
		slug: "renamed",
		folder_id: folder,
		fields: { title: "Draft", cover: media },
		published_at: PUBLISHED_AT,
	});
	// ENT-UPD-1.2
	expect({
		folder_id: (await entryRow(POSTS, entry.id)).folder_id,
		draft: await dataRow(POSTS, entry.id, "ko", "draft"),
	}).toMatchObject({ folder_id: folder, draft: { slug: "renamed", title: "Draft", cover: media } });
	// ENT-UPD-1.3
	expect(await useRows("entry", entry.id)).toEqual([use]);
	// ENT-UPD-1.4
	expect(await dataRow(POSTS, entry.id, "ko", "published")).toMatchObject({
		slug: published.slug,
		title: "Live",
		cover: media,
	});
});

it("ENT-UPD-2 단건 수정에서 필드나 본문을 바꾸면 작업본을 교체하고 해당 글의 미디어 사용처만 갱신한다", async () => {
	const first = await seedMedia();
	const second = await seedMedia();
	const folder = await seedFolder();
	const target = await seedEntryUsing(first, { columns: { title: "Old" }, folder_id: folder });
	const other = await seedEntryUsing(first);
	const templateUse = await seedUse({
		media_id: first,
		source_kind: "template",
		source_id: target.entry.id,
		field_path: "content",
	});
	const fields = { cover: second };

	const output = (await montiOf().entries.update({ id: target.entry.id, fields })) as Entry;

	// ENT-UPD-2.1
	expect(output).toMatchObject({ fields, slug: target.entry.slug, folder_id: folder });
	// ENT-UPD-2.2
	expect(await dataRow(POSTS, target.entry.id, "ko", "draft")).toMatchObject({ cover: second, title: null });
	// ENT-UPD-2.3
	expect(await useRows("entry", target.entry.id)).toEqual([coverUse(target.entry.id, second)]);
	// ENT-UPD-2.4
	expect(await useRows("entry", other.entry.id)).toEqual([other.use]);
	// ENT-UPD-2.5
	expect(await useRows("template", target.entry.id)).toEqual([templateUse]);
});

it("ENT-UPD-3 단건 수정에서 폴더를 비우면 글을 루트로 이동한다", async () => {
	const entry = await seedEntry({ folder_id: await seedFolder() });

	const output = (await montiOf().entries.update({ id: entry.id, folder_id: null })) as Entry;

	// ENT-UPD-3.1
	expect(output.folder_id).toBeNull();
	// ENT-UPD-3.2
	expect((await entryRow(POSTS, entry.id)).folder_id).toBeNull();
});

it("ENT-UPD-4 단건 수정에서 존재하지 않거나 기존에 없던 휴지통 미디어를 필드나 본문에 새로 넣으면 수정을 거절하고 기존 상태를 유지한다", async () => {
	const media = await seedMedia();
	const trashed = await seedMedia(true);
	const { entry, use } = await seedEntryUsing(media);
	const before = await dataRow(POSTS, entry.id, "ko", "draft");

	const codes = [
		await codeOf(montiOf().entries.update({ id: entry.id, fields: { cover: randomUUID() } })),
		await codeOf(montiOf().entries.update({ id: entry.id, body: imageDoc(trashed) })),
	];

	// ENT-UPD-4.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-UPD-4.2
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(before);
	// ENT-UPD-4.3
	expect(await useRows("entry", entry.id)).toEqual([use]);
});

it("ENT-UPD-31 거절된 참조를 정확히 알려 주되 작업본을 바꾸지 않는다", async () => {
	const monti = montiOf();
	const [active, kept, trashed] = [await seedMedia(), await seedMedia(), await seedMedia(true)];
	const missing = randomUUID();
	const missingTopic = randomUUID();
	const topic = await monti.entries.create({ collection: TOPICS, locale: "ko", fields: { name: "기존 관계" } });
	const draft = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		fields: { cover: kept, topic: topic.id },
		body: imageDoc(active),
	});
	await trashMedia(kept);
	const snapshot = async () => ({
		draft: await dataRow(POSTS, draft.id, "ko", "draft"),
		version: (await monti.entries.get({ id: draft.id, draft: true })).version,
		uses: await useRows("entry", draft.id),
		rels: await tables
			.selectFrom("posts_rels")
			.selectAll()
			.where("entry_id", "=", draft.id)
			.orderBy("path")
			.orderBy("position")
			.execute(),
	});
	const before = await snapshot();
	const rejected = await monti.entries
		.update({
			id: draft.id,
			expected_version: draft.version,
			fields: { cover: kept, topic: missingTopic },
			body: {
				blocks: [
					{ id: "active", type: "image", attrs: { mediaId: active } },
					{ id: "missing", type: "image", attrs: { mediaId: missing.toUpperCase() } },
					{ id: "trashed", type: "file", attrs: { mediaId: trashed } },
				],
			},
		})
		.catch((error: unknown) => error);
	const afterRefs = await snapshot();
	const badBody = { blocks: [{ id: "invalid", type: "image", attrs: { mediaId: "not-a-uuid" } }] };
	const invalid = await monti.entries
		.update({ id: draft.id, expected_version: draft.version, body: badBody })
		.catch((error: unknown) => error);
	// ENT-UPD-31.1
	expect(rejected).toMatchObject({
		code: "BAD_REQUEST",
		message: '"topic" 경로가 없는 대상을 참조한다',
		details: {
			reason: "inactive_references",
			references: [
				{ path: "topic", kind: "entry", id: missingTopic, state: "missing" },
				{ path: "body", kind: "media", id: missing, state: "missing" },
				{ path: "body", kind: "media", id: trashed, state: "trashed" },
			],
		},
	});
	// ENT-UPD-31.2
	expect([afterRefs, await snapshot()]).toEqual([before, before]);
	// ENT-UPD-31.3
	expect(invalid).toMatchObject({
		code: "BAD_REQUEST",
		message: "The body is not a valid document",
		details: [{ path: "blocks[0].attrs.mediaId", message: "Invalid UUID" }],
	});
});

it("ENT-UPD-5 단건 수정에서 기존에 없던 휴지통 글을 관계 필드에 새로 연결하려 하면 거절한다", async () => {
	const entry = await seedEntry();
	const trashed = await seedEntry({ collection: TOPICS, trashed: true });
	const before = await dataRow(POSTS, entry.id, "ko", "draft");

	// ENT-UPD-5.1
	await expect(montiOf().entries.update({ id: entry.id, fields: { topic: trashed.id } })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-UPD-5.2
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(before);
});

it("ENT-UPD-6 휴지통에 있는 글은 수정할 수 없다", async () => {
	const entry = await seedEntry({ trashed: true });

	// ENT-UPD-6.1
	await expect(montiOf().entries.update({ id: entry.id, slug: "renamed" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-UPD-6.2
	expect((await dataRow(POSTS, entry.id, "ko", "draft"))?.slug).toBe(entry.slug);
});

it("ENT-UPD-7 같은 컬렉션과 언어의 다른 활성 글과 슬러그가 겹치면 슬러그를 바꿀 수 없다", async () => {
	const first = await seedEntry();
	const second = await seedEntry();

	// ENT-UPD-7.1
	await expect(montiOf().entries.update({ id: second.id, slug: first.slug ?? "" })).rejects.toMatchObject({
		code: "CONFLICT",
	});
	// ENT-UPD-7.2
	expect((await dataRow(POSTS, second.id, "ko", "draft"))?.slug).toBe(second.slug);
});

it("ENT-UPD-8 다건 수정은 지정한 글들을 한 폴더로 일괄 이동한다", async () => {
	const first = await seedEntry();
	const second = await seedEntry();
	const folder = await seedFolder();

	const output = (await montiOf().entries.update({ ids: [first.id, second.id], folder_id: folder })) as {
		id: string;
		folder_id: string | null;
	}[];

	// ENT-UPD-8.1
	expect([...output].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
		[
			{ id: first.id, folder_id: folder },
			{ id: second.id, folder_id: folder },
		].sort((a, b) => a.id.localeCompare(b.id)),
	);
	// ENT-UPD-8.2
	expect((await entryRows(POSTS)).map((row) => row.folder_id)).toEqual([folder, folder]);
});

it("ENT-UPD-9 다건 수정 대상 중 하나라도 휴지통에 있으면 전체 이동을 취소한다", async () => {
	const active = await seedEntry();
	const trashed = await seedEntry({ trashed: true });
	const folder = await seedFolder();

	// ENT-UPD-9.1
	await expect(montiOf().entries.update({ ids: [active.id, trashed.id], folder_id: folder })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-UPD-9.2
	expect((await entryRow(POSTS, active.id)).folder_id).toBeNull();
});

it("ENT-UPD-10 다건 수정에서 이동할 폴더가 휴지통에 있으면 전체 이동을 취소한다", async () => {
	const first = await seedEntry();
	const second = await seedEntry();
	const folder = await seedFolder({ trashed: true });

	// ENT-UPD-10.1
	await expect(montiOf().entries.update({ ids: [first.id, second.id], folder_id: folder })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-UPD-10.2
	expect((await entryRows(POSTS)).map((row) => row.folder_id)).toEqual([null, null]);
});

it("ENT-UPD-11 비원문 언어를 지정해 수정하면 그 언어의 작업본만 바꾸고 폴더는 글 전체에 적용한다", async () => {
	const entry = await seedEntry({ columns: { title: "Ko" } });
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { title: "En" } });
	const ko = await dataRow(POSTS, entry.id, "ko", "draft");
	const folder = await seedFolder();
	const fields = { title: "New en" };

	const output = (await montiOf().entries.update({
		id: entry.id,
		locale: "en",
		slug: "new-en",
		folder_id: folder,
		fields,
	})) as Entry;

	// ENT-UPD-11.1
	expect(output).toMatchObject({ locale: "en", source_locale: "ko", slug: "new-en", folder_id: folder, fields });
	// ENT-UPD-11.2
	expect({
		en: await dataRow(POSTS, entry.id, "en", "draft"),
		ko: await dataRow(POSTS, entry.id, "ko", "draft"),
	}).toMatchObject({ en: { slug: "new-en", title: "New en" }, ko });
	// ENT-UPD-11.3
	expect((await entryRow(POSTS, entry.id)).folder_id).toBe(folder);
});

it("ENT-UPD-12 한 언어의 데이터를 바꿔도 같은 글의 다른 언어가 참조하는 미디어 사용처는 유지한다", async () => {
	const [first, second, third] = [await seedMedia(), await seedMedia(), await seedMedia()];
	const { entry } = await seedEntryUsing(first);
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { cover: second } });
	await seedUse(coverUse(entry.id, second));

	await montiOf().entries.update({ id: entry.id, locale: "en", fields: { cover: third } });

	// ENT-UPD-12.1
	expect((await useRows("entry", entry.id)).map((use) => use.media_id).sort()).toEqual(sortedIds([first, third]));
});

it("ENT-UPD-13 글에 없는 언어를 지정하면 수정할 수 없다", async () => {
	const entry = await seedEntry();
	const before = await dataRow(POSTS, entry.id, "ko", "draft");

	// ENT-UPD-13.1
	await expect(montiOf().entries.update({ id: entry.id, locale: "en", slug: "renamed" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-UPD-13.2
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(before);
});

it("ENT-UPD-14 작업본에 이미 있던 참조는 대상이 휴지통에 들어가도 그대로 둔 채 다른 항목을 고쳐 저장할 수 있다", async () => {
	const media = await seedMedia();
	const topic = await seedEntry({ collection: TOPICS });
	/** 문단 하나와 그 미디어를 참조하는 이미지 블록 하나로 된 본문. */
	const bodyWith = (text: string) => ({
		blocks: [
			{ id: "p1", type: "paragraph", content: [{ type: "text", text }] },
			{ id: "i1", type: "image", attrs: { mediaId: media } },
		],
	});
	const entry = await seedEntry({
		columns: { title: "Old", cover: media, body: JSON.stringify(bodyWith("Old")) },
		rels: [{ path: "related", column: "topics_id", ids: [topic.id] }],
	});
	const uses = [
		await seedUse({ media_id: media, source_kind: "entry", source_id: entry.id, field_path: "body" }),
		await seedUse(coverUse(entry.id, media)),
	];
	await trashMedia(media);
	await trashEntry(TOPICS, topic.id);
	const fields = { title: "New", cover: media, related: [topic.id] };

	const output = (await montiOf().entries.update({ id: entry.id, fields, body: bodyWith("New") })) as Entry;

	// ENT-UPD-14.1
	expect({ fields: output.fields, body: output.body }).toEqual({ fields, body: bodyWith("New") });
	// ENT-UPD-14.2
	expect(await useRows("entry", entry.id)).toEqual(uses);
	// ENT-UPD-14.3
	expect({
		cover: (await dataRow(POSTS, entry.id, "ko", "draft"))?.cover,
		related: (await relsRows(POSTS, entry.id, "topics_id")).map((rel) => rel.id),
	}).toEqual({ cover: media, related: [topic.id] });
});

it("ENT-UPD-15 단건 수정에서 슬러그를 빈 문자열로 바꿀 수 없다", async () => {
	const entry = await seedEntry({ slug: "hello" });

	// ENT-UPD-15.1
	await expect(montiOf().entries.update({ id: entry.id, slug: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-UPD-15.2
	expect((await dataRow(POSTS, entry.id, "ko", "draft"))?.slug).toBe("hello");
});

it("ENT-UPD-16 단건 수정에서 필드만 바꾸면 본문이 유지되고 본문만 바꾸면 필드가 유지된다", async () => {
	const entry = await seedEntry({ columns: { title: "Old", body: JSON.stringify(PLAIN) } });
	const fields = { title: "New" };
	const body = { blocks: [{ id: "p2", type: "paragraph", content: [{ type: "text", text: "Bye" }] }] };

	const first = (await montiOf().entries.update({ id: entry.id, fields })) as Entry;
	const second = (await montiOf().entries.update({ id: entry.id, body })) as Entry;

	// ENT-UPD-16.1
	expect({ fields: first.fields, body: first.body }).toEqual({ fields, body: PLAIN });
	// ENT-UPD-16.2
	expect({ fields: second.fields, body: second.body }).toEqual({ fields, body });
});

it("ENT-UPD-17 단건 수정에서 다른 범위나 휴지통의 폴더로 옮길 수 없고, 다건 수정에서는 폴더를 비워 루트로 옮길 수 있다", async () => {
	const folder = await seedFolder();
	const [first, second] = [await seedEntry({ folder_id: folder }), await seedEntry({ folder_id: folder })];
	const mediaFolder = await seedFolder({ scope: "media" });
	const monti = montiOf();

	const code = await codeOf(monti.entries.update({ id: first.id, folder_id: mediaFolder }));
	const unmoved = (await entryRow(POSTS, first.id)).folder_id;
	await monti.entries.update({ ids: [first.id, second.id], folder_id: null });

	// ENT-UPD-17.1
	expect({ code, folder_id: unmoved }).toEqual({ code: "BAD_REQUEST", folder_id: folder });
	// ENT-UPD-17.2
	expect([(await entryRow(POSTS, first.id)).folder_id, (await entryRow(POSTS, second.id)).folder_id]).toEqual([
		null,
		null,
	]);
});

it("ENT-UPD-18 필드와 본문을 보내지 않고 슬러그나 폴더만 바꿀 때는 기존 필드와 본문을 다시 검사하지 않는다", async () => {
	const media = await seedMedia();
	const entry = await seedEntry({ columns: { title: "제목", body: JSON.stringify(imageDoc(media)) } });
	// 미디어를 휴지통에서 영구 삭제했다: `media` 행이 없다.
	await db.deleteFrom("media").where("id", "=", media).execute();

	// ENT-UPD-18.1
	await expect(montiOf().entries.update({ id: entry.id, slug: "renamed" })).resolves.toMatchObject({ slug: "renamed" });
});

// ---- 4. 발행 ----

/** 필수 필드를 모두 채운 `notes` 작업본. */
const FILLED_NOTE = { title: "Note", rank: 0, pinned: false, labels: ["a"] };

it("ENT-UPD-20 같은 글의 필드와 본문을 동시에 각각 수정해도 두 변경이 모두 남고 미디어 사용처가 일치한다", async () => {
	const media = await seedMedia();
	const entry = await seedEntry({ columns: { title: "옛 제목" } });

	// 필드 수정이 작업본을 읽은 직후 멈춘 동안 본문 수정이 작업본을 읽고 저장한다.
	const [fields, body] = await overlap(
		db,
		(hold) => heldMonti(OWNER_READ, hold).entries.update({ id: entry.id, fields: { title: "새 제목" } }),
		() => montiOf().entries.update({ id: entry.id, body: imageDoc(media) }),
	);
	const draft = await dataRow(POSTS, entry.id, "ko", "draft");
	const uses = await db.selectFrom("media_uses").selectAll().where("source_id", "=", entry.id).execute();

	// ENT-UPD-20.1
	expect([fields.code, body.code]).toEqual([null, null]);
	// ENT-UPD-20.2
	expect({ title: draft?.title, body: draft?.body }).toEqual({ title: "새 제목", body: imageDoc(media) });
	// ENT-UPD-20.3
	expect(uses.filter((use) => use.field_path === "body")).toEqual([
		{ media_id: media, source_kind: "entry", source_id: entry.id, field_path: "body" },
	]);
});

it("ENT-UPD-21 같은 글의 서로 다른 두 언어를 동시에 수정해도 두 언어 내용과 미디어 사용처가 모두 남는다", async () => {
	const [first, second] = [await seedMedia(), await seedMedia()];
	// 두 언어 작업본 모두 `cover`가 비어 있다.
	const entry = await seedEntry({ columns: { cover: null } });
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { cover: null } });

	// `ko` 수정이 미디어 사용처 갱신을 마친 직후(트랜잭션 커밋 전) 멈춘 동안 `en` 수정이 시작된다.
	const [ko, en] = await overlap(
		db,
		(hold) => heldMonti(USES_REFRESH, hold).entries.update({ id: entry.id, fields: { cover: first } }),
		() => montiOf().entries.update({ id: entry.id, locale: "en", fields: { cover: second } }),
	);
	const covers = [
		(await dataRow(POSTS, entry.id, "ko", "draft"))?.cover,
		(await dataRow(POSTS, entry.id, "en", "draft"))?.cover,
	];
	const uses = await db
		.selectFrom("media_uses")
		.select(["media_id", "source_kind", "source_id", "field_path"])
		.where("source_id", "=", entry.id)
		.orderBy("media_id")
		.execute();

	// ENT-UPD-21.1
	expect([ko.code, en.code]).toEqual([null, null]);
	// ENT-UPD-21.2
	expect(covers).toEqual([first, second]);
	// ENT-UPD-21.3
	expect(uses).toEqual(
		[first, second]
			.sort()
			.map((media_id) => ({ media_id, source_kind: "entry", source_id: entry.id, field_path: "cover" })),
	);
});

it("ENT-UPD-22 글을 휴지통에 보내는 동안 그 글을 수정해도 휴지통에 들어간 글의 작업본과 미디어 사용처가 지워지지 않는다", async () => {
	const media = await seedMedia();
	const { entry, use } = await seedEntryUsing(media, { columns: { title: "옛 제목" } });
	const draft = await dataRow(POSTS, entry.id, "ko", "draft");

	// 수정이 작업본을 읽은 직후 멈춘 동안 휴지통 이동이 커밋된다.
	const [update, move] = await overlap(
		db,
		(hold) => heldMonti(OWNER_READ, hold).entries.update({ id: entry.id, fields: { title: "새 제목", cover: media } }),
		() => heldMonti().trash.move({ id: entry.id }),
		{ commits: true },
	);
	const uses = await db.selectFrom("media_uses").selectAll().where("source_id", "=", entry.id).execute();

	// ENT-UPD-22.1
	expect({ code: move.code, trashed: (await entryRow(POSTS, entry.id)).trashed_at !== null }).toEqual({
		code: null,
		trashed: true,
	});
	// ENT-UPD-22.2
	expect(update.code).toBe("NOT_FOUND");
	// ENT-UPD-22.3
	expect({ draft: await dataRow(POSTS, entry.id, "ko", "draft"), uses }).toEqual({ draft, uses: [use] });
});

it("ENT-UPD-23 폴더를 휴지통에 보내는 동안 그 안의 글을 다른 폴더로 옮기려 해도 글은 폴더와 함께 휴지통에 들어간다", async () => {
	const [folder, other] = [await seedFolder(), await seedFolder()];
	const entry = await seedEntry({ folder_id: folder });

	// 폴더 이동이 안의 글을 읽은 직후 멈춘 동안 그 글의 다건 이동이 시작된다.
	await overlap(
		db,
		(hold) => heldMonti(TREE_ENTRIES_READ, hold).trash.move({ id: folder }),
		() => montiOf().entries.update({ ids: [entry.id], folder_id: other }),
	);
	const trashed = await db
		.selectFrom("folders")
		.select("trashed_at")
		.where("id", "=", folder)
		.executeTakeFirstOrThrow();
	const moved = await entryRow(POSTS, entry.id);

	// ENT-UPD-23.1
	expect(trashed.trashed_at).toBeInstanceOf(Date);
	// ENT-UPD-23.2
	expect({ folder_id: moved.folder_id, trashed_at: moved.trashed_at }).toEqual({
		folder_id: folder,
		trashed_at: trashed.trashed_at,
	});
});

it("ENT-UPD-24 검토한 작업본 버전이 일치하면 글을 수정하고 수정 시각을 갱신하며 발행된 글은 바뀜 상태가 된다", async () => {
	const { monti, draft } = await publishedTopic();

	const output = (await monti.entries.update({
		id: draft.id,
		fields: { name: "새 이름" },
		expected_version: draft.version,
	})) as Entry;

	// ENT-UPD-24.1
	expect(output.fields).toEqual({ name: "새 이름" });
	// ENT-UPD-24.2
	expect([output.created_at, output.updated_at > draft.updated_at]).toEqual([draft.created_at, true]);
	// ENT-UPD-24.3
	expect(output.locales.ko).toBe("changed");
	// ENT-UPD-24.4
	expect([output.published_updated_at, output.published_at]).toEqual([draft.published_updated_at, draft.published_at]);
	// ENT-UPD-24.5
	expect(laterVersion(output.version, draft.version)).toBe(true);
	// ENT-UPD-24.6
	expect(output.published_version).toBe(draft.published_version);
});

it("ENT-UPD-25 발행된 글의 폴더만 옮겨도 작업본의 수정 시각과 발행 상태는 바뀌지 않는다", async () => {
	const { monti, draft } = await publishedTopic();
	const folder = await seedFolder({ scope: TOPICS });

	const output = (await monti.entries.update({ id: draft.id, folder_id: folder })) as Entry;

	// ENT-UPD-25.1
	expect(output.folder_id).toBe(folder);
	// ENT-UPD-25.2
	expect([output.updated_at, output.locales.ko]).toEqual([draft.updated_at, "published"]);
	// ENT-UPD-25.3
	expect([output.version, output.published_version]).toEqual([draft.version, draft.published_version]);
});

it("ENT-UPD-26 내가 열어 본 뒤 다른 곳에서 이미 고친 글은 덮어쓸 수 없다", async () => {
	const monti = montiOf();
	const opened = await monti.entries.create({ collection: TOPICS, locale: "ko", fields: { name: "처음" } });
	await monti.entries.update({ id: opened.id, fields: { name: "먼저 저장" } });

	const run = monti.entries.update({
		id: opened.id,
		fields: { name: "늦은 저장" },
		expected_version: opened.version,
	});

	// ENT-UPD-26.1
	await expect(run).rejects.toMatchObject({ code: "CONFLICT" });
	// ENT-UPD-26.2
	expect(await dataRow(TOPICS, opened.id, "ko", "draft")).toMatchObject({ name: "먼저 저장" });
});

it("ENT-UPD-27 같은 작업본 버전으로 같은 글을 동시에 두 번 수정하면 한 건만 성공하고 나머지는 거절된다", async () => {
	const monti = montiOf();
	const entry = await monti.entries.create({ collection: TOPICS, locale: "ko", fields: { name: "처음" } });
	const expected_version = entry.version;

	// 첫 수정을 커밋 직전에 멈춰 두고 같은 시각을 기대하는 두 번째 수정을 시작한다.
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const updated = await tx.entries.update({ id: entry.id, fields: { name: "첫째" }, expected_version });
				await hold();
				return updated;
			}),
		() => monti.entries.update({ id: entry.id, fields: { name: "둘째" }, expected_version }),
	);

	// ENT-UPD-27.1
	expect([first.code, second.code]).toEqual([null, "CONFLICT"]);
	// ENT-UPD-27.2
	expect(await dataRow(TOPICS, entry.id, "ko", "draft")).toMatchObject({ name: "첫째" });
});

it("ENT-UPD-28 복원으로 주소가 바뀐 글은 복원 전 편집 탭의 저장으로 덮어쓸 수 없다", async () => {
	const monti = heldMonti();
	const folder = await seedFolder();
	const entry = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "restore",
		folder_id: folder,
		fields: { title: "복원 전 제목" },
	});
	await monti.entries.addLocale({ id: entry.id, locale: "en", slug: "restore-en", fields: { title: "English title" } });
	// 두 언어의 기준 시각을 구분해 두어 충돌하지 않은 영어까지 갱신하는 구현도 잡는다.
	for (const [locale, updated_at] of [
		["ko", new Date("2099-01-01T00:00:00.000Z")],
		["en", new Date("2099-01-01T00:00:00.010Z")],
	] as const) {
		await tables
			.updateTable(`${POSTS}_data`)
			.set({ updated_at })
			.where("entry_id", "=", entry.id)
			.where("locale", "=", locale)
			.where("status", "=", "draft")
			.execute();
	}
	const opened = await monti.entries.get({ id: entry.id, locale: "ko", draft: true });
	const openedEn = await monti.entries.get({ id: entry.id, locale: "en", draft: true });
	await monti.trash.move({ id: folder });
	const occupying = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "restore",
		fields: { title: "다른 글" },
	});
	await monti.trash.restore({ id: folder });
	const restored = await monti.entries.get({ id: entry.id, locale: "ko", draft: true });
	const restoredEn = await monti.entries.get({ id: entry.id, locale: "en", draft: true });
	const restoredRow = await dataRow(POSTS, entry.id, "ko", "draft");
	await monti.entries.update({ id: occupying.id, slug: "restore-freed" });
	// ENT-UPD-28.3
	await expect(
		monti.entries.update({
			id: opened.id,
			locale: "ko",
			slug: String(opened.slug),
			fields: { title: "이전 화면의 저장" },
			expected_version: opened.version,
		}),
	).rejects.toMatchObject({ code: "CONFLICT" });
	// ENT-UPD-28.1
	expect({ slug: restored.slug, newer: restored.updated_at.getTime() >= opened.updated_at.getTime() + 1 }).toEqual({
		slug: "restore-2",
		newer: true,
	});
	// ENT-UPD-28.2
	expect({ slug: restoredEn.slug, updated_at: restoredEn.updated_at }).toEqual({
		slug: openedEn.slug,
		updated_at: openedEn.updated_at,
	});
	// ENT-UPD-28.4
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(restoredRow);
	// ENT-UPD-28.5
	expect(restored.version).not.toBe(opened.version);
	// ENT-UPD-28.6
	expect(restoredEn.version).toBe(openedEn.version);
});

it("ENT-UPD-29 구식 보호 키나 잘못된 버전으로 작업본을 덮어쓰지 않는다", async () => {
	const { monti, entry } = await guardedPost(false);
	const opened = await monti.entries.get({ id: entry.id, draft: true });
	const payload = { id: entry.id, fields: { ...opened.fields, title: "거절할 변경" } };
	const date = opened.updated_at.toISOString();
	const legacy = { updated_at: date, published_at: date };
	const valid = opened.version;
	const invalid = [
		{ expected_updated_at: date },
		{ expected_published: legacy },
		{ expected_version: valid, expected_updated_at: date },
		{ expected_version: valid, expected_published: legacy },
		...["", "v1:0:1", "v1:01:1", "v1:1:01", "v1:x:1", "v1:1:9223372036854775808", 1, {}, null].map(
			(expected_version) => ({ expected_version }),
		),
	];
	const outcomes = [];
	for (const protection of invalid) {
		const before = await publicationRows(entry);
		const code = await codeOf(
			monti.entries.update({ ...payload, ...protection } as Parameters<typeof monti.entries.update>[0]),
		);
		outcomes.push({ before, after: await publicationRows(entry), code });
	}
	// ENT-UPD-29.1
	expect(outcomes.map((one) => one.code)).toEqual(invalid.map(() => "BAD_REQUEST"));
	// ENT-UPD-29.2
	expect(outcomes.map((one) => one.after)).toEqual(outcomes.map((one) => one.before));
	const updated = (await monti.entries.update({
		...payload,
		fields: { ...opened.fields, title: "정상 변경" },
	})) as Entry;
	// ENT-UPD-29.3
	expect(updated.fields.title).toBe("정상 변경");
});

it("ENT-UPD-30 내용을 연속으로 저장하면 시각과 별개로 이전 버전을 거절한다", async () => {
	const { monti, entry, first, second } = await guardedPost();
	await monti.entries.addLocale({ id: entry.id, locale: "en", fields: { title: "EN" } });
	const other = await monti.entries.create({ collection: POSTS, locale: "ko", slug: "other-version" });
	await tables
		.updateTable(`${POSTS}_data`)
		.set({ updated_at: new Date("2099-01-01T00:00:00.000Z") })
		.where("entry_id", "=", entry.id)
		.where("locale", "=", "ko")
		.where("status", "=", "draft")
		.execute();
	await sql`select setval(format('%I.%I',current_schema(),'__monti_revision_seq')::regclass, 9007199254740992::bigint, true)`.execute(
		db,
	);
	const read = (id: string, locale: string) => monti.entries.get({ id, locale, draft: true });
	const opened = await read(entry.id, "ko");
	const untouched = async () => {
		const [en, otherDraft, live] = await Promise.all([
			read(entry.id, "en"),
			read(other.id, "ko"),
			monti.entries.get({ id: entry.id }),
		]);
		return [en, otherDraft, live].map((x) => [x.version, x.updated_at]);
	};
	const beforeUntouched = await untouched();
	const one = (await monti.entries.update({
		id: entry.id,
		fields: { title: "첫 저장", cover: first, gallery: [first, second] },
		expected_version: opened.version,
	})) as Entry;
	const oneStored = await storedVersion(POSTS, await dataRow(POSTS, entry.id, "ko", "draft"));
	const two = (await monti.entries.update({
		id: entry.id,
		fields: { title: "둘째 저장", cover: second, gallery: [second] },
		expected_version: one.version,
	})) as Entry;
	const twoStored = await storedVersion(POSTS, await dataRow(POSTS, entry.id, "ko", "draft"));
	const rejected = [];
	for (const stale of [opened, one]) {
		const before = await publicationRows(entry);
		const code = await codeOf(
			monti.entries.update({ id: entry.id, fields: { title: "옛 탭" }, expected_version: stale.version }),
		);
		rejected.push({ code, before, after: await publicationRows(entry) });
	}
	// ENT-UPD-30.1
	expect([
		laterVersion(one.version, opened.version) && compareEntryVersions(one.version, opened.version) === 1,
		laterVersion(two.version, one.version) && compareEntryVersions(two.version, one.version) === 1,
		revisionOf(one.version) > 9007199254740992n,
		revisionOf(two.version) > 9007199254740992n,
		one.version === oneStored,
		two.version === twoStored,
		JSON.parse(JSON.stringify([one.version, two.version])),
	]).toEqual([true, true, true, true, true, true, [one.version, two.version]]);
	// ENT-UPD-30.2
	expect(rejected.map((one) => one.code)).toEqual(["CONFLICT", "CONFLICT"]);
	// ENT-UPD-30.3
	expect([one.updated_at > opened.updated_at, two.updated_at > one.updated_at]).toEqual([true, true]);
	// ENT-UPD-30.4
	expect(await untouched()).toEqual(beforeUntouched);
	// ENT-UPD-30.5
	expect(rejected.map((one) => one.after)).toEqual(rejected.map((one) => one.before));
});

it("ENT-PUB-1 슬러그와 필수 필드가 채워진 작업본으로 발행본을 만든다", async () => {
	// 스키마에 있는 분기를 고른 조건부 필드도 함께 채운다.
	const columns = { ...FILLED_NOTE, kind: "plain", kind__plain__note: "메모" };
	const fields = { ...FILLED_NOTE, kind: { option: "plain", fields: { note: "메모" } } };
	const entry = await seedEntry({ collection: NOTES, slug: "note", columns });
	const draft = await dataRow(NOTES, entry.id, "ko", "draft");
	const before = new Date();

	const output = await montiOf().entries.publish(await reviewedSeed(entry));

	const after = new Date();
	// ENT-PUB-1.1
	expect({
		slug: output.slug,
		fields: output.fields,
		inRange: output.published_at !== null && output.published_at >= before && output.published_at <= after,
	}).toEqual({ slug: "note", fields, inRange: true });
	// ENT-PUB-1.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toMatchObject({
		slug: "note",
		...columns,
		published_at: output.published_at,
	});
	// ENT-PUB-1.3
	expect(await dataRow(NOTES, entry.id, "ko", "draft")).toEqual(draft);
	const live = await dataRow(NOTES, entry.id, "ko", "published");
	// ENT-PUB-1.4
	expect([output.updated_at, output.published_updated_at]).toEqual([live?.updated_at, live?.updated_at]);
	const draftVersion = await storedVersion(NOTES, draft);
	// ENT-PUB-1.5
	expect((await montiOf().entries.get({ id: entry.id, draft: true })).version).toBe(draftVersion);
	// ENT-PUB-1.6
	expect({
		valid: VERSION_PATTERN.test(output.version),
		token: output.version,
		distinct: output.version !== draftVersion,
	}).toEqual({ valid: true, token: await storedVersion(NOTES, live), distinct: true });
});

it("ENT-PUB-2 이미 발행된 글을 다시 발행하면 기존 발행 시각을 유지한다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: "new", columns: { ...FILLED_NOTE, title: "New" } });
	await seedCopy(NOTES, entry.id, "ko", "published", { slug: "old", columns: FILLED_NOTE });

	const output = await montiOf().entries.publish(await reviewedSeed(entry));

	// ENT-PUB-2.1
	expect(output).toMatchObject({
		slug: "new",
		fields: { ...FILLED_NOTE, title: "New" },
		published_at: PUBLISHED_AT,
	});
	// ENT-PUB-2.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toMatchObject({
		slug: "new",
		title: "New",
		published_at: PUBLISHED_AT,
	});
});

it("ENT-PUB-3 발행 시각을 지정해 발행하면 그 시각으로 저장한다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: "note", columns: FILLED_NOTE });
	await seedCopy(NOTES, entry.id, "ko", "published", { slug: "note", columns: FILLED_NOTE });
	const draft = await montiOf().entries.get({ id: entry.id, draft: true });
	const at = "2026-12-25T10:00:00+09:00";

	const output = await montiOf().entries.publish({ ...(await reviewedSeed(entry)), published_at: at });

	// ENT-PUB-3.1
	expect(output.published_at).toEqual(new Date(at));
	// ENT-PUB-3.2
	expect((await dataRow(NOTES, entry.id, "ko", "published"))?.published_at).toEqual(new Date(at));
	const afterDraft = await montiOf().entries.get({ id: entry.id, draft: true });
	// ENT-PUB-3.3
	expect([afterDraft.version, afterDraft.updated_at]).toEqual([draft.version, draft.updated_at]);
	// ENT-PUB-3.4
	expect(output.version).not.toBe(draft.published_version);
});

it("ENT-PUB-4 슬러그가 비어 있으면 글을 발행할 수 없다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: null, columns: FILLED_NOTE });

	// ENT-PUB-4.1
	await expect(montiOf().entries.publish(await reviewedSeed(entry))).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-PUB-4.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toBeUndefined();
});

it("ENT-PUB-5 필수 필드가 비어 있으면 글을 발행할 수 없다", async () => {
	const notes = [
		// 필수 `text` 필드 `title`을 생략했다.
		await seedEntry({ collection: NOTES, columns: { rank: 0, pinned: false, labels: ["a"] } }),
		await seedEntry({ collection: NOTES, columns: { ...FILLED_NOTE, title: "" } }),
		await seedEntry({ collection: NOTES, columns: { ...FILLED_NOTE, labels: [] } }),
	];
	const monti = montiOf();

	const codes: (string | null)[] = [];
	for (const note of notes) codes.push(await codeOf(monti.entries.publish(await reviewedSeed(note))));

	// ENT-PUB-5.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-PUB-5.2
	expect((await dataRows(NOTES)).filter((row) => row.status === "published")).toEqual([]);
});

it("ENT-PUB-6 선택한 조건부 분기의 필수 하위 필드가 비어 있으면 글을 발행할 수 없다", async () => {
	const entry = await seedEntry({ collection: NOTES, columns: { ...FILLED_NOTE, kind: "link" } });

	// ENT-PUB-6.1
	await expect(montiOf().entries.publish(await reviewedSeed(entry))).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-PUB-6.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toBeUndefined();
});

it("ENT-PUB-7 같은 슬러그로 이미 발행된 다른 활성 글이 있으면 발행할 수 없다", async () => {
	const first = await seedEntry({ collection: NOTES, slug: "renamed", columns: FILLED_NOTE });
	await seedCopy(NOTES, first.id, "ko", "published", { slug: "old", columns: FILLED_NOTE });
	const second = await seedEntry({ collection: NOTES, slug: "old", columns: FILLED_NOTE });

	// ENT-PUB-7.1
	await expect(montiOf().entries.publish(await reviewedSeed(second))).rejects.toMatchObject({ code: "CONFLICT" });
	// ENT-PUB-7.2
	expect((await dataRows(NOTES)).filter((row) => row.status === "published")).toMatchObject([
		{ entry_id: first.id, slug: "old" },
	]);
});

it("ENT-PUB-8 휴지통에 있는 글은 발행할 수 없다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: "note", columns: FILLED_NOTE });
	const reviewed = reviewedPublication(await montiOf().entries.get({ id: entry.id, locale: "ko", draft: true }));
	await trashEntry(NOTES, entry.id);

	// ENT-PUB-8.1
	await expect(montiOf().entries.publish(reviewed)).rejects.toMatchObject({ code: "NOT_FOUND" });
	// ENT-PUB-8.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toBeUndefined();
});

it("ENT-PUB-9 비원문 언어를 지정해 발행하면 그 언어의 발행본만 만들고 원문 언어는 건드리지 않는다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: "ko-note", columns: FILLED_NOTE });
	const en = { ...FILLED_NOTE, title: "En" };
	await seedCopy(NOTES, entry.id, "en", "draft", { slug: "en-note", columns: en });

	const output = await montiOf().entries.publish(await reviewedSeed(entry, "en"));

	// ENT-PUB-9.1
	expect(output).toMatchObject({ locale: "en", source_locale: "ko", slug: "en-note", fields: en });
	// ENT-PUB-9.2
	expect((await dataRows(NOTES, entry.id)).filter((row) => row.status === "published")).toMatchObject([
		{ locale: "en" },
	]);
});

it("ENT-PUB-10 글에 없는 언어를 지정하면 발행할 수 없다", async () => {
	const entry = await seedEntry({ collection: NOTES, slug: "note", columns: FILLED_NOTE });

	// ENT-PUB-10.1
	await expect(montiOf().entries.publish(await reviewedSeed(entry, "en", "ko"))).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-PUB-10.2
	expect((await dataRows(NOTES, entry.id)).filter((row) => row.status === "published")).toEqual([]);
});

it("ENT-PUB-11 참조 필드나 본문이 가리키던 대상이 휴지통에 들어가 있으면 필수 여부와 관계없이 발행할 수 없다", async () => {
	const topic = await seedEntry({ collection: TOPICS });
	const lostTopic = await seedEntry({ collection: TOPICS });
	const cover = await seedMedia();
	const image = await seedMedia();
	const optional = await seedEntry({ collection: CARDS, slug: "optional", columns: { topic: topic.id, cover } });
	const required = await seedEntry({ collection: CARDS, slug: "required", columns: { topic: lostTopic.id } });
	const post = await seedEntry({ slug: "post", columns: { title: "제목", body: JSON.stringify(imageDoc(image)) } });
	await trashMedia(cover);
	await trashEntry(TOPICS, lostTopic.id);
	await trashMedia(image);

	const codes = [
		await codeOf(montiOf().entries.publish(await reviewedSeed(optional))),
		await codeOf(montiOf().entries.publish(await reviewedSeed(required))),
		await codeOf(montiOf().entries.publish(await reviewedSeed(post))),
	];

	// ENT-PUB-11.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-PUB-11.2
	expect([...(await dataRows(CARDS)), ...(await dataRows(POSTS))].filter((row) => row.status === "published")).toEqual(
		[],
	);
});

/** `notes`의 조건부 필드 `kind`에서 `plain` 분기만 지운 스키마. */
const WITHOUT_PLAIN: Schema = {
	...SCHEMA,
	collections: {
		...SCHEMA.collections,
		[NOTES]: {
			fields: {
				...SCHEMA.collections[NOTES].fields,
				kind: {
					type: "conditional",
					options: {
						link: { fields: { url: { type: "text", required: true }, topic: { type: "relation", to: TOPICS } } },
					},
				},
			},
		},
	},
};

it("ENT-PUB-13 조건부 필드에 스키마에서 사라진 분기가 저장되어 있으면 발행할 수 없다", async () => {
	const entry = await seedEntry({
		collection: NOTES,
		slug: "note",
		columns: { ...FILLED_NOTE, kind: "plain", kind__plain__note: "메모" },
	});
	await syncSchemaTables(testDb.db, WITHOUT_PLAIN);

	// ENT-PUB-13.1
	await expect(montiOf(WITHOUT_PLAIN).entries.publish(await reviewedSeed(entry))).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-PUB-13.2
	expect(await dataRow(NOTES, entry.id, "ko", "published")).toBeUndefined();
});

// ---- 5. 발행 취소 ----

it("ENT-PUB-14 발행 뒤 고친 글을 다시 발행하면 바뀜 상태가 발행됨으로 돌아오고 생성 시각을 유지한다", async () => {
	const outcomes = [];
	// 내용이 바뀌는 저장과 같은 내용을 다시 저장해 작업본 시각만 달라진 경우 모두 발행할 사본이 바뀐다.
	for (const [i, name] of ["고친 이름", "이름"].entries()) {
		const { monti, draft } = await publishedTopic("이름", `topic-${i}`);
		const saved = (await monti.entries.update({ id: draft.id, fields: { name } })) as Entry;
		const output = await monti.entries.publish(reviewedPublication(saved));
		const afterDraft = await monti.entries.get({ id: draft.id, draft: true });
		outcomes.push({ draft, saved, output, afterDraft });
	}
	// ENT-PUB-14.1
	expect(outcomes.map(({ output }) => [output.locales.ko, output.created_at])).toEqual(
		outcomes.map(({ draft }) => ["published", draft.created_at]),
	);
	// ENT-PUB-14.2
	expect(outcomes.map(({ afterDraft }) => afterDraft.locales.ko)).toEqual(outcomes.map(() => "published"));
	// ENT-PUB-14.3
	expect(
		outcomes.map(({ output, saved, afterDraft }) => [
			afterDraft.version,
			output.version !== saved.published_version,
			output.updated_at,
		]),
	).toEqual(outcomes.map(({ saved }) => [saved.version, true, saved.updated_at]));
});

it("ENT-PUB-19 같은 내용·발행일의 재발행은 사본 버전을 바꾸지 않는다", async () => {
	const { monti, draft } = await publishedTopic();
	const before = await monti.entries.get({ id: draft.id, draft: true });
	const liveBefore = await monti.entries.get({ id: draft.id });
	const result = await monti.entries.publish({
		...reviewedPublication(before),
		published_at: liveBefore.published_at?.toISOString(),
	});
	const after = await monti.entries.get({ id: draft.id, draft: true });
	const liveAfter = await monti.entries.get({ id: draft.id });
	// ENT-PUB-19.1
	expect(result.id).toBe(draft.id);
	// ENT-PUB-19.2
	expect(after.version).toBe(before.version);
	// ENT-PUB-19.3
	expect([result.version, liveAfter.version]).toEqual([liveBefore.version, liveBefore.version]);
	// ENT-PUB-19.4
	expect([after.updated_at, liveAfter.updated_at, liveAfter.published_at]).toEqual([
		before.updated_at,
		liveBefore.updated_at,
		liveBefore.published_at,
	]);
});

it("ENT-UNPUB-1 발행을 취소하면 발행본만 지우고 작업본과 미디어 사용처는 남긴다", async () => {
	const media = await seedMedia();
	const { entry, use } = await seedEntryUsing(media, { columns: { title: "Draft" } });
	await seedCopy(POSTS, entry.id, "ko", "published", { columns: { cover: media } });
	const draft = await dataRow(POSTS, entry.id, "ko", "draft");

	const output = await montiOf().entries.unpublish(await reviewedSeed(entry));

	// ENT-UNPUB-1.1
	expect(output).toMatchObject({
		slug: entry.slug,
		fields: { title: "Draft", cover: media },
		published_at: null,
		published_updated_at: null,
	});
	// ENT-UNPUB-1.2
	expect(await dataRow(POSTS, entry.id, "ko", "published")).toBeUndefined();
	// ENT-UNPUB-1.3
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(draft);
	// ENT-UNPUB-1.4
	expect(await useRows("entry", entry.id)).toEqual([use]);
	// ENT-UNPUB-1.5
	expect(output.version).toBe(await storedVersion(POSTS, draft));
	// ENT-UNPUB-1.6
	expect(output.published_version).toBeNull();
});

it("ENT-UNPUB-2 이미 미발행 상태인 글도 오류 없이 발행 취소된다", async () => {
	const entry = await seedEntry({ columns: { title: "Draft" } });

	const opened = await montiOf().entries.get({ id: entry.id, draft: true });
	const output = await montiOf().entries.unpublish(await reviewedSeed(entry));

	// ENT-UNPUB-2.1
	expect(output).toMatchObject({
		id: entry.id,
		slug: entry.slug,
		fields: { title: "Draft" },
		published_at: null,
		published_updated_at: null,
	});
	// ENT-UNPUB-2.2
	expect(output.version).toBe(opened.version);
	// ENT-UNPUB-2.3
	expect(output.published_version).toBeNull();
});

it("ENT-UNPUB-3 휴지통에 있는 글은 발행을 취소할 수 없다", async () => {
	const { entry, published } = await seedPublishedEntry();
	const reviewed = reviewedPublication(await montiOf().entries.get({ id: entry.id, locale: "ko", draft: true }));
	await trashEntry(POSTS, entry.id);

	// ENT-UNPUB-3.1
	await expect(montiOf().entries.unpublish(reviewed)).rejects.toMatchObject({ code: "NOT_FOUND" });
	// ENT-UNPUB-3.2
	expect(await dataRow(POSTS, entry.id, "ko", "published")).toMatchObject({
		slug: published.slug,
		published_at: PUBLISHED_AT,
	});
});

it("ENT-UNPUB-4 비원문 언어를 지정해 발행을 취소하면 그 언어의 발행본만 지우고 다른 언어 발행본은 유지한다", async () => {
	const { entry } = await seedPublishedEntry();
	await seedCopy(POSTS, entry.id, "en", "draft");
	await seedCopy(POSTS, entry.id, "en", "published");

	const output = await montiOf().entries.unpublish(await reviewedSeed(entry, "en"));

	// ENT-UNPUB-4.1
	expect(output).toMatchObject({ locale: "en", published_at: null });
	// ENT-UNPUB-4.2
	expect((await dataRows(POSTS, entry.id)).filter((row) => row.status === "published")).toMatchObject([
		{ locale: "ko" },
	]);
});

it("ENT-UNPUB-5 글에 없는 언어를 지정하면 발행을 취소할 수 없다", async () => {
	const { entry } = await seedPublishedEntry();

	// ENT-UNPUB-5.1
	await expect(montiOf().entries.unpublish(await reviewedSeed(entry, "en", "ko"))).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-UNPUB-5.2
	expect((await dataRows(POSTS, entry.id)).filter((row) => row.status === "published")).toMatchObject([
		{ locale: "ko" },
	]);
});

/** 실제 작업으로 미디어·다건 연결이 있는 글을 준비하고, 필요하면 발행·수정한다. */
async function guardedPost(published = true, changed = false) {
	const monti = montiOf();
	const [first, second] = [await seedMedia(), await seedMedia()];
	const entry = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: `guard-${randomUUID()}`,
		fields: { title: "처음", cover: first, gallery: [first, second] },
		body: imageDoc(first),
	});
	if (published) await monti.entries.publish(reviewedPublication(entry));
	if (changed)
		await monti.entries.update({
			id: entry.id,
			locale: "ko",
			fields: { title: "새 작업본", cover: second, gallery: [second] },
			body: imageDoc(second),
		});
	return { monti, entry, first, second };
}

/** 요청 전후를 비교할 실제 작업본/발행본 및 그 연결·미디어 사용처. */
async function publicationRows(entry: Entry) {
	const rows = await dataRows(entry.collection, entry.id);
	const rels = await tables
		.selectFrom(`${entry.collection}_rels`)
		.selectAll()
		.where("entry_id", "=", entry.id)
		.where("locale", "=", entry.locale)
		.orderBy("status")
		.orderBy("path")
		.orderBy("position")
		.execute();
	return {
		draft: {
			row: rows.find((row) => row.locale === entry.locale && row.status === "draft"),
			rels: rels.filter((row) => row.status === "draft"),
		},
		published: {
			row: rows.find((row) => row.locale === entry.locale && row.status === "published"),
			rels: rels.filter((row) => row.status === "published"),
		},
		uses: await useRows("entry", entry.id),
	};
}

/** 검토 뒤 각 경계만 바꾼 상태에서 거절된 호출과 실제 DB 상태, 성공 이벤트를 모은다. */
async function stalePublicationCases(action: "publish" | "unpublish") {
	const outcomes = [];
	for (const change of ["draft", "copy", "date", "first", "removed"] as const) {
		const { monti, entry, second } = await guardedPost(change !== "first", change === "copy");
		const reviewed = reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true }));
		if (change === "draft")
			await monti.entries.update({
				id: entry.id,
				locale: entry.locale,
				fields: { title: "다른 수정", cover: second, gallery: [second] },
			});
		else if (change === "removed")
			await monti.entries.unpublish(
				reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true })),
			);
		else
			await monti.entries.publish({
				...reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true })),
				...(change === "date" ? { published_at: dayOf(8).toISOString() } : {}),
			});
		const before = await publicationRows(entry);
		await monti.flushEvents();
		const events: string[] = [];
		const off = monti.onEvent((event) => {
			events.push(event.operation);
		});
		const code = await codeOf(monti.entries[action](reviewed));
		await monti.flushEvents();
		off();
		outcomes.push({ code, before, after: await publicationRows(entry), events });
	}
	return outcomes;
}

it("ENT-PUB-15 검토한 초안이나 발행본이 바뀌면 지금 보려던 글을 발행할 수 없다", async () => {
	const results = await stalePublicationCases("publish");
	// ENT-PUB-15.1
	expect(results.map((r) => r.code)).toEqual(Array(5).fill("CONFLICT"));
	// ENT-PUB-15.2
	expect(results.map((r) => r.after.draft)).toEqual(results.map((r) => r.before.draft));
	// ENT-PUB-15.3
	expect(results.map((r) => r.after.published)).toEqual(results.map((r) => r.before.published));
	// ENT-PUB-15.4
	expect(results.map((r) => r.after.uses)).toEqual(results.map((r) => r.before.uses));
	// ENT-PUB-15.5
	expect(results.flatMap((r) => r.events)).toEqual([]);
});

it("ENT-UNPUB-6 검토한 작업본이나 발행본이 바뀌면 보아 두었던 글의 발행을 취소하지 못한다", async () => {
	const results = await stalePublicationCases("unpublish");
	// ENT-UNPUB-6.1
	expect(results.map((r) => r.code)).toEqual(Array(5).fill("CONFLICT"));
	// ENT-UNPUB-6.2
	expect(results.map((r) => r.after.draft)).toEqual(results.map((r) => r.before.draft));
	// ENT-UNPUB-6.3
	expect(results.map((r) => r.after.published)).toEqual(results.map((r) => r.before.published));
	// ENT-UNPUB-6.4
	expect(results.map((r) => r.after.uses)).toEqual(results.map((r) => r.before.uses));
	// ENT-UNPUB-6.5
	expect(results.flatMap((r) => r.events)).toEqual([]);
});

/** 필수 입력과 발행쌍 자체의 누락·형식 오류. 나머지 입력은 정확한 검토 값이다. */
function invalidPublicationInputs(valid: Awaited<ReturnType<typeof reviewedSeed>>) {
	const { locale: _locale, ...noLocale } = valid;
	const { expected_version: _draft, ...noDraft } = valid;
	const { expected_published_version: _published, ...noPublished } = valid;
	const { expected_version: _v, expected_published_version: _pv, ...unguarded } = valid;
	const date = dayOf(1).toISOString();
	const legacyPublished = { updated_at: date, published_at: date };
	const bad = ["", "v1:0:1", "v1:01:1", "v1:1:01", "v2:1:1", "v1:1:9223372036854775808", 1, {}];
	return [
		noLocale,
		{ ...valid, locale: "" },
		{ ...valid, locale: 1 },
		noDraft,
		...bad.map((expected_version) => ({ ...valid, expected_version })),
		noPublished,
		...bad.map((expected_published_version) => ({ ...valid, expected_published_version })),
		{ ...unguarded, expected_updated_at: date },
		{ ...unguarded, expected_published: legacyPublished },
		{ ...valid, expected_updated_at: date },
		{ ...valid, expected_published: legacyPublished },
	];
}

async function invalidPublicationCases(action: "publish" | "unpublish") {
	const { monti, entry } = await guardedPost(action === "unpublish");
	const valid = reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true }));
	const before = await publicationRows(entry);
	const results = [];
	for (const input of invalidPublicationInputs(valid)) {
		const code = await codeOf(monti.entries[action](input as typeof valid));
		results.push({ code, rows: await publicationRows(entry) });
	}
	return { before, results };
}

it("ENT-PUB-16 검토한 초안과 발행본의 정보를 빠뜨린 발행 요청은 실행하지 않는다", async () => {
	const { before, results } = await invalidPublicationCases("publish");
	// ENT-PUB-16.1
	expect(results.map((r) => r.code)).toEqual(Array(results.length).fill("BAD_REQUEST"));
	// ENT-PUB-16.2
	expect(results.map((r) => r.rows.draft)).toEqual(Array(results.length).fill(before.draft));
	// ENT-PUB-16.3
	expect(results.map((r) => r.rows.published)).toEqual(Array(results.length).fill({ row: undefined, rels: [] }));
});

it("ENT-UNPUB-7 검토한 초안과 발행본의 정보를 빠뜨린 취소 요청은 실행하지 않는다", async () => {
	const { before, results } = await invalidPublicationCases("unpublish");
	// ENT-UNPUB-7.1
	expect(results.map((r) => r.code)).toEqual(Array(results.length).fill("BAD_REQUEST"));
	// ENT-UNPUB-7.2
	expect(results.map((r) => r.rows.draft)).toEqual(Array(results.length).fill(before.draft));
	// ENT-UNPUB-7.3
	expect(results.map((r) => r.rows.published)).toEqual(Array(results.length).fill(before.published));
});

it("ENT-PUB-17 다른 편집기의 수정이 먼저 저장되면 예전 검토본으로 발행하지 못한다", async () => {
	const { monti, entry, first, second } = await guardedPost();
	const savedByReviewer = (await monti.entries.update({
		id: entry.id,
		locale: entry.locale,
		fields: { title: "내 저장", cover: first, gallery: [first, second] },
	})) as Entry;
	const reviewed = reviewedPublication(savedByReviewer);
	const before = await publicationRows(entry);
	const savedFields = { title: "다른 편집기의 저장", cover: second, gallery: [second] };
	const [saved, rejected] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const output = await tx.entries.update({
					id: entry.id,
					locale: entry.locale,
					fields: savedFields,
					body: imageDoc(second),
				});
				await hold();
				return output as Entry;
			}),
		() => monti.entries.publish(reviewed),
	);
	const current = await publicationRows(entry);
	// ENT-PUB-17.1
	expect([saved.code, rejected.code]).toEqual([null, "CONFLICT"]);
	// ENT-PUB-17.2
	expect(current.draft.row).toMatchObject({
		title: savedFields.title,
		cover: second,
		body: imageDoc(second),
		updated_at: saved.value?.updated_at,
	});
	// ENT-PUB-17.3
	expect(current.published).toEqual(before.published);
});

it("ENT-PUB-18 미발행 글을 두 곳에서 동시에 처음 발행하면 한 곳의 발행만 반영된다", async () => {
	const { monti, entry } = await guardedPost(false);
	const reviewed = reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true }));
	const before = await publicationRows(entry);
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const output = await tx.entries.publish(reviewed);
				await hold();
				return output;
			}),
		() => monti.entries.publish(reviewed),
	);
	const current = await publicationRows(entry);
	// ENT-PUB-18.1
	expect([first.code, second.code]).toEqual([null, "CONFLICT"]);
	// ENT-PUB-18.2
	expect(
		(await dataRows(entry.collection, entry.id)).filter(
			(row) => row.locale === entry.locale && row.status === "published",
		),
	).toEqual([
		{
			...before.draft.row,
			__monti_revision: revisionOf(first.value?.version ?? "").toString(),
			__monti_published_from_revision: revisionOf(reviewed.expected_version).toString(),
			slug: first.value?.slug,
			status: "published",
			published_at: first.value?.published_at,
			updated_at: first.value?.updated_at,
		},
	]);
	// ENT-PUB-18.3
	expect(current.draft.row).toEqual(before.draft.row);
});

it("ENT-UNPUB-8 취소를 준비하는 동안 다른 편집기가 새로운 공개본을 발행하면 그 새 공개본을 내리지 않는다", async () => {
	const { monti, entry, second } = await guardedPost(true, true);
	const reviewed = reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true }));
	const before = await publicationRows(entry);
	const [published, rejected] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const output = await tx.entries.publish(reviewed);
				await hold();
				return output;
			}),
		() => monti.entries.unpublish(reviewed),
	);
	const current = await publicationRows(entry);
	// ENT-UNPUB-8.1
	expect([published.code, rejected.code]).toEqual([null, "CONFLICT"]);
	// ENT-UNPUB-8.2
	expect(current.draft.row).toEqual(before.draft.row);
	// ENT-UNPUB-8.3
	expect(current.published).toEqual({
		row: {
			...before.draft.row,
			__monti_revision: revisionOf(published.value?.version ?? "").toString(),
			__monti_published_from_revision: revisionOf(reviewed.expected_version).toString(),
			status: "published",
			cover: second,
			published_at: published.value?.published_at,
			updated_at: published.value?.updated_at,
		},
		rels: before.draft.rels.map((row) => ({ ...row, status: "published" })),
	});
});

it("ENT-UNPUB-9 동일한 발행 상태를 검토한 두 곳이 동시에 취소하면 한 취소만 반영된다", async () => {
	const { monti, entry } = await guardedPost();
	const reviewed = reviewedPublication(await monti.entries.get({ id: entry.id, locale: entry.locale, draft: true }));
	const before = await publicationRows(entry);
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const output = await tx.entries.unpublish(reviewed);
				await hold();
				return output;
			}),
		() => monti.entries.unpublish(reviewed),
	);
	const current = await publicationRows(entry);
	// ENT-UNPUB-9.1
	expect([first.code, second.code]).toEqual([null, "CONFLICT"]);
	// ENT-UNPUB-9.2
	expect(current.published.row).toBeUndefined();
	// ENT-UNPUB-9.3
	expect(current.draft.row).toEqual(before.draft.row);
});

// ---- 6. 복제 ----

it("ENT-DUP-1 글의 원문 언어 작업본과 미디어 사용처를 새 슬러그의 미발행 글로 복제하고 번역 언어는 복제하지 않는다", async () => {
	const first = await seedMedia();
	const second = await seedMedia();
	const folder = await seedFolder();
	const { entry } = await seedEntryUsing(first, { folder_id: folder, columns: { title: "Draft" } });
	await seedCopy(POSTS, entry.id, "ko", "published", { columns: { title: "Live", cover: first } });
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { cover: second } });
	await seedUse(coverUse(entry.id, second));
	const original = { entry: await entryRow(POSTS, entry.id), data: await dataRows(POSTS, entry.id) };

	const output = await montiOf().entries.duplicate({ id: entry.id, slug: "copy" });

	// ENT-DUP-1.1
	expect({ ...output, id: UUID.test(output.id) && output.id !== entry.id }).toMatchObject({
		id: true,
		collection: POSTS,
		locale: "ko",
		source_locale: "ko",
		folder_id: folder,
		slug: "copy",
		fields: { title: "Draft", cover: first },
		published_at: null,
	});
	// ENT-DUP-1.2
	expect({ entries: (await entryRows(POSTS)).length, data: await dataRows(POSTS, output.id) }).toMatchObject({
		entries: 2,
		data: [{ locale: "ko", status: "draft", slug: "copy", translation_seen: {} }],
	});
	// ENT-DUP-1.3
	expect({ entry: await entryRow(POSTS, entry.id), data: await dataRows(POSTS, entry.id) }).toEqual(original);
	// ENT-DUP-1.4
	expect(await dataRow(POSTS, output.id, "ko", "published")).toBeUndefined();
	// ENT-DUP-1.5
	expect(await useRows("entry", output.id)).toEqual([coverUse(output.id, first)]);
	// ENT-DUP-1.6
	expect(output.version).not.toBe(
		await storedVersion(
			POSTS,
			original.data.find((row) => row.locale === "ko" && row.status === "draft"),
		),
	);
	// ENT-DUP-1.7
	expect(output.published_version).toBeNull();
});

it("ENT-DUP-2 슬러그를 생략하고 복제하면 겹치지 않는 `-copy` 슬러그를 붙이고 원본 슬러그가 비어 있으면 비워 둔다", async () => {
	const hello = await seedEntry({ slug: "hello" });
	await seedEntry({ slug: "hello-copy" });
	await seedEntry({ slug: "hello-copy-2" });
	const untitled = await seedEntry({ slug: null });
	const monti = montiOf();

	const first = await monti.entries.duplicate({ id: hello.id });
	const second = await monti.entries.duplicate({ id: untitled.id });

	// ENT-DUP-2.1
	expect({ slug: first.slug, row: await dataRow(POSTS, first.id, "ko", "draft") }).toMatchObject({
		slug: "hello-copy-3",
		row: { slug: "hello-copy-3" },
	});
	// ENT-DUP-2.2
	expect(second.slug).toBeNull();
});

it("ENT-DUP-4 슬러그 형식이 맞지 않으면 글을 복제할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-DUP-4.1
	await expect(montiOf().entries.duplicate({ id: entry.id, slug: "hello world" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-DUP-4.2
	expect(rowIds(await entryRows(POSTS))).toEqual([entry.id]);
});

it("ENT-DUP-5 이미 쓰이고 있는 슬러그로는 글을 복제할 수 없다", async () => {
	const entry = await seedEntry({ slug: "hello" });

	// ENT-DUP-5.1
	await expect(montiOf().entries.duplicate({ id: entry.id, slug: "hello" })).rejects.toMatchObject({
		code: "CONFLICT",
	});
	// ENT-DUP-5.2
	expect(rowIds(await entryRows(POSTS))).toEqual([entry.id]);
});

it("ENT-DUP-6 휴지통에 있는 글은 복제할 수 없다", async () => {
	const entry = await seedEntry({ trashed: true });

	// ENT-DUP-6.1
	await expect(montiOf().entries.duplicate({ id: entry.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
	// ENT-DUP-6.2
	expect(rowIds(await entryRows(POSTS))).toEqual([entry.id]);
});

it("ENT-DUP-7 원문 작업본의 필드나 본문이 휴지통에 있는 대상을 참조하고 있으면 복제할 수 없다", async () => {
	const cover = await seedMedia();
	const topic = await seedEntry({ collection: TOPICS });
	const image = await seedMedia();
	const withMedia = await seedEntry({ columns: { cover } });
	const withRelation = await seedEntry({ columns: { topic: topic.id } });
	const withBody = await seedEntry({ columns: { body: JSON.stringify(imageDoc(image)) } });
	await trashMedia(cover);
	await trashEntry(TOPICS, topic.id);
	await trashMedia(image);

	const codes = [
		await codeOf(montiOf().entries.duplicate({ id: withMedia.id })),
		await codeOf(montiOf().entries.duplicate({ id: withRelation.id })),
		await codeOf(montiOf().entries.duplicate({ id: withBody.id })),
	];

	// ENT-DUP-7.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// ENT-DUP-7.2
	expect(rowIds(await entryRows(POSTS))).toEqual(sortedIds([withMedia.id, withRelation.id, withBody.id]));
});

// ---- 7. 참조 교체 ----

/** 같은 `topics` 컬렉션의 옛 글과 새 글. */
async function seedTopicPair(trashed: { old?: boolean; into?: boolean } = {}) {
	const old = await seedEntry({ collection: TOPICS, trashed: trashed.old });
	const into = await seedEntry({ collection: TOPICS, trashed: trashed.into });
	return { old, into };
}

it("ENT-DUP-8 같은 글을 슬러그 없이 동시에 두 번 복제하면 서로 다른 번호의 슬러그를 배정받는다", async () => {
	const source = await seedEntry({ slug: "hello" });

	// 첫 복제가 비어 있는 번호 슬러그를 확인한 직후 멈춘 동안 두 번째 복제가 시작된다.
	const [first, second] = await overlap(
		db,
		(hold) => heldMonti(/"d"\."slug" like \$/, hold).entries.duplicate({ id: source.id }),
		() => montiOf().entries.duplicate({ id: source.id }),
	);
	const slugs = [];
	for (const copy of [first.value, second.value]) {
		if (copy !== undefined) slugs.push((await dataRow(POSTS, copy.id, "ko", "draft"))?.slug);
	}

	// ENT-DUP-8.1
	expect([first.code, second.code]).toEqual([null, null]);
	// ENT-DUP-8.2
	expect(slugs.sort()).toEqual(["hello-copy", "hello-copy-2"]);
});

it("ENT-REF-1 다른 글들이 가리키던 대상을 작업본과 발행본 모두 새 대상으로 바꾸고 옛 글은 그대로 둔다", async () => {
	const { old, into } = await seedTopicPair();
	const post = await seedEntry({ columns: { title: "Draft", topic: old.id } });
	const published = await seedCopy(POSTS, post.id, "ko", "published", {
		slug: "live",
		columns: { title: "Live", topic: old.id },
	});

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });

	// ENT-REF-1.1
	expect(output).toEqual({ from_id: old.id, into_id: into.id, updated_ids: [post.id] });
	// ENT-REF-1.2
	expect({
		draft: (await dataRow(POSTS, post.id, "ko", "draft"))?.topic,
		published: (await dataRow(POSTS, post.id, "ko", "published"))?.topic,
	}).toEqual({ draft: into.id, published: into.id });
	// ENT-REF-1.3
	expect(await dataRow(POSTS, post.id, "ko", "published")).toMatchObject({
		title: "Live",
		slug: published.slug,
		published_at: PUBLISHED_AT,
	});
	// ENT-REF-1.4
	expect((await entryRow(TOPICS, old.id)).trashed_at).toBeNull();
});

it("ENT-REF-2 여러 개를 고르는 관계 필드에 바꿀 대상이 이미 들어 있으면 먼저 등장한 위치 하나만 남긴다", async () => {
	const { old, into } = await seedTopicPair();
	const other = await seedEntry({ collection: TOPICS });
	const page = await seedEntry({
		collection: PAGES,
		rels: [{ path: "topic", column: "topics_id", ids: [old.id, other.id, into.id] }],
	});

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });

	// ENT-REF-2.1
	expect(output.updated_ids).toEqual([page.id]);
	// ENT-REF-2.2
	expect((await relsRows(PAGES, page.id, "topics_id")).map(({ position, id }) => ({ position, id }))).toEqual([
		{ position: 0, id: into.id },
		{ position: 1, id: other.id },
	]);
});

it("ENT-REF-3 조건부 필드 안에 들어 있는 관계 참조도 함께 바꾼다", async () => {
	const { old, into } = await seedTopicPair();
	const note = await seedEntry({ collection: NOTES, columns: { kind: "link", kind__link__topic: old.id } });

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });

	// ENT-REF-3.1
	expect(output.updated_ids).toEqual([note.id]);
	// ENT-REF-3.2
	expect((await dataRow(NOTES, note.id, "ko", "draft"))?.kind__link__topic).toBe(into.id);
});

it("ENT-REF-4 휴지통에 있는 다른 글이 가리키던 참조도 함께 바꾼다", async () => {
	const { old, into } = await seedTopicPair();
	const trashed = await seedEntry({ columns: { topic: old.id }, trashed: true });

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });

	// ENT-REF-4.1
	expect(output.updated_ids).toEqual([trashed.id]);
	// ENT-REF-4.2
	expect((await dataRow(POSTS, trashed.id, "ko", "draft"))?.topic).toBe(into.id);
});

it("ENT-REF-5 옛 글이 이미 휴지통에 있어도 다른 글의 참조를 새 글로 바꿀 수 있다", async () => {
	const { old, into } = await seedTopicPair({ old: true });
	const post = await seedEntry({ columns: { topic: old.id } });

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });

	// ENT-REF-5.1
	expect(output.updated_ids).toEqual([post.id]);
	// ENT-REF-5.2
	expect((await dataRow(POSTS, post.id, "ko", "draft"))?.topic).toBe(into.id);
});

it("ENT-REF-6 글의 참조를 자기 자신으로 바꿀 수는 없다", async () => {
	const topic = await seedEntry({ collection: TOPICS });

	// ENT-REF-6.1
	await expect(montiOf().entries.replaceReferences({ from_id: topic.id, into_id: topic.id })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
});

it("ENT-REF-7 서로 다른 컬렉션의 글끼리는 참조를 바꿀 수 없다", async () => {
	const old = await seedEntry({ collection: TOPICS });
	const into = await seedEntry({ collection: PAGES });

	// ENT-REF-7.1
	await expect(montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
});

it("ENT-REF-8 바꿀 새 글이 휴지통에 있으면 아무 참조도 바꾸지 않고 거절한다", async () => {
	const { old, into } = await seedTopicPair({ into: true });
	const post = await seedEntry({ columns: { topic: old.id } });

	// ENT-REF-8.1
	await expect(montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-REF-8.2
	expect((await dataRow(POSTS, post.id, "ko", "draft"))?.topic).toBe(old.id);
});

it("ENT-REF-9 여러 언어가 있는 글의 참조를 바꾸면 모든 언어의 작업본과 발행본을 고치고 글 ID는 한 번만 돌려준다", async () => {
	const { old, into } = await seedTopicPair();
	const post = await seedEntry({ columns: { topic: old.id } });
	await seedCopy(POSTS, post.id, "ko", "published", { columns: { topic: old.id } });
	await seedCopy(POSTS, post.id, "en", "draft", { columns: { topic: old.id } });
	await seedCopy(POSTS, post.id, "en", "published", { columns: { topic: old.id } });

	const output = await montiOf().entries.replaceReferences({ from_id: old.id, into_id: into.id });
	const topics = async (status: string) =>
		(await dataRows(POSTS, post.id)).filter((row) => row.status === status).map((row) => row.topic);

	// ENT-REF-9.1
	expect(output.updated_ids).toEqual([post.id]);
	// ENT-REF-9.2
	expect(await topics("draft")).toEqual([into.id, into.id]);
	// ENT-REF-9.3
	expect(await topics("published")).toEqual([into.id, into.id]);
});

it("ENT-REF-10 존재하지 않는 글 ID로는 참조를 바꿀 수 없다", async () => {
	const topic = await seedEntry({ collection: TOPICS });
	const monti = montiOf();

	const codes = [
		await codeOf(monti.entries.replaceReferences({ from_id: randomUUID(), into_id: topic.id })),
		await codeOf(monti.entries.replaceReferences({ from_id: topic.id, into_id: randomUUID() })),
	];

	// ENT-REF-10.1
	expect(codes).toEqual(["NOT_FOUND", "NOT_FOUND"]);
});

it("ENT-REF-12 교체할 참조를 확인한 뒤 교체가 적용되기 전에 추가된 참조도 함께 바뀐다", async () => {
	const [oldAuthor, newAuthor] = [await seedEntry({ collection: TOPICS }), await seedEntry({ collection: TOPICS })];
	const page = await seedEntry({ collection: PAGES });

	// 참조 교체가 대상 컬렉션을 확인한 직후 잠금 전에 멈춘 동안 옛 작성자를 넣는 다건 관계 수정이 커밋된다.
	const [replace, update] = await overlap(
		db,
		(hold) =>
			heldMonti(/select "id", "trashed_at" from "topics"/, hold).entries.replaceReferences({
				from_id: oldAuthor.id,
				into_id: newAuthor.id,
			}),
		() => montiOf().entries.update({ id: page.id, fields: { topic: [oldAuthor.id] } }),
		{ commits: true },
	);

	// ENT-REF-12.1
	expect([replace.code, update.code]).toEqual([null, null]);
	// ENT-REF-12.2
	expect((await relsRows(PAGES, page.id, "topics_id")).map((rel) => rel.id)).toEqual([newAuthor.id]);
});

// ---- 8. 언어 추가 ----

it("ENT-REF-13 참조를 실제 교체한 사본만 버전과 날짜가 바뀌며 기존 미발행 수정 상태가 보존된다", async () => {
	const monti = montiOf();
	const pairs = [
		[true, false],
		[false, true],
		[true, true],
		[false, false],
	] as const;
	const baseTime = dayOf(1);
	const results = [];
	for (const state of ["published", "changed", "draft"] as const) {
		for (const [draftTouched, liveTouched] of state === "draft"
			? ([
					[true, false],
					[false, false],
				] as const)
			: pairs) {
			const { old, into } = await seedTopicPair();
			const neutral = await seedEntry({ collection: TOPICS });
			const seed = (target: string, updated_at: Date) => ({
				columns: { title: "참조 글", topic: target, layout: "hero", layout__hero__link: target, updated_at },
				rels: [{ path: "related", column: "topics_id", ids: [target] }],
			});
			const row = await seedEntry(
				seed(draftTouched ? old.id : neutral.id, state === "changed" ? new Date(baseTime.getTime() + 1) : baseTime),
			);
			if (state !== "draft")
				await seedCopy(POSTS, row.id, "ko", "published", seed(liveTouched ? old.id : neutral.id, baseTime));
			const read = async () => ({
				draft: await monti.entries.get({ id: row.id, draft: true }),
				live: state !== "draft" ? await monti.entries.get({ id: row.id }) : null,
			});
			const before = await read();
			await monti.entries.replaceReferences({ from_id: old.id, into_id: into.id });
			const after = await read();
			const codes = [];
			if (draftTouched)
				codes.push(
					await codeOf(
						monti.entries.update({ id: row.id, fields: { title: "옛 탭" }, expected_version: before.draft.version }),
					),
				);
			if (draftTouched || liveTouched)
				codes.push(await codeOf(monti.entries.publish(reviewedPublication(before.draft))));
			results.push({ state, draftTouched, liveTouched, before, after, into: into.id, neutral: neutral.id, codes });
		}
	}
	const copies = results.flatMap((one) => [
		{
			touched: one.draftTouched,
			before: one.before.draft,
			after: one.after.draft,
			wanted: one.draftTouched ? one.into : one.neutral,
		},
		...(one.before.live !== null && one.after.live !== null
			? [
					{
						touched: one.liveTouched,
						before: one.before.live,
						after: one.after.live,
						wanted: one.liveTouched ? one.into : one.neutral,
					},
				]
			: []),
	]);
	const changed = copies.filter((one) => one.touched);
	const unchanged = copies.filter((one) => !one.touched);
	// ENT-REF-13.1
	expect(
		changed.map((one) => [
			laterVersion(one.after.version, one.before.version),
			one.after.fields.topic,
			one.after.fields.related,
			(one.after.fields.layout as { fields: Record<string, unknown> }).fields.link,
		]),
	).toEqual(changed.map((one) => [true, one.wanted, [one.wanted], one.wanted]));
	// ENT-REF-13.2
	expect(changed.map((one) => one.after.updated_at > one.before.updated_at)).toEqual(changed.map(() => true));
	// ENT-REF-13.3
	expect(unchanged.map((one) => [one.after.version, one.after.updated_at])).toEqual(
		unchanged.map((one) => [one.before.version, one.before.updated_at]),
	);
	// ENT-REF-13.4
	expect(copies.map((one) => [one.after.created_at, one.after.published_at])).toEqual(
		copies.map((one) => [one.before.created_at, one.before.published_at]),
	);
	const synced = results.filter((one) => one.state === "published");
	// ENT-REF-13.5
	expect(synced.map((one) => [one.before.draft.locales.ko, one.after.draft.locales.ko])).toEqual(
		synced.map((one) => ["published", one.draftTouched && !one.liveTouched ? "changed" : "published"]),
	);
	const rest = results.filter((one) => one.state !== "published");
	// ENT-REF-13.6
	expect(rest.map((one) => [one.before.draft.locales.ko, one.after.draft.locales.ko])).toEqual(
		rest.map((one) => [one.state, one.state]),
	);
	// ENT-REF-13.7
	expect(results.map((one) => one.codes)).toEqual(
		results.map((one) =>
			Array(Number(one.draftTouched) + Number(one.draftTouched || one.liveTouched)).fill("CONFLICT"),
		),
	);
});

it("ENT-LOC-1 활성 글에 비원문 언어를 추가할 때 슬러그를 생략하면 원문 언어의 슬러그를 기본으로 복사한다", async () => {
	const folder = await seedFolder({ scope: NOTES });
	const entry = await seedEntry({ collection: NOTES, slug: "open-notice", folder_id: folder, columns: FILLED_NOTE });

	const output = await montiOf().entries.addLocale({ id: entry.id, locale: "en" });

	// ENT-LOC-1.1
	expect(output).toMatchObject({
		id: entry.id,
		collection: NOTES,
		locale: "en",
		source_locale: "ko",
		folder_id: folder,
		slug: "open-notice",
		fields: {},
		published_at: null,
	});
	// ENT-LOC-1.2
	expect(await dataRow(NOTES, entry.id, "en", "draft")).toMatchObject({ slug: "open-notice", translation_seen: {} });
	// ENT-LOC-1.3
	expect(await dataRow(NOTES, entry.id, "en", "published")).toBeUndefined();
	// ENT-LOC-1.4
	expect(output.version).not.toBe(await storedVersion(NOTES, await dataRow(NOTES, entry.id, "ko", "draft")));
	// ENT-LOC-1.5
	expect(output.published_version).toBeNull();
});

it("ENT-LOC-2 필드나 본문을 담아 언어를 추가하면 글 전체 언어 기준으로 미디어 사용처를 갱신한다", async () => {
	const first = await seedMedia();
	const second = await seedMedia();
	const { entry } = await seedEntryUsing(first);
	const fields = { cover: second };

	const output = await montiOf().entries.addLocale({ id: entry.id, locale: "en", fields });

	// ENT-LOC-2.1
	expect(output.fields).toEqual(fields);
	// ENT-LOC-2.2
	expect(await useRows("entry", entry.id)).toEqual(
		[coverUse(entry.id, first), coverUse(entry.id, second)].sort((a, b) => a.media_id.localeCompare(b.media_id)),
	);
});

it("ENT-LOC-3 스키마에 없는 언어 코드는 추가할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-LOC-3.1
	await expect(montiOf().entries.addLocale({ id: entry.id, locale: "ja" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-LOC-3.2
	expect(await dataRow(POSTS, entry.id, "ja", "draft")).toBeUndefined();
});

it("ENT-LOC-4 이미 있는 언어는 다시 추가할 수 없다", async () => {
	const entry = await seedEntry();
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { title: "En" } });
	const before = await dataRow(POSTS, entry.id, "en", "draft");

	// ENT-LOC-4.1
	await expect(montiOf().entries.addLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "CONFLICT",
	});
	// ENT-LOC-4.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toEqual(before);
});

it("ENT-LOC-5 같은 컬렉션·언어의 다른 활성 글과 슬러그가 겹치면 언어를 추가할 수 없다", async () => {
	const first = await seedEntry();
	await seedCopy(POSTS, first.id, "en", "draft", { slug: "hello" });
	const second = await seedEntry();

	// ENT-LOC-5.1
	await expect(montiOf().entries.addLocale({ id: second.id, locale: "en", slug: "hello" })).rejects.toMatchObject({
		code: "CONFLICT",
	});
	// ENT-LOC-5.2
	expect(await dataRow(POSTS, second.id, "en", "draft")).toBeUndefined();
});

it("ENT-LOC-6 슬러그 형식이 맞지 않으면 언어를 추가할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-LOC-6.1
	await expect(montiOf().entries.addLocale({ id: entry.id, locale: "en", slug: "hello world" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-LOC-6.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toBeUndefined();
});

it("ENT-LOC-7 필드의 타입이나 제약에 어긋난 값으로는 언어를 추가할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-LOC-7.1
	await expect(
		montiOf().entries.addLocale({ id: entry.id, locale: "en", fields: { views: "3" } }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-LOC-7.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toBeUndefined();
});

it("ENT-LOC-8 휴지통에 있는 글에는 언어를 추가할 수 없다", async () => {
	const entry = await seedEntry({ trashed: true });

	// ENT-LOC-8.1
	await expect(montiOf().entries.addLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-LOC-8.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toBeUndefined();
});

it("ENT-LOC-9 휴지통에 있는 대상을 참조해 언어를 추가할 수 없다", async () => {
	const entry = await seedEntry();
	const trashed = await seedMedia(true);

	// ENT-LOC-9.1
	await expect(
		montiOf().entries.addLocale({ id: entry.id, locale: "en", fields: { cover: trashed } }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENT-LOC-9.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toBeUndefined();
});

// ---- 9. 언어 삭제 ----

it("ENT-LOC-10 한 글에 같은 번역 언어를 동시에 두 번 추가하면 한 건만 성공하고 나머지는 거절된다", async () => {
	const entry = await seedEntry();
	const inputs = [
		{ id: entry.id, locale: "en", fields: { title: "First" } },
		{ id: entry.id, locale: "en", fields: { title: "Second" } },
	];

	// 첫 추가가 `"en"` 작업본이 없음을 확인한 직후 멈춘 동안 두 번째 추가가 시작된다.
	const [first, second] = await overlap(
		db,
		(hold) => heldMonti(/^select "locale" from "posts_data"/, hold).entries.addLocale(inputs[0]),
		() => montiOf().entries.addLocale(inputs[1]),
	);
	const winner = first.code === null ? inputs[0] : inputs[1];

	// ENT-LOC-10.1
	expect([first.code, second.code].sort()).toEqual(["CONFLICT", null]);
	// ENT-LOC-10.2
	expect((await dataRow(POSTS, entry.id, "en", "draft"))?.title).toBe(winner.fields.title);
});

it("ENT-RLOC-1 비원문 언어를 즉시 삭제하면 발행본도 함께 지워지고 남은 언어 기준으로 미디어 사용처를 갱신한다", async () => {
	const [first, second, third] = [await seedMedia(), await seedMedia(), await seedMedia()];
	const ko = {
		rels: [{ path: "gallery", column: "media_id", ids: [first] }],
		columns: { body: JSON.stringify(imageDoc(third)) },
	};
	const en = [{ path: "gallery", column: "media_id", ids: [first, second] }];
	const entry = await seedEntry(ko);
	await seedCopy(POSTS, entry.id, "ko", "published", ko);
	await seedCopy(POSTS, entry.id, "en", "draft", { rels: en });
	await seedCopy(POSTS, entry.id, "en", "published", { rels: en });
	for (const media_id of [first, second])
		await seedUse({ media_id, source_kind: "entry", source_id: entry.id, field_path: "gallery" });
	// 세 번째 미디어를 휴지통에서 영구 삭제했다: `media` 행이 없고 본문의 참조만 남았다.
	await db.deleteFrom("media").where("id", "=", third).execute();
	const kept = {
		entry: await entryRow(POSTS, entry.id),
		ko: (await dataRows(POSTS, entry.id)).filter((row) => row.locale === "ko"),
	};

	const output = await montiOf().entries.removeLocale({ id: entry.id, locale: "en" });

	// ENT-RLOC-1.1
	expect(output).toEqual({ id: entry.id, locale: "en" });
	// ENT-RLOC-1.2
	expect((await dataRows(POSTS, entry.id)).filter((row) => row.locale === "en")).toEqual([]);
	// ENT-RLOC-1.3
	expect({ entry: await entryRow(POSTS, entry.id), ko: await dataRows(POSTS, entry.id) }).toEqual(kept);
	// ENT-RLOC-1.4
	expect((await useRows("entry", entry.id)).map((use) => use.media_id)).toEqual([first]);
});

it("ENT-RLOC-2 아직 발행하지 않은 비원문 언어도 즉시 삭제할 수 있다", async () => {
	const entry = await seedEntry();
	await seedCopy(POSTS, entry.id, "en", "draft");
	const kept = { entry: await entryRow(POSTS, entry.id), ko: await dataRow(POSTS, entry.id, "ko", "draft") };

	const output = await montiOf().entries.removeLocale({ id: entry.id, locale: "en" });

	// ENT-RLOC-2.1
	expect(output).toEqual({ id: entry.id, locale: "en" });
	// ENT-RLOC-2.2
	expect({
		en: await dataRow(POSTS, entry.id, "en", "draft"),
		ko: await dataRow(POSTS, entry.id, "ko", "draft"),
		entry: await entryRow(POSTS, entry.id),
	}).toEqual({ en: undefined, ...kept });
});

it("ENT-RLOC-3 원문 언어는 바로 삭제할 수 없다", async () => {
	const entry = await seedEntry();
	await seedCopy(POSTS, entry.id, "en", "draft");
	const before = { entry: await entryRow(POSTS, entry.id), data: await dataRows(POSTS, entry.id) };

	// ENT-RLOC-3.1
	await expect(montiOf().entries.removeLocale({ id: entry.id, locale: "ko" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// ENT-RLOC-3.2
	expect({ entry: await entryRow(POSTS, entry.id), data: await dataRows(POSTS, entry.id) }).toEqual(before);
});

it("ENT-RLOC-4 글에 없는 언어는 삭제할 수 없다", async () => {
	const entry = await seedEntry();
	const before = await dataRow(POSTS, entry.id, "ko", "draft");

	// ENT-RLOC-4.1
	await expect(montiOf().entries.removeLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-RLOC-4.2
	expect(await dataRow(POSTS, entry.id, "ko", "draft")).toEqual(before);
});

it("ENT-RLOC-5 휴지통에 있는 글의 언어는 삭제할 수 없다", async () => {
	const entry = await seedEntry({ trashed: true });
	await seedCopy(POSTS, entry.id, "en", "draft");
	const before = await dataRow(POSTS, entry.id, "en", "draft");

	// ENT-RLOC-5.1
	await expect(montiOf().entries.removeLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-RLOC-5.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toEqual(before);
});

// ---- 10. 원문 언어 변경 ----

/** `ko` 원문 작업본과 발행할 수 있는 `en` 번역 언어 작업본을 가진 `posts` 활성 글. */
async function seedTranslatedEntry() {
	const entry = await seedEntry({ columns: { title: "한국어 제목" } });
	await seedCopy(POSTS, entry.id, "en", "draft", { columns: { title: "English title" } });
	return entry;
}

it("ENT-RLOC-6 번역 언어 삭제가 원문 언어 변경보다 먼저 반영되면 원문 변경이 거절되고 기존 원문 작업본이 유지된다", async () => {
	const entry = await seedTranslatedEntry();

	// 원문 언어 변경이 `"en"` 작업본을 확인한 직후 멈춘 동안 `"en"` 삭제가 커밋된다.
	const [source, removal] = await overlap(
		db,
		(hold) => heldMonti(OWNER_READ, hold).entries.setSourceLocale({ id: entry.id, locale: "en" }),
		() => montiOf().entries.removeLocale({ id: entry.id, locale: "en" }),
		{ commits: true },
	);

	// ENT-RLOC-6.1
	expect([source.code, removal.code]).toEqual(["NOT_FOUND", null]);
	// ENT-RLOC-6.2
	expect({
		source_locale: (await entryRow(POSTS, entry.id)).source_locale,
		ko: (await dataRow(POSTS, entry.id, "ko", "draft")) !== undefined,
	}).toEqual({ source_locale: "ko", ko: true });
});

it("ENT-RLOC-7 번역 언어를 삭제하는 동안 그 언어의 수정이 겹쳐도 지운 언어가 되살아나지 않는다", async () => {
	const entry = await seedTranslatedEntry();

	// `"en"` 수정이 작업본을 읽은 직후 멈춘 동안 `"en"` 삭제가 커밋된다.
	const [update, removal] = await overlap(
		db,
		(hold) =>
			heldMonti(OWNER_READ, hold).entries.update({ id: entry.id, locale: "en", fields: { title: "New title" } }),
		() => montiOf().entries.removeLocale({ id: entry.id, locale: "en" }),
		{ commits: true },
	);

	// ENT-RLOC-7.1
	expect([update.code, removal.code]).toEqual(["NOT_FOUND", null]);
	// ENT-RLOC-7.2
	expect(await dataRow(POSTS, entry.id, "en", "draft")).toBeUndefined();
});

it("ENT-RLOC-8 번역 언어를 삭제하는 동안 그 언어의 발행이 겹쳐도 발행본만 남지 않는다", async () => {
	const entry = await seedTranslatedEntry();

	// `"en"` 발행이 작업본을 읽은 직후 멈춘 동안 `"en"` 삭제가 커밋된다.
	const reviewed = reviewedPublication(await montiOf().entries.get({ id: entry.id, locale: "en", draft: true }));
	const [publish, removal] = await overlap(
		db,
		(hold) => heldMonti(OWNER_READ, hold).entries.publish(reviewed),
		() => montiOf().entries.removeLocale({ id: entry.id, locale: "en" }),
		{ commits: true },
	);

	// ENT-RLOC-8.1
	expect([publish.code, removal.code]).toEqual(["NOT_FOUND", null]);
	// ENT-RLOC-8.2
	expect((await dataRows(POSTS, entry.id)).filter((row) => row.locale === "en")).toEqual([]);
});

it("ENT-RLOC-9 삭제한 언어를 실제 새로 만들면 옛 편집 버전을 사용할 수 없다", async () => {
	const monti = montiOf();
	const media = await seedMedia();
	const source = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "source",
		fields: { title: "원문" },
	});
	const old = await monti.entries.addLocale({
		id: source.id,
		locale: "en",
		slug: "translation",
		fields: { title: "Old", gallery: [media] },
	});
	await monti.entries.removeLocale({ id: source.id, locale: "en" });
	const fresh = await monti.entries.addLocale({
		id: source.id,
		locale: "en",
		slug: "translation",
		fields: { title: "Fresh", gallery: [media] },
	});
	const before = await publicationRows(fresh);
	const codes = [
		await codeOf(
			monti.entries.update({ id: source.id, locale: "en", fields: { title: "옛 탭" }, expected_version: old.version }),
		),
		await codeOf(monti.entries.publish(reviewedPublication(old))),
	];
	// ENT-RLOC-9.1
	expect(fresh.version).not.toBe(old.version);
	// ENT-RLOC-9.2
	expect(codes).toEqual(["CONFLICT", "CONFLICT"]);
	// ENT-RLOC-9.3
	expect(await publicationRows(fresh)).toEqual(before);
});

it("ENT-SRC-1 기준 언어를 다른 언어로 바꾸면 원문 언어가 바뀌고 그 글의 모든 언어 번역 추적 기록이 초기화된다", async () => {
	const seen = { "fields.title": "Draft" };
	const { entry } = await seedPublishedEntry();
	await tables
		.updateTable(`${POSTS}_data`)
		.set({ translation_seen: JSON.stringify(seen) })
		.where("entry_id", "=", entry.id)
		.where("status", "=", "published")
		.execute();
	const en = await seedCopy(POSTS, entry.id, "en", "draft", { columns: { title: "En" }, translation_seen: seen });
	const enPublished = await seedCopy(POSTS, entry.id, "en", "published", {
		published_at: new Date("2026-11-07T00:00:00.000Z"),
		translation_seen: seen,
	});
	await seedCopy(POSTS, entry.id, "ja", "draft", { translation_seen: seen });
	const other = await seedEntry({ translation_seen: seen });
	const published = (await dataRows(POSTS, entry.id)).filter((row) => row.status === "published");

	const output = await montiOf().entries.setSourceLocale({ id: entry.id, locale: "en" });

	// ENT-SRC-1.1
	expect(output).toMatchObject({
		id: entry.id,
		collection: POSTS,
		folder_id: null,
		slug: en.slug,
		fields: { title: "En" },
		published_at: enPublished.published_at,
		locale: "en",
		source_locale: "en",
	});
	// ENT-SRC-1.2
	expect((await entryRow(POSTS, entry.id)).source_locale).toBe("en");
	// ENT-SRC-1.3
	expect(
		(await dataRows(POSTS, entry.id)).filter((row) => row.status === "draft").map((row) => row.translation_seen),
	).toEqual([{}, {}, {}]);
	// ENT-SRC-1.4
	expect({
		published: (await dataRows(POSTS, entry.id)).filter((row) => row.status === "published"),
		other: (await dataRow(POSTS, other.id, "ko", "draft"))?.translation_seen,
	}).toEqual({ published, other: seen });
});

it("ENT-SRC-2 이미 원문 언어인 언어를 다시 지정하면 번역 추적 기록을 유지한 채 그대로 돌려준다", async () => {
	const seen = { "fields.title": "Ko" };
	const entry = await seedEntry({ columns: { title: "Ko" } });
	await seedCopy(POSTS, entry.id, "en", "draft", { translation_seen: seen });

	const output = await montiOf().entries.setSourceLocale({ id: entry.id, locale: "ko" });

	// ENT-SRC-2.1
	expect(output).toMatchObject({
		id: entry.id,
		collection: POSTS,
		folder_id: null,
		slug: entry.slug,
		fields: { title: "Ko" },
		published_at: null,
		locale: "ko",
		source_locale: "ko",
	});
	// ENT-SRC-2.2
	expect((await dataRow(POSTS, entry.id, "en", "draft"))?.translation_seen).toEqual(seen);
});

it("ENT-SRC-3 글에 없는 언어는 원문 언어로 지정할 수 없다", async () => {
	const entry = await seedEntry();

	// ENT-SRC-3.1
	await expect(montiOf().entries.setSourceLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-SRC-3.2
	expect((await entryRow(POSTS, entry.id)).source_locale).toBe("ko");
});

it("ENT-SRC-4 휴지통에 있는 글은 원문 언어를 바꿀 수 없다", async () => {
	const seen = { "fields.title": "Ko" };
	const entry = await seedEntry({ trashed: true });
	await seedCopy(POSTS, entry.id, "en", "draft", { translation_seen: seen });

	// ENT-SRC-4.1
	await expect(montiOf().entries.setSourceLocale({ id: entry.id, locale: "en" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
	// ENT-SRC-4.2
	expect({
		source_locale: (await entryRow(POSTS, entry.id)).source_locale,
		translation_seen: (await dataRow(POSTS, entry.id, "en", "draft"))?.translation_seen,
	}).toEqual({ source_locale: "ko", translation_seen: seen });
});

it("ENT-SRC-5 원문 언어 변경이 번역 언어 삭제보다 먼저 반영되면 삭제가 거절되고 새 원문 작업본이 유지된다", async () => {
	const entry = await seedTranslatedEntry();

	// `"en"` 삭제가 `"en"`이 원문 언어가 아님을 확인한 직후 멈춘 동안 원문 언어 변경이 커밋된다.
	const [removal, source] = await overlap(
		db,
		(hold) => heldMonti(OWNER_READ, hold).entries.removeLocale({ id: entry.id, locale: "en" }),
		() => montiOf().entries.setSourceLocale({ id: entry.id, locale: "en" }),
		{ commits: true },
	);

	// ENT-SRC-5.1
	expect([removal.code, source.code]).toEqual(["BAD_REQUEST", null]);
	// ENT-SRC-5.2
	expect({
		source_locale: (await entryRow(POSTS, entry.id)).source_locale,
		en: (await dataRow(POSTS, entry.id, "en", "draft")) !== undefined,
	}).toEqual({ source_locale: "en", en: true });
});

it("MED-READ-10 글의 모든 언어 작업본과 발행본이 참조하는 미디어를 함께 사용처로 기록한다", async () => {
	const a = await seedMedia();
	const b = await seedMedia();
	const monti = createMonti(db, { entries, media }, [], {
		schema: SCHEMA,
		config: { ...CONFIG, storage: createMemoryStorage() },
		schemaFile: "unused-schema-file",
		configFile: "unused-config-file",
	});
	const fields = (id: string) => ({
		title: "원문",
		cover: id,
		gallery: [id],
		layout: { option: "hero", fields: { image: id, photos: [id] } },
	});
	const body = (id: string) => ({
		blocks: [
			{
				id: "q1",
				type: "quote",
				children: [
					{ id: "i1", type: "image", attrs: { mediaId: id } },
					{ id: "g1", type: "gallery", attrs: { mediaIds: [id] } },
				],
			},
		],
	});
	const entry = await monti.entries.create({
		collection: POSTS,
		locale: "ko",
		slug: "hello",
		fields: fields(a),
		body: body(a),
	});
	const en = await monti.entries.addLocale({
		id: entry.id,
		locale: "en",
		slug: "hello-en",
		fields: { title: "Translation", cover: a },
	});
	await monti.entries.publish(reviewedPublication(entry));
	await monti.entries.publish(reviewedPublication(en));
	const koDraft = (await monti.entries.update({
		id: entry.id,
		locale: "ko",
		fields: fields(b),
		body: body(b),
	})) as Entry;
	const enDraft = (await monti.entries.update({
		id: entry.id,
		locale: "en",
		fields: { title: "Translation", cover: b },
	})) as Entry;
	const uses = async (id: string) =>
		(await monti.media.get({ id })).uses.sort((left, right) => left.field_path.localeCompare(right.field_path));
	const expected = (paths: string[]) =>
		paths.map((field_path) => ({ source_kind: "entry", source_id: entry.id, field_path }));
	const all = expected(["body", "cover", "gallery", "layout.hero.image", "layout.hero.photos"]);
	// MED-READ-10.1
	expect([await uses(a), await uses(b)]).toEqual([all, all]);
	await monti.entries.publish(reviewedPublication(koDraft));
	// MED-READ-10.2
	expect([await uses(a), await uses(b)]).toEqual([expected(["cover"]), all]);
	await monti.entries.unpublish(reviewedPublication(enDraft));
	// MED-READ-10.3
	expect([await uses(a), await uses(b)]).toEqual([[], all]);
});
