import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { columnsOf, createTestDatabase, type TestDatabase, tableExists } from "../../__test__/database";
import { createMemoryStorage } from "../../__test__/memory-storage";
import { reviewedPublication } from "../../__test__/publication";
import { codeOf, overlap } from "../../__test__/race";
import {
	changedFlag,
	changedPath,
	compatibleVariants,
	copyClocks,
	copyMetadata,
	copyRowsOf,
	copyState,
	displaySchema,
	expectedSemantic,
	generationAdvanced,
	internalCopies,
	keptValues,
	logicalText,
	noOld,
	observedVersions,
	postsSchema,
	rawVersions,
	readDraft,
	registryOf,
	rejectedReviews,
	relationRowsOf,
	reviewActions,
	reviewedOperation,
	reviewOf,
	schemaVariants,
	seedVersionCopies,
	usesRowsOf,
	versionSchema,
} from "../../__test__/schema-versions";
import { migrate } from "../../db/migrate";
import { coreMigrations } from "../../db/migrations";
import type { Database } from "../../db/types";
import { createMonti } from "../../engine/engine";
import { fixedDataColumns } from "../../engine/schema-file";
import type { CollectionSchema, Schema } from "../../engine/types";
import type { CollectionIcon } from "../../icons";
import { entries } from "../entries/entries";
import { folders } from "../folders/folders";
import { media } from "../media/media";
import { templates } from "../templates/templates";
import { translationStatus } from "../translation-status/translation-status";
import { trash } from "../trash/trash";
import { schema } from "./schema";
import { snapshotOf } from "./snapshot";
import { syncSchemaTables } from "./sync-tables";

let testDb: TestDatabase;
let db: Kysely<Database>;
let dir: string;
let schemaFile: string;
let configFile: string;

const empty: Schema = { locales: ["ko"], collections: {} };

const original: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: { title: { type: "text" } } } },
};

const changed: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: {
			body: true,
			label: "글",
			description: "블로그 글",
			fields: {
				title: { type: "text", required: true, max: 80, label: "제목", description: "목록에 보인다" },
				views: { type: "number" },
				pinned: { type: "boolean" },
				publishedOn: { type: "date" },
				category: { type: "select", options: ["news", "guide"], many: true },
				cover: { type: "media", many: false },
				tags: { type: "relation", to: "tags", many: true },
				hero: {
					type: "conditional",
					options: {
						image: { fields: { image: { type: "media" } } },
						quote: { fields: { text: { type: "text", max: 200 }, author: { type: "text" } } },
					},
				},
			},
		},
		tags: { fields: { label: { type: "text" } } },
	},
};

/** 정의된 8종이 아닌 `type`을 가진 필드: 타입 검사를 거치지 않은 호출자가 보내는 모양이다. */
const unknownType: Schema = JSON.parse(
	JSON.stringify({ locales: ["ko"], collections: { posts: { fields: { title: { type: "richtext" } } } } }),
);

function withCollections(collections: Record<string, CollectionSchema>): Schema {
	return { locales: ["ko"], collections };
}

/** `applied` 스키마가 파일과 DB에 적용된 상태에서 `schema`·`entries` 리소스를 가진 엔진. */
async function montiOf(dev: boolean, applied: Schema = original) {
	await writeFile(schemaFile, `export default ${JSON.stringify(applied)};\n`);
	await syncSchemaTables(db, applied);
	return createMonti(db, { schema, entries, translationStatus }, [], {
		schema: applied,
		config: { name: "Monti Blog", dev },
		schemaFile,
		configFile,
	});
}

/** 같은 파일을 여러 번 저장해도 직전 모듈을 재사용하지 않고 매번 다시 읽는다. */
async function schemaInFile(): Promise<Schema> {
	const module: { default: Schema } = await import(`${schemaFile}?read=${randomUUID()}`);
	return module.default;
}

/** 열이 외래 키로 가리키는 테이블 이름. 외래 키가 없으면 `null`. */
async function referencedTable(table: string, column: string): Promise<string | null> {
	const { rows } = await sql<{ target: string }>`
		select target.relname as target
		from pg_constraint k
		join pg_class source on source.oid = k.conrelid
		join pg_class target on target.oid = k.confrelid
		join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
		where k.contype = 'f' and source.relname = ${table} and a.attname = ${column}
	`.execute(db);
	return rows[0]?.target ?? null;
}

async function dataTypeOf(table: string, column: string): Promise<string | undefined> {
	const { rows } = await sql<{ data_type: string }>`
		select format_type(a.atttypid, a.atttypmod) as data_type from pg_attribute a
		where a.attrelid = ${table}::regclass and a.attname = ${column} and not a.attisdropped
	`.execute(db);
	return rows[0]?.data_type;
}

async function tablesExisting(names: string[]): Promise<string[]> {
	const found: string[] = [];
	for (const name of names) if (await tableExists(testDb.db, name)) found.push(name);
	return found;
}

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
	db = testDb.db as Kysely<Database>;
	dir = await mkdtemp(path.join(tmpdir(), "monti-schema-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(configFile, `export default { name: "Monti Blog" };\n`);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true });
});

it("SCH-GET-1 현재 스키마를 돌려준다", async () => {
	const monti = await montiOf(false);

	// SCH-GET-1.1
	expect(await monti.schema.get({})).toEqual(original);
});

it("SCH-GET-2 조회해서 받은 스키마 객체를 밖에서 고쳐도 엔진의 현재 스키마는 바뀌지 않는다", async () => {
	const initial = structuredClone(original);
	const monti = await montiOf(false, initial);
	const received = await monti.schema.get({});
	received.locales.push("en");
	delete received.collections.posts;

	const output = await monti.schema.get({});

	// SCH-GET-2.1
	expect(output).toEqual(original);
});

it("SCH-UPD-1 개발 서버에서 스키마를 바꾸면 현재 스키마와 스키마 파일에 새 스키마가 기록된다", async () => {
	const monti = await montiOf(true);

	const output = await monti.schema.update(changed);

	// SCH-UPD-1.1
	expect(output).toEqual(changed);
	// 받은 반환값을 밖에서 고쳐도 엔진의 현재 스키마는 새 스키마 그대로여야 한다.
	output.locales.push("fr");
	delete output.collections.tags;
	// SCH-UPD-1.2
	expect(await monti.schema.get({})).toEqual(changed);
	// SCH-UPD-1.3
	expect(await schemaInFile()).toEqual(changed);
});

it("SCH-UPD-2 컬렉션을 추가하면 글 기본 테이블과 글자·숫자·참거짓·날짜·선택지 열을 가진 데이터 테이블이 만들어진다", async () => {
	const monti = await montiOf(true, empty);

	await monti.schema.update(
		withCollections({
			posts: {
				body: true,
				fields: {
					title: { type: "text" },
					views: { type: "number" },
					pinned: { type: "boolean" },
					day: { type: "date" },
					category: { type: "select", options: ["news", "guide"] },
					labels: { type: "select", options: ["a", "b"], many: true },
				},
			},
			notes: { fields: {} },
		}),
	);

	// SCH-UPD-2.1
	expect(await columnsOf(testDb.db, "posts")).toEqual(["folder_id", "id", "source_locale", "trashed_at"]);
	// SCH-UPD-2.2
	expect(await columnsOf(testDb.db, "posts_data")).toEqual([
		"__monti_published_from_revision",
		"__monti_revision",
		"body",
		"category",
		"created_at",
		"day",
		"entry_id",
		"labels",
		"locale",
		"pinned",
		"published_at",
		"slug",
		"status",
		"title",
		"translation_seen",
		"updated_at",
		"views",
	]);
	// SCH-UPD-2.3
	expect(await dataTypeOf("notes_data", "body")).toBeUndefined();
});

it("SCH-UPD-3 하나를 고르는 미디어·관계 필드는 데이터 테이블의 외래 키 열로 만들어진다", async () => {
	const authors: CollectionSchema = { fields: { name: { type: "text" } } };
	const monti = await montiOf(true, withCollections({ authors }));

	await monti.schema.update(
		withCollections({
			authors,
			posts: { fields: { cover: { type: "media" }, author: { type: "relation", to: "authors" } } },
		}),
	);

	// SCH-UPD-3.1
	expect(await referencedTable("posts_data", "cover")).toBe("media");
	// SCH-UPD-3.2
	expect(await referencedTable("posts_data", "author")).toBe("authors");
});

it("SCH-UPD-4 여러 개를 고르는 미디어·관계 필드는 순서를 저장하는 연결 테이블로 만들어지고 데이터 테이블에는 열을 만들지 않는다", async () => {
	const targets = { authors: { fields: {} }, tags: { fields: {} } };
	const monti = await montiOf(true, withCollections(targets));

	await monti.schema.update(
		withCollections({
			...targets,
			posts: {
				fields: {
					author: { type: "relation", to: "authors" },
					gallery: { type: "media", many: true },
					tags: { type: "relation", to: "tags", many: true },
				},
			},
		}),
	);

	// SCH-UPD-4.1
	expect(await columnsOf(testDb.db, "posts_rels")).toEqual([
		"entry_id",
		"locale",
		"media_id",
		"path",
		"position",
		"status",
		"tags_id",
	]);
	// SCH-UPD-4.2
	expect([await dataTypeOf("posts_data", "gallery"), await dataTypeOf("posts_data", "tags")]).toEqual([
		undefined,
		undefined,
	]);
});

it("SCH-UPD-5 조건부 필드는 선택한 분기 열과 각 분기의 하위 입력칸 열·연결 테이블로 펼쳐져 만들어진다", async () => {
	const tags: CollectionSchema = { fields: {} };
	const monti = await montiOf(true, withCollections({ tags }));

	await monti.schema.update(
		withCollections({
			tags,
			products: {
				fields: {
					discount: {
						type: "conditional",
						options: {
							yes: {
								fields: { price: { type: "number" }, badges: { type: "relation", to: "tags", many: true } },
							},
						},
					},
				},
			},
		}),
	);
	const columns = await columnsOf(testDb.db, "products_data");

	// SCH-UPD-5.1
	expect(columns).toContain("discount");
	// SCH-UPD-5.2
	expect(columns).toContain("discount__yes__price");
	// SCH-UPD-5.3
	expect(await columnsOf(testDb.db, "products_rels")).toContain("tags_id");
});

it("SCH-UPD-6 컬렉션에 필드를 새로 넣으면 열이 추가되고 기존 필드를 빼면 열이 삭제되며 바꾸지 않은 필드의 값은 유지된다", async () => {
	const keep_field = { type: "text" as const };
	const monti = await montiOf(
		true,
		withCollections({ posts: { fields: { keep_field, old_field: { type: "text" } } } }),
	);
	const id = randomUUID();
	await sql`insert into posts (id, source_locale) values (${id}, 'ko')`.execute(db);
	await sql`insert into posts_data (entry_id, locale, status, keep_field, old_field)
		values (${id}, 'ko', 'draft', '남길 값', '지울 값')`.execute(db);

	await monti.schema.update(withCollections({ posts: { fields: { keep_field, new_field: { type: "text" } } } }));
	const columns = await columnsOf(testDb.db, "posts_data");
	const { rows } = await sql<{ keep_field: string }>`select keep_field from posts_data`.execute(db);

	// SCH-UPD-6.1
	expect(columns).toContain("new_field");
	// SCH-UPD-6.2
	expect(columns).not.toContain("old_field");
	// SCH-UPD-6.3
	expect(rows).toEqual([{ keep_field: "남길 값" }]);
});

it("SCH-UPD-7 필드의 종류나 관계 대상을 바꾸면 데이터 테이블의 열도 새 종류로 바뀌고 변환 가능한 값은 유지되며 호환되지 않는 값은 비워진다", async () => {
	const people = { authors: { fields: {} }, members: { fields: {} } };
	const category = { type: "select" as const, options: ["news", "tech"] };
	const labels = { type: "select" as const, options: ["a", "b"] };
	const monti = await montiOf(
		true,
		withCollections({
			...people,
			posts: {
				fields: {
					code: { type: "number" },
					flag: { type: "boolean" },
					active: { type: "boolean" },
					event_at: { type: "date" },
					category,
					labels: { ...labels, many: true },
					score: { type: "text" },
					note: { type: "text" },
					owner: { type: "relation", to: "authors" },
				},
			},
		}),
	);
	const [id, author] = [randomUUID(), randomUUID()];
	await sql`insert into authors (id, source_locale) values (${author}, 'ko')`.execute(db);
	await sql`insert into posts (id, source_locale) values (${id}, 'ko')`.execute(db);
	await sql`insert into posts_data (entry_id, locale, status, code, flag, active, event_at, category, labels, score, note, owner)
		values (${id}, 'ko', 'draft', 42, true, true, '2026-11-20T01:00:00Z', 'news', array['a', 'b'], '3.5', 'hello', ${author})`.execute(
		db,
	);
	// 날짜를 글자로 바꾼 값은 DB 세션의 시간대를 따르므로, 바꾸기 전에 DB가 글자로 쓴 값과 비교한다.
	const before = await sql<{ event_at: string }>`select event_at::text as event_at from posts_data`.execute(db);

	await monti.schema.update(
		withCollections({
			...people,
			posts: {
				fields: {
					code: { type: "text" },
					flag: { type: "number" },
					active: { type: "text" },
					event_at: { type: "text" },
					category: { ...category, many: true },
					labels,
					score: { type: "number" },
					note: { type: "number" },
					owner: { type: "relation", to: "members" },
				},
			},
		}),
	);
	const { rows } = await sql<Record<string, unknown>>`select * from posts_data`.execute(db);
	const typesOf = (columns: string[]) => Promise.all(columns.map((column) => dataTypeOf("posts_data", column)));

	// SCH-UPD-7.1
	expect({
		types: await typesOf(["code", "active", "event_at"]),
		values: [rows[0]?.code, rows[0]?.active, rows[0]?.event_at],
	}).toEqual({
		types: ["text", "text", "text"],
		values: ["42", "true", before.rows[0]?.event_at],
	});
	// SCH-UPD-7.2
	expect({ type: await dataTypeOf("posts_data", "flag"), value: rows[0]?.flag }).toEqual({
		type: "double precision",
		value: null,
	});
	// SCH-UPD-7.3
	expect({ types: await typesOf(["category", "labels"]), values: [rows[0]?.category, rows[0]?.labels] }).toEqual({
		types: ["text[]", "text"],
		values: [["news"], "a"],
	});
	// SCH-UPD-7.4
	expect({ score: rows[0]?.score, note: rows[0]?.note, owner: rows[0]?.owner }).toEqual({
		score: 3.5,
		note: null,
		owner: null,
	});
});

/** `applied` 스키마가 적용된 개발 서버에서 `media` 리소스까지 가진 엔진과, DB에 넣어 둔 미디어 하나의 `id`. */
async function montiWithMedia(applied: Schema) {
	await writeFile(schemaFile, `export default ${JSON.stringify(applied)};\n`);
	await syncSchemaTables(db, applied);
	const monti = createMonti(db, { schema, entries, media, templates, folders, trash }, [], {
		schema: applied,
		config: { name: "Monti Blog", dev: true, storage: createMemoryStorage() },
		schemaFile,
		configFile,
	});
	return { monti, mediaId: await seedMedia() };
}

async function seedMedia() {
	const mediaId = randomUUID();
	await db
		.insertInto("media")
		.values({ id: mediaId, key: mediaId, filename: "a.png", mime_type: "image/png", size: 1 })
		.execute();
	return mediaId;
}

function imageDoc(mediaId: string) {
	return { blocks: [{ id: "i1", type: "image", attrs: { mediaId } }] };
}

it("SCH-UPD-8 스키마에서 컬렉션을 지우면 그 컬렉션의 테이블·템플릿·폴더와 관련 미디어 사용처가 모두 삭제되고 다른 컬렉션·미디어의 데이터는 남는다", async () => {
	const tags = { fields: {} };
	const { monti, mediaId } = await montiWithMedia(
		withCollections({ posts: { fields: { cover: { type: "media" } } }, tags }),
	);
	const parent = await monti.folders.create({ scope: "posts", name: "부모" });
	const child = await monti.folders.create({ scope: "posts", name: "자식", parent_id: parent.id });
	const discarded = await monti.folders.create({ scope: "posts", name: "삭제할 폴더" });
	await monti.trash.move({ id: discarded.id });
	await monti.entries.create({ collection: "posts", locale: "ko", folder_id: child.id, fields: { cover: mediaId } });
	const templateMedia = await seedMedia();
	const tagMedia = await seedMedia();
	await monti.templates.create({ collection: "posts", name: "글", content: imageDoc(templateMedia) });
	const tagTemplate = await monti.templates.create({ collection: "tags", name: "태그", content: imageDoc(tagMedia) });
	const tagFolder = await monti.folders.create({ scope: "tags", name: "태그" });
	const mediaFolder = await monti.folders.create({ scope: "media", name: "미디어" });

	await monti.schema.update(withCollections({ tags }));
	const templateRows = await db.selectFrom("templates").select(["collection", "id"]).execute();
	const folderRows = await db.selectFrom("folders").select(["scope", "id"]).orderBy("scope").execute();

	// SCH-UPD-8.1
	expect(await tablesExisting(["posts", "posts_data", "posts_rels"])).toEqual([]);
	// SCH-UPD-8.2
	expect((await monti.media.get({ id: mediaId })).uses).toEqual([]);
	// SCH-UPD-8.3
	expect((await monti.media.get({ id: templateMedia })).uses).toEqual([]);
	// SCH-UPD-8.4
	expect({ templates: templateRows, uses: (await monti.media.get({ id: tagMedia })).uses }).toEqual({
		templates: [{ collection: "tags", id: tagTemplate.id }],
		uses: [{ source_kind: "template", source_id: tagTemplate.id, field_path: "content" }],
	});
	// SCH-UPD-8.5
	expect(folderRows).toEqual([
		{ scope: "media", id: mediaFolder.id },
		{ scope: "tags", id: tagFolder.id },
	]);
});

/** `authors`·`members`와, 다건 `relation` 필드 `contributors`가 `to` 컬렉션을 가리키는 `posts`가 있는 스키마. */
function withContributors(to: string): Schema {
	return withCollections({
		authors: { fields: {} },
		members: { fields: {} },
		posts: { fields: { title: { type: "text" }, contributors: { type: "relation", to, many: true } } },
	});
}

it("SCH-UPD-17 값이 들어 있는 다건 관계 필드의 대상을 바꿔도 기존 글을 정상적으로 읽고 수정·발행할 수 있다", async () => {
	const monti = await montiOf(true, withContributors("authors"));
	const author = await monti.entries.create({ collection: "authors", locale: "ko" });
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "hello",
		fields: { title: "옛 제목", contributors: [author.id] },
	});

	await monti.schema.update(withContributors("members"));
	const { rows } = await sql`select path from posts_rels where path = 'contributors'`.execute(db);

	// SCH-UPD-17.3
	expect(rows).toEqual([]);

	const draft = await monti.entries.get({ id: post.id, draft: true });

	// SCH-UPD-17.1
	expect(draft.fields).not.toHaveProperty("contributors");

	await monti.entries.update({ id: post.id, fields: { ...draft.fields, title: "새 제목" } });
	const published = await monti.entries.publish(
		reviewedPublication(await monti.entries.get({ id: post.id, locale: "ko", draft: true })),
	);

	// SCH-UPD-17.2
	expect(published).toMatchObject({ fields: { title: "새 제목" }, published_at: expect.any(Date) });
});

it("SCH-UPD-9 개발 서버가 아니면 스키마를 수정할 수 없다", async () => {
	const monti = await montiOf(false);

	// SCH-UPD-9.1
	await expect(monti.schema.update(changed)).rejects.toMatchObject({ code: "FORBIDDEN" });
	// SCH-UPD-9.2
	expect(await monti.schema.get({})).toEqual(original);
	// SCH-UPD-9.3
	expect(await schemaInFile()).toEqual(original);
});

it("SCH-UPD-10 트랜잭션이 실패해 롤백되면 DB 테이블과 스키마 파일은 원래대로 유지된다", async () => {
	const monti = await montiOf(true);
	const rollback = new Error("롤백");

	await monti
		.transaction(async (tx) => {
			await tx.schema.update(changed);
			throw rollback;
		})
		.catch((error: unknown) => {
			if (error !== rollback) throw error;
		});

	// SCH-UPD-10.1
	expect(await monti.schema.get({})).toEqual(original);
	// SCH-UPD-10.2
	expect(await schemaInFile()).toEqual(original);
	// SCH-UPD-10.3
	expect(await tablesExisting(["tags", "tags_data", "tags_rels"])).toEqual([]);
});

it("SCH-UPD-11 드라이런으로 실행하면 DB 테이블과 스키마 파일은 원래대로 유지된다", async () => {
	const monti = await montiOf(true);

	await monti.dryRun(async (tx) => {
		await tx.schema.update(changed);
	});

	// SCH-UPD-11.1
	expect(await monti.schema.get({})).toEqual(original);
	// SCH-UPD-11.2
	expect(await schemaInFile()).toEqual(original);
	// SCH-UPD-11.3
	expect(await tablesExisting(["tags", "tags_data", "tags_rels"])).toEqual([]);
});

it("SCH-UPD-12 지원하지 않는 필드 종류가 들어 있으면 스키마를 수정할 수 없다", async () => {
	const monti = await montiOf(true);

	// SCH-UPD-12.1
	await expect(monti.schema.update(unknownType)).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// SCH-UPD-12.2
	expect(await monti.schema.get({})).toEqual(original);
	// SCH-UPD-12.3
	expect(await schemaInFile()).toEqual(original);
});

it("SCH-UPD-13 예약된 이름이나 `_data`·`_rels`로 끝나는 이름은 컬렉션 이름으로 쓸 수 없다", async () => {
	const monti = await montiOf(true);
	const reserved = [
		"entry",
		"templates",
		"folders",
		"media",
		"media_uses",
		"loose_files",
		"admin",
		"session",
		"api_keys",
		"migrations",
		"posts_data",
		"posts_rels",
	];

	const codes: (string | null)[] = [];
	for (const key of reserved) codes.push(await codeOf(monti.schema.update(withCollections({ [key]: { fields: {} } }))));

	// SCH-UPD-13.1
	expect(codes).toEqual(reserved.map(() => "BAD_REQUEST"));
	// SCH-UPD-13.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: original,
		file: original,
	});
});

it("SCH-UPD-14 데이터 테이블의 고정 열 이름은 컬렉션의 필드 이름으로 쓸 수 없다", async () => {
	const monti = await montiOf(true);
	const title = { type: "text" as const };
	const fixedNames = [
		withCollections({ posts: { fields: { title, status: { type: "text" } } } }),
		withCollections({ posts: { fields: { slug: { type: "text" } } } }),
		withCollections({ posts: { fields: { body: { type: "text" } } } }),
		withCollections({ posts: { fields: { created_at: { type: "date" } } } }),
		withCollections({ posts: { fields: { updated_at: { type: "date" } } } }),
		withCollections({
			posts: {
				fields: { hero: { type: "conditional", options: { quote: { fields: { status: { type: "text" } } } } } },
			},
		}),
	];

	const codes: (string | null)[] = [];
	for (const next of fixedNames) codes.push(await codeOf(monti.schema.update(next)));

	// SCH-UPD-14.1
	expect(codes).toEqual(fixedNames.map(() => "BAD_REQUEST"));
	// SCH-UPD-14.2
	expect(await monti.schema.get({})).toEqual(original);
});

/** `option` 분기에 `subfield` 하나를 가진 조건부 필드 `field`만 있는 `posts` 스키마. */
function withSubfield(field: string, option: string, subfield: string): Schema {
	return withCollections({
		posts: {
			fields: { [field]: { type: "conditional", options: { [option]: { fields: { [subfield]: { type: "text" } } } } } },
		},
	});
}

it("SCH-UPD-15 키나 만들어질 테이블·열 이름이 63바이트를 넘거나 금지된 기호가 들어 있으면 스키마를 저장할 수 없다", async () => {
	const monti = await montiOf(true);
	// 한글 한 글자는 UTF-8로 3바이트다. 컬렉션 키 58바이트에 `_data`·`_rels`가 붙으면 63바이트이고, 필드 키는 21자로 63바이트다.
	const exact = withCollections({ ["c".repeat(58)]: { fields: { ["가".repeat(21)]: { type: "text" } } } });
	const rejected = [
		// 다건 미디어 필드의 키가 22자로 66바이트다.
		withCollections({ posts: { fields: { ["가".repeat(22)]: { type: "media", many: true } } } }),
		// 하위 필드 열 이름 `배치__강조__설명설명…`은 24자지만 UTF-8로 64바이트다. 각 키는 63바이트 안이다.
		withSubfield("배치", "강조", "설명".repeat(8)),
		// 컬렉션 키는 59바이트지만 `_data`가 붙으면 64바이트다.
		withCollections({ ["c".repeat(59)]: { fields: {} } }),
		withCollections({ 'po"sts': { fields: {} } }),
		withCollections({ posts: { fields: { "cover.alt": { type: "text" } } } }),
		withSubfield("hero", "big__image", "caption"),
		withSubfield("hero", "quote", 'say"ing'),
	];

	// SCH-UPD-15.2
	await expect(monti.schema.update(exact)).resolves.toEqual(exact);
	const codes: (string | null)[] = [];
	for (const next of rejected) codes.push(await codeOf(monti.schema.update(next)));

	// SCH-UPD-15.1
	expect(codes).toEqual(rejected.map(() => "BAD_REQUEST"));
	// SCH-UPD-15.3
	expect(await monti.schema.get({})).toEqual(exact);
});

it("SCH-UPD-16 관계 필드가 스키마에 없는 컬렉션을 가리키면 스키마를 저장할 수 없다", async () => {
	const monti = await montiOf(true);
	const author = { type: "relation" as const, to: "authors" };
	const toFolders = withCollections({
		authors: { fields: {} },
		posts: { fields: { author, folder: { type: "relation", to: "folders" } } },
	});
	const toMissing = withCollections({
		posts: {
			fields: {
				related: { type: "relation", to: "posts" },
				layout: { type: "conditional", options: { hero: { fields: { author } } } },
			},
		},
	});

	const codes = [await codeOf(monti.schema.update(toFolders)), await codeOf(monti.schema.update(toMissing))];

	// SCH-UPD-16.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// SCH-UPD-16.2
	expect(await monti.schema.get({})).toEqual(original);
});

it("SCH-UPD-18 개발 서버에서 서로 다른 스키마를 동시에 저장해도 DB와 스키마 파일, 조회 결과가 하나의 스키마로 일치한다", async () => {
	const monti = await montiOf(true, withCollections({ posts: { fields: {} } }));
	const withTitle = withCollections({ posts: { fields: { title: { type: "text" } } } });
	const withSummary = withCollections({ posts: { fields: { summary: { type: "text" } } } });

	// 첫 저장을 커밋 직전에 멈춰 두고 두 번째 저장을 시작한다.
	const runs = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.schema.update(withTitle);
				await hold();
			}),
		() => monti.schema.update(withSummary),
	);
	const current = await monti.schema.get({});
	const userColumns = (await columnsOf(testDb.db, "posts_data")).filter(
		(column) => !(fixedDataColumns as readonly string[]).includes(column),
	);

	// SCH-UPD-18.1
	expect(runs.map((run) => run.code)).toEqual([null, null]);
	// SCH-UPD-18.2
	expect([withTitle, withSummary]).toContainEqual(current);
	// SCH-UPD-18.3
	expect(await schemaInFile()).toEqual(current);
	// SCH-UPD-18.4
	expect(userColumns).toEqual(Object.keys(current.collections.posts?.fields ?? {}));
});

it("SCH-UPD-19 이름이 빈 컬렉션이나 필드는 스키마에 넣을 수 없다", async () => {
	const monti = await montiOf(true);
	const emptyKeys = [
		withCollections({ "": { fields: {} } }),
		withCollections({ posts: { fields: { "": { type: "text" } } } }),
	];

	const codes: (string | null)[] = [];
	for (const next of emptyKeys) codes.push(await codeOf(monti.schema.update(next)));

	// SCH-UPD-19.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// SCH-UPD-19.2
	expect(await monti.schema.get({})).toEqual(original);
	// SCH-UPD-19.3
	expect(await schemaInFile()).toEqual(original);
});

it("SCH-UPD-20 여러 미디어를 고르는 필드를 지우면 그 필드의 연결만 정리된다", async () => {
	const cover = { type: "media" as const, many: true };
	const { monti, mediaId } = await montiWithMedia(
		withCollections({ posts: { fields: { gallery: { type: "media", many: true }, cover } } }),
	);
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		fields: { gallery: [mediaId], cover: [mediaId] },
	});

	await monti.schema.update(withCollections({ posts: { fields: { cover } } }));
	const { rows } = await sql<{ path: string }>`select distinct path from posts_rels order by path`.execute(db);
	const { uses } = await monti.media.get({ id: mediaId });

	// SCH-UPD-20.1
	expect(rows).toEqual([{ path: "cover" }]);
	// SCH-UPD-20.2
	expect(uses).toEqual([{ source_kind: "entry", source_id: post.id, field_path: "cover" }]);
});

it("SCH-UPD-21 스키마 파일에 쓸 수 없으면 DB 테이블과 현재 스키마를 바꾸지 않고 실패한다", async () => {
	const monti = await montiOf(true, empty);
	await rm(schemaFile);
	await mkdir(schemaFile);

	for (const update of [() => monti.schema.update(original), () => monti.dryRun((tx) => tx.schema.update(original))]) {
		// SCH-UPD-21.1
		await expect(update()).rejects.toThrow();
		// SCH-UPD-21.2
		expect(await monti.schema.get({})).toEqual(empty);
		// SCH-UPD-21.3
		expect(await tableExists(testDb.db, "posts")).toBe(false);
	}
});

it("SCH-UPD-22 언어 목록만 넘겨 스키마를 수정하면 기존 컬렉션과 테이블은 그대로 유지된다", async () => {
	const monti = await montiOf(true, original);
	const post = await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "첫 글" } });
	const expected = { locales: ["ko", "en"], collections: original.collections };

	const output = await monti.schema.update({ locales: ["ko", "en"] });
	const { rows } = await sql<{ entry_id: string; title: string }>`
		select entry_id, title from posts_data
	`.execute(db);

	// SCH-UPD-22.1
	expect(output).toEqual(expected);
	// SCH-UPD-22.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: output,
		file: output,
	});
	// SCH-UPD-22.3
	expect(rows).toEqual([{ entry_id: post.id, title: "첫 글" }]);
});

it("SCH-UPD-23 컬렉션만 넘겨 스키마를 수정하면 기존 언어 목록은 그대로 유지된다", async () => {
	const base: Schema = { locales: ["ko", "en"], collections: original.collections };
	const monti = await montiOf(true, base);
	const collections = { ...original.collections, tags: { fields: { name: { type: "text" as const } } } };

	const output = await monti.schema.update({ collections });

	// SCH-UPD-23.1
	expect(output).toEqual({ locales: ["ko", "en"], collections });
	// SCH-UPD-23.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: output,
		file: output,
	});
	// SCH-UPD-23.3
	expect(await tablesExisting(["tags", "tags_data"])).toEqual(["tags", "tags_data"]);
});

it("SCH-UPD-24 언어 목록만 바꾸는 수정과 컬렉션만 바꾸는 수정이 동시에 겹쳐도 두 변경이 모두 남는다", async () => {
	const monti = await montiOf(true, original);
	const collections = { ...original.collections, tags: { fields: { name: { type: "text" as const } } } };

	const runs = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.schema.update({ locales: ["ko", "en"], expected: { locales: ["ko"] } });
				await hold();
			}),
		() => monti.schema.update({ collections, expected: { collections: original.collections } }),
	);
	const current = await monti.schema.get({});

	// SCH-UPD-24.1
	expect(runs.map((run) => run.code)).toEqual([null, null]);
	// SCH-UPD-24.2
	expect(current).toEqual({ locales: ["ko", "en"], collections });
	// SCH-UPD-24.3
	expect({ file: await schemaInFile(), tables: await tablesExisting(["posts", "tags"]) }).toEqual({
		file: current,
		tables: ["posts", "tags"],
	});
});

it("SCH-UPD-25 읽어 둔 기준 스키마가 현재와 같으면 변경을 저장한다", async () => {
	const base: Schema = {
		locales: ["ko"],
		collections: { posts: { fields: { title: { type: "text", required: true } } } },
	};
	const monti = await montiOf(true, base);
	const reorderedExpected: Schema = {
		locales: ["ko"],
		collections: { posts: { fields: { title: { required: true, label: undefined, type: "text" } } } },
	};

	const output = await monti.schema.update({ locales: ["ko", "en"], expected: reorderedExpected });

	// SCH-UPD-25.1
	expect({ hasExpected: "expected" in output, output }).toEqual({
		hasExpected: false,
		output: { locales: ["ko", "en"], collections: base.collections },
	});
	// SCH-UPD-25.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: output,
		file: output,
	});
});

it("SCH-UPD-26 내가 읽어 둔 뒤 다른 곳에서 컬렉션이 이미 바뀐 스키마는 덮어쓸 수 없다", async () => {
	const withMax = (max: number) => withCollections({ posts: { fields: { title: { type: "text", max } } } });
	const monti = await montiOf(true, withMax(10));
	const longer = withMax(20);
	const withTags = withCollections({ ...longer.collections, tags: { fields: { name: { type: "text" } } } });
	const codes = [];
	const saved = [];
	for (const next of [longer, withTags]) {
		const expected = await monti.schema.get({});
		await monti.schema.update(next);
		const stale = monti.schema.update({ collections: expected.collections, expected });
		codes.push(await codeOf(stale));
		saved.push({ current: await monti.schema.get({}), file: await schemaInFile() });
	}

	// SCH-UPD-26.1
	expect(codes).toEqual(["CONFLICT", "CONFLICT"]);
	// SCH-UPD-26.2
	expect(saved).toEqual([
		{ current: longer, file: longer },
		{ current: withTags, file: withTags },
	]);
	// SCH-UPD-26.3
	expect(await tableExists(testDb.db, "tags")).toBe(true);
});

it("SCH-UPD-27 내가 읽어 둔 뒤 다른 곳에서 언어 목록이나 순서가 바뀐 스키마는 덮어쓸 수 없다", async () => {
	const base: Schema = { locales: ["ko", "en"], collections: original.collections };
	const monti = await montiOf(true, base);
	await monti.schema.update({ locales: ["en", "ko"] });

	const stale = monti.schema.update({ locales: ["ko", "en", "ja"], expected: { locales: ["ko", "en"] } });

	// SCH-UPD-27.1
	await expect(stale).rejects.toMatchObject({ code: "CONFLICT" });
	// SCH-UPD-27.2
	expect({ current: (await monti.schema.get({})).locales, file: (await schemaInFile()).locales }).toEqual({
		current: ["en", "ko"],
		file: ["en", "ko"],
	});
});

it("SCH-UPD-28 같은 기준 스키마로 동시에 두 번 수정하면 한 건만 성공하고 나머지는 거절된다", async () => {
	const monti = await montiOf(true, original);

	const runs = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const out = await tx.schema.update({ locales: ["ko", "en"], expected: original });
				await hold();
				return out;
			}),
		() => monti.schema.update({ locales: ["ko", "ja"], expected: original }),
	);
	const winner = runs.find((run) => run.code === null)?.value;

	// SCH-UPD-28.1
	expect(runs.map((run) => run.code).sort()).toEqual(["CONFLICT", null].sort());
	// SCH-UPD-28.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: winner,
		file: winner,
	});
});

it("SCH-UPD-29 바꿀 내용이나 기준 스키마가 비어 있으면 스키마를 수정할 수 없다", async () => {
	const monti = await montiOf(true, original);
	const emptyUpdate = JSON.parse("{}");
	const emptyExpected = JSON.parse(JSON.stringify({ ...original, locales: ["ko", "en"], expected: {} }));

	const codes = [await codeOf(monti.schema.update(emptyUpdate)), await codeOf(monti.schema.update(emptyExpected))];

	// SCH-UPD-29.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// SCH-UPD-29.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: original,
		file: original,
	});
});

it("SCH-UPD-30 언어 목록을 비우거나 허용되지 않는 문자가 든 언어 코드는 저장할 수 없다", async () => {
	const monti = await montiOf(true, original);
	const invalid = [
		[],
		[""],
		["   "],
		["ko kr"],
		["ko\u0000"],
		["ko\u001f"],
		["ko\u007f"],
		["ko\u009f"],
		["ko/kr"],
		["ko\\kr"],
	];

	const codes: (string | null)[] = [];
	for (const locales of invalid) codes.push(await codeOf(monti.schema.update({ locales })));

	// SCH-UPD-30.1
	expect(codes).toEqual(invalid.map(() => "BAD_REQUEST"));
	// SCH-UPD-30.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({
		current: original,
		file: original,
	});
});

it("SCH-UPD-31 대소문자만 다른 중복 언어 코드는 저장할 수 없고 유효한 대소문자 표기는 그대로 유지된다", async () => {
	const monti = await montiOf(true, original);
	const mixed = ["ko", "zh-Hans", "pt-BR"];

	const saved = await monti.schema.update({ locales: mixed });
	const codes = [
		await codeOf(monti.schema.update({ locales: ["ko", "ko"] })),
		await codeOf(monti.schema.update({ locales: ["en-US", "en-us"] })),
	];

	// SCH-UPD-31.1
	expect(saved.locales).toEqual(mixed);
	// SCH-UPD-31.2
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// SCH-UPD-31.3
	expect({ current: (await monti.schema.get({})).locales, file: (await schemaInFile()).locales }).toEqual({
		current: mixed,
		file: mixed,
	});
});

it("SCH-UPD-32 미디어 필드·조건부 분기·본문이 없어지거나 미디어가 아니게 되면 그 자리의 미디어 사용처만 정리된다", async () => {
	const single = { type: "media" as const };
	const plain = { fields: { note: { type: "text" as const } } };
	const notes = { body: true, fields: { hero: single } };
	const { monti, mediaId } = await montiWithMedia(
		withCollections({
			posts: {
				body: true,
				fields: {
					cover: single,
					hero: single,
					banner: single,
					gallery: single,
					attachments: { type: "media", many: true },
					promo: { type: "conditional", options: { image: { fields: { asset: single } }, plain } },
				},
			},
			notes,
		}),
	);
	const body = imageDoc(mediaId);
	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		fields: {
			cover: mediaId,
			hero: mediaId,
			banner: mediaId,
			gallery: mediaId,
			attachments: [mediaId],
			promo: { option: "image", fields: { asset: mediaId } },
		},
		body,
	});
	const template = await monti.templates.create({ collection: "posts", name: "글", content: body });
	const note = await monti.entries.create({ collection: "notes", locale: "ko", fields: { hero: mediaId }, body });

	await monti.schema.update(
		withCollections({
			posts: {
				body: false,
				fields: {
					cover: single,
					banner: { type: "text" },
					gallery: { type: "media", many: true },
					attachments: { type: "relation", to: "notes", many: true },
					promo: { type: "conditional", options: { plain } },
				},
			},
			notes,
		}),
	);
	const { uses } = await monti.media.get({ id: mediaId });
	const { rows } = await sql`select path from posts_rels where path = 'attachments'`.execute(db);
	const sorted = (items: typeof uses) =>
		items.toSorted(
			(a, b) =>
				a.source_kind.localeCompare(b.source_kind) ||
				a.source_id.localeCompare(b.source_id) ||
				a.field_path.localeCompare(b.field_path),
		);

	// SCH-UPD-32.1
	expect(sorted(uses)).toEqual(
		sorted([
			{ source_kind: "entry", source_id: post.id, field_path: "cover" },
			{ source_kind: "template", source_id: template.id, field_path: "content" },
			{ source_kind: "entry", source_id: note.id, field_path: "hero" },
			{ source_kind: "entry", source_id: note.id, field_path: "body" },
		]),
	);
	// SCH-UPD-32.2
	expect(rows).toEqual([]);
});

/** 직전 단계에서 컬렉션, 필드, 분기, 하위 필드 중 한 곳의 순서만 뒤집는다. */
function schemaAtStep(step: number): Schema {
	const text = { type: "text" as const };
	const subfields = step < 4 ? { x: text, y: text } : { y: text, x: text };
	const branch = { fields: subfields };
	const options = step < 3 ? { a: branch, b: branch } : { b: branch, a: branch };
	const fields = step < 2 ? { title: text, summary: text } : { summary: text, title: text };
	const posts = { fields: { ...fields, layout: { type: "conditional" as const, options } } };
	const tags = { fields: {} };
	return withCollections(step < 1 ? { posts, tags } : { tags, posts });
}

function keyOrder({ collections }: Schema) {
	const { fields } = collections.posts;
	const { layout } = fields;
	const options = layout.type === "conditional" ? layout.options : {};
	return {
		collections: Object.keys(collections),
		fields: Object.keys(fields),
		branches: Object.keys(options),
		subfields: Object.values(options).map((branch) => Object.keys(branch.fields)),
	};
}

it("SCH-UPD-33 내가 읽어 둔 뒤 다른 곳에서 컬렉션·필드·분기·하위 필드 순서가 바뀐 스키마는 덮어쓸 수 없다", async () => {
	const monti = await montiOf(true, schemaAtStep(0));
	let previous = await monti.schema.get({});
	const winners = [1, 2, 3, 4].map(schemaAtStep);
	const codes = [];
	const orders = [];
	for (const winner of winners) {
		await monti.schema.update(winner);
		const stale = monti.schema.update({ collections: previous.collections, expected: previous });
		codes.push(await codeOf(stale));
		orders.push({ current: keyOrder(await monti.schema.get({})), file: keyOrder(await schemaInFile()) });
		previous = winner;
	}

	// SCH-UPD-33.1
	expect(codes).toEqual(["CONFLICT", "CONFLICT", "CONFLICT", "CONFLICT"]);
	// SCH-UPD-33.2
	expect(orders).toEqual(winners.map((winner) => ({ current: keyOrder(winner), file: keyOrder(winner) })));
});

/** 타입 검사를 거치지 않은 호출자처럼 `posts.icon`에 아무 값이나 넣은 스키마. */
function withIcon(icon: unknown): Schema {
	return withCollections({ posts: { icon: icon as CollectionIcon, fields: { title: { type: "text" } } } });
}

it("SCH-UPD-35 허용 목록 밖의 문자열·빈 문자열·상속 속성 이름·비문자열은 컬렉션 아이콘으로 저장할 수 없다", async () => {
	const monti = await montiOf(true);
	const icons = ["unknown-icon", "", "../file-text", "toString", "__proto__", 123];

	const codes = [];
	const left = [];
	for (const icon of icons) {
		codes.push(await codeOf(monti.schema.update(withIcon(icon))));
		left.push({ current: await monti.schema.get({}), file: await schemaInFile() });
	}

	// SCH-UPD-35.1
	expect(codes).toEqual(icons.map(() => "BAD_REQUEST"));
	// SCH-UPD-35.2
	expect(left).toEqual(icons.map(() => ({ current: original, file: original })));
});

it("SCH-UPD-36 내가 읽어 둔 뒤 다른 곳에서 컬렉션 아이콘이 먼저 바뀐 스키마는 덮어쓸 수 없다", async () => {
	const saved = withIcon("book-open");
	const monti = await montiOf(true, saved);

	// SCH-UPD-36.1
	await expect(
		monti.schema.update({
			collections: withIcon("rocket").collections,
			expected: { collections: original.collections },
		}),
	).rejects.toMatchObject({ code: "CONFLICT" });
	// SCH-UPD-36.2
	expect({ current: await monti.schema.get({}), file: await schemaInFile() }).toEqual({ current: saved, file: saved });
});

it("SCH-UPD-37 컬렉션에 지정된 아이콘을 비워 저장하면 DB 테이블을 바꾸지 않고 스키마와 파일에서 아이콘이 제거된다", async () => {
	const monti = await montiOf(true, withIcon("book-open"));
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "첫 글" } });
	const tables = async () => ({
		columns: [await columnsOf(testDb.db, "posts"), await columnsOf(testDb.db, "posts_data")],
		rows: [
			(await sql`select * from posts`.execute(db)).rows,
			(await sql`select * from posts_data order by status`.execute(db)).rows,
		],
	});
	const before = await tables();

	await monti.schema.update({ collections: original.collections });

	const read = [await monti.schema.get({}), await schemaInFile()];
	// SCH-UPD-37.1
	expect(read.map(({ collections }) => Object.keys(collections.posts ?? {}))).toEqual([["fields"], ["fields"]]);
	// SCH-UPD-37.2
	expect(await tables()).toEqual(before);
});

it("SCH-UPD-38 스키마 스냅샷 생성도 허용 목록 밖의 컬렉션 아이콘을 거절한다", async () => {
	const codes = await Promise.all(
		["unknown-icon", 123].map((icon) => codeOf((async () => snapshotOf(withIcon(icon)))())),
	);

	// SCH-UPD-38.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
});

it("SCH-UPD-39 저장 의미를 파괴하거나 재해석하는 스키마 변경은 사본 버전만 무효화하고 날짜를 보존한다", async () => {
	const monti = await montiOf(true, versionSchema);
	const effects = [];
	for (const variant of schemaVariants) {
		await monti.schema.update(versionSchema);
		const ids = await seedVersionCopies(db);
		const before = await copyRowsOf(db, "posts");
		const oldMeta = await registryOf(db, "posts");
		const oldObserved = await observedVersions(monti, before, ids.trashed);
		const notes = await copyRowsOf(db, "notes"),
			noteMeta = await registryOf(db, "notes");
		const keptRels = (await relationRowsOf(db)).filter((row) => row.path === "stableMany");
		await monti.schema.update(variant);
		const after = await copyRowsOf(db, "posts"),
			meta = await registryOf(db, "posts");
		const observed = await observedVersions(monti, after, ids.trashed);
		const hasBody = variant.collections.posts.body === true;
		effects.push({
			advance: generationAdvanced(oldMeta, meta, before, after),
			observed: [oldObserved, observed],
			expectedObserved: [
				rawVersions(
					oldMeta,
					before.filter((row) => row.entry_id !== ids.trashed),
				),
				rawVersions(
					meta,
					after.filter((row) => row.entry_id !== ids.trashed),
				),
			],
			states: [copyState(after), copyState(before)],
			clocks: [copyClocks(after), copyClocks(before)],
			meta: [copyMetadata(after), copyMetadata(before)],
			kept: [keptValues(after, hasBody), keptValues(before, hasBody)],
			rels: [(await relationRowsOf(db)).filter((row) => row.path === "stableMany"), keptRels],
			notes: [
				[await copyRowsOf(db, "notes"), await registryOf(db, "notes")],
				[notes, noteMeta],
			],
			semantic: [meta?.semantic, expectedSemantic(variant, "posts")],
			internal: [internalCopies(after), internalCopies(before)],
		});
	}
	// SCH-UPD-39.1
	expect(effects.map(({ advance, observed }) => [advance, observed])).toEqual(
		effects.map(({ expectedObserved }) => [true, expectedObserved]),
	);
	// SCH-UPD-39.2
	expect(effects.map(({ states, clocks }) => [states[0], clocks[0]])).toEqual(
		effects.map(({ states, clocks }) => [states[1], clocks[1]]),
	);
	// SCH-UPD-39.3
	expect(effects.map(({ meta }) => meta[0])).toEqual(effects.map(({ meta }) => meta[1]));
	// SCH-UPD-39.4
	expect(effects.map(({ kept, rels }) => [kept[0], rels[0]])).toEqual(
		effects.map(({ kept, rels }) => [kept[1], rels[1]]),
	);
	// SCH-UPD-39.5
	expect(effects.map(({ notes }) => notes[0])).toEqual(effects.map(({ notes }) => notes[1]));
	// SCH-UPD-39.6
	expect(effects.map(({ semantic }) => semantic[0])).toEqual(effects.map(({ semantic }) => semantic[1]));
	// SCH-UPD-39.7
	expect(effects.map(({ internal }) => internal[0])).toEqual(effects.map(({ internal }) => internal[1]));
}, 90000);

it("SCH-UPD-40 필드나 연결 경로를 없앴다가 다시 만들더라도 변경 전에 검토한 저장·발행·취소는 실행되지 않는다", async () => {
	const monti = await montiOf(true, versionSchema);
	const rejected = [];
	const accepted = [];
	for (const variant of [noOld, changedFlag, changedPath]) {
		await monti.schema.update(versionSchema);
		const ids = await seedVersionCopies(db);
		const reviewed = await readDraft(monti, ids.published);
		await monti.schema.update(variant);
		await monti.schema.update(versionSchema);
		const rejectedCase = await rejectedReviews(db, monti, reviewed);
		const cleared =
			variant === noOld
				? rejectedCase.before.copies.every((row) => row.old === null)
				: variant === changedFlag
					? rejectedCase.before.copies.every((row) => row.flag === null)
					: rejectedCase.before.rels.every((row) => row.path !== "many");
		rejected.push({ ...rejectedCase, cleared });
		const codes = [];
		for (const action of reviewActions) {
			codes.push(await codeOf(reviewedOperation(monti, action, await readDraft(monti, ids.published))));
		}
		accepted.push(codes);
	}
	// SCH-UPD-40.1
	expect(rejected.map(({ outcomes }) => outcomes.map(({ code }) => code))).toEqual(
		Array.from({ length: 3 }, () => Array(3).fill("CONFLICT")),
	);
	// SCH-UPD-40.2
	expect(
		rejected.flatMap(({ outcomes, cleared }) => outcomes.map(({ copies, rels }) => [copies, rels, cleared])),
	).toEqual(rejected.flatMap(({ before }) => reviewActions.map(() => [before.copies, before.rels, true])));
	// SCH-UPD-40.3
	expect(rejected.flatMap(({ outcomes }) => outcomes.map(({ uses }) => uses))).toEqual(
		rejected.flatMap(({ before }) => reviewActions.map(() => before.uses)),
	);
	// SCH-UPD-40.4
	expect(accepted).toEqual(Array.from({ length: 3 }, () => Array(3).fill(null)));
}, 60000);

it("SCH-UPD-41 표시에만 쓰는 스키마 수정과 같은 저장 의미의 반복 실행은 기존 사본을 새 버전으로 만들지 않는다", async () => {
	const monti = await montiOf(true, versionSchema);
	await seedVersionCopies(db);
	const names = Object.keys(versionSchema.collections);
	const copies = () => Promise.all(names.map((name) => copyRowsOf(db, name)));
	const comments = () => Promise.all(names.map((name) => registryOf(db, name)));
	const before = await copies(),
		initialComments = await comments();
	const variants = [displaySchema, displaySchema, { ...displaySchema, locales: ["en", "ko"] }, versionSchema];
	const order = (shape: Schema) => ({
		shape,
		collections: Object.entries(shape.collections).map(([key, collection]) => [
			key,
			Object.entries(collection.fields).map(([field, definition]) => [
				field,
				definition.type === "conditional"
					? Object.entries(definition.options).map(([branch, item]) => [branch, Object.keys(item.fields)])
					: null,
			]),
		]),
	});
	const states = [];
	for (const variant of variants) {
		await monti.schema.update(variant);
		states.push({
			copies: await copies(),
			comments: await comments(),
			schema: order(await monti.schema.get({})),
			file: order(await schemaInFile()),
		});
	}
	// SCH-UPD-41.1
	expect(states.map((result) => result.copies)).toEqual(variants.map(() => before));
	// SCH-UPD-41.2
	expect(states.map((result) => result.comments)).toEqual(variants.map(() => initialComments));
	// SCH-UPD-41.3
	expect(states.map(({ schema, file }) => [schema, file])).toEqual(
		variants.map((variant) => [order(variant), order(variant)]),
	);
}, 60000);

it("SCH-UPD-42 스키마 변경이 먼저 커밋되면 잠금을 기다린 이전 버전의 저장·발행·취소도 거절된다", async () => {
	const monti = await montiOf(true, versionSchema);
	const cases = [];
	for (const action of reviewActions) {
		await monti.schema.update(versionSchema);
		const ids = await seedVersionCopies(db);
		const reviewed = await readDraft(monti, ids.published);
		const rowsBefore = await copyRowsOf(db, "posts");
		const relsBefore = await relationRowsOf(db);
		const [change, stale] = await overlap(
			db,
			(hold) =>
				monti.transaction(async (tx) => {
					await tx.schema.update(logicalText);
					const draft = await tx.entries.get({ id: reviewed.id, locale: reviewed.locale, draft: true });
					const published = await tx.entries.get({ id: reviewed.id, locale: reviewed.locale });
					await hold();
					return { draft, published };
				}),
			() => reviewedOperation(monti, action, reviewed, { ...reviewed.fields, keep: "오래된 화면" }),
			{ waits: true },
		);
		const after = await copyRowsOf(db, "posts");
		const expected = change.value;
		const reviewedRows = after.filter((row) => row.entry_id === reviewed.id && row.locale === reviewed.locale);
		cases.push({
			change: change.code,
			stale: stale.code,
			actual: [after, await relationRowsOf(db), reviewedRows.map(({ updated_at }) => updated_at)],
			expected: [rowsBefore, relsBefore, [expected?.draft.updated_at, expected?.published.updated_at]],
		});
	}
	// SCH-UPD-42.1
	expect(cases.map(({ change }) => change)).toEqual(reviewActions.map(() => null));
	// SCH-UPD-42.2
	expect(cases.map(({ stale }) => stale)).toEqual(reviewActions.map(() => "CONFLICT"));
	// SCH-UPD-42.3
	expect(cases.map(({ actual }) => actual)).toEqual(cases.map(({ expected }) => expected));
}, 60000);

it("SCH-UPD-43 글 저장이 먼저 커밋되면 스키마 변경은 그 저장 결과를 기준으로 사본 버전을 갱신한다", async () => {
	const monti = await montiOf(true, versionSchema);
	const ids = await seedVersionCopies(db);
	const reviewed = await readDraft(monti, ids.published);
	const [saved, change] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.entries.update({
					id: reviewed.id,
					locale: reviewed.locale,
					fields: { ...reviewed.fields, keep: "먼저 저장" },
					expected_version: reviewed.version,
				});
				const value = await tx.entries.get({ id: reviewed.id, locale: reviewed.locale, draft: true });
				await hold();
				return value;
			}),
		() => monti.schema.update(noOld),
		{ waits: true },
	);
	const after = await readDraft(monti, ids.published);
	// SCH-UPD-43.1
	expect(saved.code).toBeNull();
	// SCH-UPD-43.2
	expect({ code: change.code, old: after.fields.old }).toEqual({ code: null, old: undefined });
	// SCH-UPD-43.3
	expect([after.version !== (saved.value as typeof after | undefined)?.version, after.updated_at]).toEqual([
		true,
		saved.value?.updated_at,
	]);
	// SCH-UPD-43.4
	expect(after.fields.keep).toBe("먼저 저장");
}, 60000);

it("SCH-UPD-44 스키마 수정의 롤백·드라이런·파일 저장 실패는 사본 버전과 저장 의미 기록도 되돌린다", async () => {
	const monti = await montiOf(true, versionSchema);
	await seedVersionCopies(db);
	const structure = async () => columnsOf(testDb.db, "posts_data");
	const copies = async () => copyRowsOf(db, "posts");
	const rels = async () => relationRowsOf(db);
	const uses = async () => usesRowsOf(db);
	const semantic = async () => registryOf(db, "posts");
	const originalSchema = await monti.schema.get({});
	const before = {
		structure: await structure(),
		copies: await copies(),
		rels: await rels(),
		uses: await uses(),
		semantic: await semantic(),
		file: await readFile(schemaFile, "utf8"),
	};
	const effects = [];
	const deliberatelyFail = async () => {
		await monti.transaction(async (tx) => {
			await tx.schema.update(noOld);
			throw new Error("롤백");
		});
	};
	const trial = async () => {
		await monti.dryRun(async (tx) => {
			await tx.schema.update(noOld);
		});
	};
	for (const operation of [deliberatelyFail, trial]) {
		const failed = await operation().then(
			() => false,
			() => true,
		);
		effects.push({
			failed,
			structure: await structure(),
			copies: await copies(),
			rels: await rels(),
			uses: await uses(),
			semantic: await semantic(),
			schema: await monti.schema.get({}),
			file: await readFile(schemaFile, "utf8"),
		});
	}
	await rm(schemaFile);
	await mkdir(schemaFile);
	const markerFile = path.join(schemaFile, "unchanged");
	await writeFile(markerFile, "기존 내용");
	const failed = await monti.schema.update(noOld).then(
		() => false,
		() => true,
	);
	effects.push({
		failed,
		structure: await structure(),
		copies: await copies(),
		rels: await rels(),
		uses: await uses(),
		semantic: await semantic(),
		schema: await monti.schema.get({}),
		file: await readFile(markerFile, "utf8"),
	});
	// SCH-UPD-44.1
	expect(effects.map(({ failed }) => failed)).toEqual([true, false, true]);
	// SCH-UPD-44.2
	expect(effects.map(({ structure, copies }) => [structure, copies])).toEqual(
		effects.map(() => [before.structure, before.copies]),
	);
	// SCH-UPD-44.3
	expect(effects.map(({ rels, uses }) => [rels, uses])).toEqual(effects.map(() => [before.rels, before.uses]));
	// SCH-UPD-44.4
	expect(effects.map(({ semantic }) => semantic)).toEqual(effects.map(() => before.semantic));
	// SCH-UPD-44.5
	expect(effects.map(({ schema, file }) => [schema, file])).toEqual([
		[originalSchema, before.file],
		[originalSchema, before.file],
		[originalSchema, "기존 내용"],
	]);
}, 60000);

it("SCH-UPD-45 저장 의미가 호환되는 추가와 검증 규칙 변경은 기존 사본 버전을 무효화하지 않는다", async () => {
	const monti = await montiOf(true, versionSchema);
	const effects = [];
	const additionalRequired = postsSchema(({ fields }) => {
		fields.added = { type: "text", required: true };
	});
	for (const variant of [...compatibleVariants, additionalRequired]) {
		await monti.schema.update(versionSchema);
		const ids = await seedVersionCopies(db);
		const before = await copyRowsOf(db, "posts"),
			oldMeta = await registryOf(db, "posts");
		const reviewed = await readDraft(monti, ids.published);
		const blank = await readDraft(monti, ids.draft);
		await monti.schema.update(variant);
		const after = await copyRowsOf(db, "posts"),
			meta = await registryOf(db, "posts");
		const current = await readDraft(monti, ids.published);
		const invalid =
			variant.collections.posts.fields.keep.type === "text" && variant.collections.posts.fields.keep.max !== undefined
				? { ...current.fields, keep: "x".repeat(80) }
				: { ...current.fields, choice: "INVALID" };
		const validCode = await codeOf(
			reviewedOperation(monti, "update", reviewed, { ...reviewed.fields, keep: "새 저장" }),
		);
		const beforeReject = [await copyRowsOf(db, "posts"), await relationRowsOf(db)];
		const invalidCode = await codeOf(
			reviewedOperation(monti, "update", await readDraft(monti, ids.published), invalid),
		);
		const afterReject = [await copyRowsOf(db, "posts"), await relationRowsOf(db)];
		const reqCode = variant === additionalRequired ? await codeOf(monti.entries.publish(reviewOf(blank))) : null;
		const afterRequired = [await copyRowsOf(db, "posts"), await relationRowsOf(db)];
		effects.push({
			semantic: [meta?.semantic, expectedSemantic(variant, "posts")],
			versions: [oldMeta?.epoch, meta?.epoch, reviewed.version, current.version],
			clocks: [copyClocks(before), copyClocks(after)],
			states: [copyState(before), copyState(after)],
			validCode,
			invalidCode,
			reqCode,
			beforeReject,
			afterReject,
			afterRequired,
		});
	}
	// SCH-UPD-45.1
	expect(effects.map(({ semantic }) => semantic[0])).toEqual(effects.map(({ semantic }) => semantic[1]));
	// SCH-UPD-45.2
	expect(effects.map(({ versions }) => [versions[0], versions[2]])).toEqual(
		effects.map(({ versions }) => [versions[1], versions[3]]),
	);
	// SCH-UPD-45.3
	expect(effects.map(({ clocks, states }) => [clocks[0], states[0]])).toEqual(
		effects.map(({ clocks, states }) => [clocks[1], states[1]]),
	);
	// SCH-UPD-45.4
	expect(effects.map(({ validCode }) => validCode)).toEqual(effects.map(() => null));
	// SCH-UPD-45.5
	expect(effects.map(({ invalidCode }) => invalidCode)).toEqual(effects.map(() => "BAD_REQUEST"));
	// SCH-UPD-45.6
	expect(effects.at(-1)?.reqCode).toBe("BAD_REQUEST");
	// SCH-UPD-45.7
	expect(effects.map(({ afterReject, afterRequired }) => [afterReject, afterRequired])).toEqual(
		effects.map(({ beforeReject }) => [beforeReject, beforeReject]),
	);
}, 90000);

/** 실제 SQL이 사라진 열로 실패한 뒤 진단 전에 독립 연결이 같은 저장 표현을 복구하는 경쟁. */
async function readAfterRestored() {
	const old = await montiOf(true, versionSchema);
	const ids = await seedVersionCopies(db);
	const before = await old.entries.get({ id: ids.published });
	const latest = await montiOf(true, versionSchema);
	await latest.schema.update(noOld);
	const instrumented = db.withPlugin({
		transformQuery: ({ node }) => node,
		async transformResult({ result }) {
			return result;
		},
	});
	const executor = instrumented.getExecutor(),
		execute = executor.executeQuery.bind(executor);
	let attempts = 0,
		failures = 0;
	executor.executeQuery = async (query, options) => {
		const content = query.sql.includes('"posts_data" as "d"');
		if (content) attempts++;
		try {
			return await execute(query, options);
		} catch (error) {
			if (content && typeof error === "object" && error !== null && "code" in error && error.code === "42703") {
				failures++;
				if (failures === 1) await latest.schema.update(versionSchema);
			}
			throw error;
		}
	};
	const staleEngine = createMonti(instrumented, { schema, entries }, [], {
		schema: versionSchema,
		config: { name: "Monti Blog", dev: true },
		schemaFile,
		configFile,
	});
	const restored = await staleEngine.entries.get({ id: ids.published });
	return {
		actual: {
			attempts,
			failures,
			oldField: restored.fields.old,
			changedVersion: restored.version !== before.version,
			entry: restored,
		},
		expected: {
			attempts: 2,
			failures: 1,
			oldField: undefined,
			changedVersion: true,
			entry: await latest.entries.get({ id: ids.published }),
		},
	};
}

/** 전체 참조 교체에서 새 관계·컬렉션을 놓치지 않고 스키마 변경과 쓰기를 순서대로 적용한다. */
async function globalReferenceSchemaCases() {
	const base = withCollections({
		targets: { fields: {} },
		refs: { fields: { link: { type: "relation", to: "targets" } } },
		spare: { fields: {} },
	});
	const newLink: CollectionSchema = { fields: { link: { type: "relation", to: "targets" } } };
	const withRelation = withCollections({ ...base.collections, spare: newLink });
	const withNewCollection = withCollections({ ...base.collections, extras: newLink });
	const rejected: Array<string | null> = [];
	const before: unknown[] = [];
	const after: unknown[] = [];
	const fresh: unknown[] = [];
	const expected: unknown[] = [];
	for (const [variant, name] of [
		[withRelation, "spare"],
		[withNewCollection, "extras"],
	] as const) {
		const old = await montiOf(true, base);
		const latest = await montiOf(true, base);
		const from = await old.entries.create({ collection: "targets", locale: "ko" });
		const into = await old.entries.create({ collection: "targets", locale: "ko" });
		const known = await old.entries.create({ collection: "refs", locale: "ko", fields: { link: from.id } });
		await latest.schema.update(variant);
		const added = await latest.entries.create({ collection: name, locale: "ko", fields: { link: from.id } });
		const read = () => Promise.all([readDraft(latest, known.id), readDraft(latest, added.id)]);
		const input = { from_id: from.id, into_id: into.id };
		before.push(await read());
		rejected.push(await codeOf(old.entries.replaceReferences(input)));
		after.push(await read());
		const replaced = await latest.entries.replaceReferences(input);
		fresh.push([replaced.updated_ids.sort(), (await read()).map((entry) => entry.fields.link)]);
		expected.push([[known.id, added.id].sort(), [into.id, into.id]]);
	}

	// 이미 쓰기를 잠근 트랜잭션이 스키마 변경의 잠금을 기다리면 서로 멈출 수 있다. 교체는 충돌로 거절하고 앞선 쓰기도 되돌린다.
	const old = await montiOf(true, base);
	const schemaWriter = await montiOf(true, base);
	const from = await old.entries.create({ collection: "targets", locale: "ko" });
	const into = await old.entries.create({ collection: "targets", locale: "ko" });
	const ref = await old.entries.create({ collection: "refs", locale: "ko", fields: { link: from.id } });
	const input = { from_id: from.id, into_id: into.id };
	const beforeStaged = await readDraft(old, ref.id);
	const addField = withCollections({
		...base.collections,
		refs: { fields: { ...base.collections.refs.fields, added: { type: "text" } } },
	});
	const [staged, schemaChange] = await overlap(
		db,
		(hold) =>
			old.transaction(async (tx) => {
				await tx.entries.update({ id: ref.id, fields: { link: into.id } });
				await hold();
				return tx.entries.replaceReferences(input);
			}),
		() => schemaWriter.schema.update(addField),
		{ waits: true },
	);
	rejected.push(staged.code);
	before.push(beforeStaged);
	after.push(await readDraft(schemaWriter, ref.id));
	fresh.push(schemaChange.code);
	expected.push(null);

	// 반대로 교체가 먼저 정의를 고정하면 기존 테이블이 없는 새 컬렉션의 DDL도 교체 커밋을 기다린다.
	const withExtra = withCollections({ ...addField.collections, extras: newLink });
	const nextWriter = await montiOf(true, addField);
	const [replacement, newCollection] = await overlap(
		db,
		(hold) =>
			schemaWriter.transaction(async (tx) => {
				const result = await tx.entries.replaceReferences(input);
				await hold();
				return result;
			}),
		() => nextWriter.schema.update(withExtra),
		{ waits: true },
	);
	fresh.push([replacement.code, newCollection.code, (await readDraft(nextWriter, ref.id)).fields.link]);
	expected.push([null, null, into.id]);

	// 폴더 잠금을 이미 가진 트랜잭션은 스키마 변경으로 진행할 수 있다. 교체는 그 잠금을 기다리는 동안 정의를 고정하지 않는다.
	const locker = await montiOf(true, base);
	const waiting = await montiOf(true, base);
	const source = await locker.entries.create({ collection: "targets", locale: "ko" });
	const destination = await locker.entries.create({ collection: "targets", locale: "ko" });
	const linked = await locker.entries.create({ collection: "refs", locale: "ko", fields: { link: source.id } });
	const [change, denied] = await overlap(
		db,
		(hold) =>
			locker.transaction(async (tx) => {
				await tx.entries.update({ id: linked.id, fields: { link: source.id } });
				await hold();
				return tx.schema.update(addField);
			}),
		() => waiting.entries.replaceReferences({ from_id: source.id, into_id: destination.id }),
		{ waits: true },
	);
	rejected.push(denied.code);
	fresh.push([change.code, (await readDraft(locker, linked.id)).fields.link]);
	expected.push([null, source.id]);

	// 서로 다른 참조 교체는 정의를 함께 고정하고 각자 커밋할 수 있다.
	const disjoint = withCollections({
		authors: { fields: {} },
		articles: { fields: { author: { type: "relation", to: "authors" } } },
		tags: { fields: {} },
		pages: { fields: { tag: { type: "relation", to: "tags" }, note: { type: "text" } } },
	});
	const left = await montiOf(true, disjoint);
	const right = await montiOf(true, disjoint);
	const oldAuthor = await left.entries.create({ collection: "authors", locale: "ko" });
	const newAuthor = await left.entries.create({ collection: "authors", locale: "ko" });
	const article = await left.entries.create({ collection: "articles", locale: "ko", fields: { author: oldAuthor.id } });
	const oldTag = await right.entries.create({ collection: "tags", locale: "ko" });
	const newTag = await right.entries.create({ collection: "tags", locale: "ko" });
	const page = await right.entries.create({
		collection: "pages",
		locale: "ko",
		fields: { tag: oldTag.id, note: "이전" },
	});
	const authorSwap = { from_id: oldAuthor.id, into_id: newAuthor.id };
	const tagSwap = { from_id: oldTag.id, into_id: newTag.id };
	const [ordinaryLeft, ordinaryRight] = await overlap(
		db,
		(hold) =>
			left.transaction(async (tx) => {
				const result = await tx.entries.replaceReferences(authorSwap);
				await tx.entries.replaceReferences(authorSwap);
				await hold();
				return result;
			}),
		() => right.entries.replaceReferences(tagSwap),
		{ commits: true },
	);
	fresh.push([
		ordinaryLeft.code,
		ordinaryRight.code,
		(await readDraft(left, article.id)).fields.author,
		(await readDraft(right, page.id)).fields.tag,
	]);
	expected.push([null, null, newAuthor.id, newTag.id]);
	await left.entries.update({ id: article.id, fields: { author: oldAuthor.id } });
	await right.entries.update({ id: page.id, fields: { tag: oldTag.id, note: "이전" } });

	// 두 교체가 공유 잠금을 가진 뒤 스키마 변경으로 올라가면 먼저 시도한 쪽은 기다리지 않고 전체 롤백된다.
	const events: unknown[] = [];
	right.onEvent((event) => {
		events.push(event);
	});
	const beforePage = await readDraft(right, page.id);
	const extraSchema = withCollections({
		...disjoint.collections,
		articles: { fields: { ...disjoint.collections.articles.fields, title: { type: "text" } } },
	});
	const blockedSchema = withCollections({
		...disjoint.collections,
		pages: { fields: { ...disjoint.collections.pages.fields, title: { type: "text" } } },
	});
	const [winner, loser] = await overlap(
		db,
		(hold) =>
			left.transaction(async (tx) => {
				await tx.entries.replaceReferences(authorSwap);
				await hold();
				return tx.schema.update(extraSchema);
			}),
		() =>
			right.transaction(async (tx) => {
				await tx.entries.update({ id: page.id, fields: { tag: oldTag.id, note: "되돌릴 저장" } });
				await tx.entries.replaceReferences(tagSwap);
				await tx.schema.update(blockedSchema).catch(() => undefined);
			}),
		{ commits: true },
	);
	rejected.push(loser.code);
	before.push([beforePage, []]);
	after.push([await readDraft(left, page.id), events]);
	fresh.push([
		winner.code,
		(await readDraft(left, article.id)).fields.author,
		(await left.schema.get()).collections.articles.fields.title?.type,
		(await left.schema.get()).collections.pages.fields.title,
	]);
	expected.push([null, newAuthor.id, "text", undefined]);

	// 먼저 스키마를 바꾼 단계가 참조 교체를 이어서 실행해도 같은 배타 잠금을 재사용한다.
	const reverseSchema = withCollections({ ...extraSchema.collections, pages: blockedSchema.collections.pages });
	const reverse = await codeOf(
		left.transaction(async (tx) => {
			await tx.schema.update(reverseSchema);
			return tx.entries.replaceReferences({ from_id: newAuthor.id, into_id: oldAuthor.id });
		}),
	);
	fresh.push([
		reverse,
		(await readDraft(left, article.id)).fields.author,
		(await left.schema.get()).collections.pages.fields.title?.type,
	]);
	expected.push([null, oldAuthor.id, "text"]);
	return { rejected, before, after, fresh, expected };
}

it("SCH-UPD-46 오래 실행 중인 엔진은 호환되는 공개 조회를 유지하고 안전하지 않은 편집 요청을 거절한다", async () => {
	const added = postsSchema(({ fields }) => {
		fields.added = { type: "text" };
	});
	const cases = [];
	for (const variant of [compatibleVariants[2], noOld, added]) {
		const oldEngine = await montiOf(true, versionSchema);
		const ids = await seedVersionCopies(db);
		const review = await readDraft(oldEngine, ids.published);
		const newEngine = await montiOf(true, versionSchema);
		await newEngine.schema.update(variant);
		if (variant === added) {
			const current = await readDraft(newEngine, ids.published);
			await newEngine.entries.update({
				id: current.id,
				locale: current.locale,
				fields: { ...current.fields, added: "새 필드 실제 저장" },
				expected_version: current.version,
			});
			await newEngine.entries.publish(reviewOf(await readDraft(newEngine, ids.published)));
		}
		const before = [await copyRowsOf(db, "posts"), await relationRowsOf(db), await registryOf(db, "posts")];
		const rejected = [
			await codeOf(oldEngine.entries.get({ id: review.id, draft: true })),
			await codeOf(oldEngine.entries.list({ collection: "posts", draft: true })),
			await codeOf(oldEngine.entries.list({ collection: "posts", draft: true, search: "없는 결과" })),
			await codeOf(oldEngine.translationStatus.get({ id: review.id, locale: "en" })),
			await codeOf(oldEngine.translationStatus.list({ collection: "posts" })),
			...(await Promise.all(reviewActions.map((action) => codeOf(reviewedOperation(oldEngine, action, review))))),
		];
		let publicReads: unknown, expectedPublic: unknown;
		if (variant === noOld) {
			rejected.push(
				await codeOf(oldEngine.entries.get({ id: review.id })),
				await codeOf(oldEngine.entries.list({ collection: "posts" })),
				await codeOf(oldEngine.entries.get({ id: randomUUID() })),
				await codeOf(oldEngine.entries.list({ collection: "posts", search: "없는 결과" })),
			);
		} else {
			const actual = await oldEngine.entries.get({ id: review.id });
			const listed = (await oldEngine.entries.list({ collection: "posts" })).items.find(
				(item) => item.id === review.id,
			);
			const latest = await newEngine.entries.get({ id: review.id });
			const { added: _added, ...knownFields } = latest.fields;
			publicReads = [
				actual,
				listed,
				await oldEngine.entries.list({ collection: "posts", search: "없는 결과" }),
				await codeOf(oldEngine.entries.get({ id: randomUUID() })),
			];
			expectedPublic = [
				{ ...latest, fields: knownFields },
				{ ...latest, fields: knownFields },
				{ items: [], total: 0 },
				"NOT_FOUND",
			];
		}
		const after = [await copyRowsOf(db, "posts"), await relationRowsOf(db), await registryOf(db, "posts")];
		const current = await readDraft(newEngine, ids.published);
		const fresh = await codeOf(
			reviewedOperation(newEngine, "update", current, { ...current.fields, keep: "최신 저장" }),
		);
		cases.push({ rejected, count: variant === noOld ? 12 : 8, before, after, fresh, publicReads, expectedPublic });
	}
	const restored = await readAfterRestored();
	const global = await globalReferenceSchemaCases();
	// SCH-UPD-46.1
	expect([cases.map(({ rejected }) => rejected), global.rejected]).toEqual([
		cases.map(({ count }) => Array(count).fill("CONFLICT")),
		["CONFLICT", "CONFLICT", "CONFLICT", "CONFLICT", "CONFLICT"],
	]);
	// SCH-UPD-46.2
	expect([cases.map(({ after }) => after), global.after]).toEqual([cases.map(({ before }) => before), global.before]);
	// SCH-UPD-46.3
	expect([cases.map(({ fresh }) => fresh), global.fresh]).toEqual([cases.map(() => null), global.expected]);
	// SCH-UPD-46.4
	expect([cases.map(({ publicReads }) => publicReads), restored.actual]).toEqual([
		cases.map(({ expectedPublic }) => expectedPublic),
		restored.expected,
	]);
}, 90000);
