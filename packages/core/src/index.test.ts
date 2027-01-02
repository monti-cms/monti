import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { COLLECTION_ICONS as iconsSubpath } from "@monti-cms/core/icons";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import {
	columnDefinitionsOf,
	createTestDatabase,
	recordedMigrations,
	type TestDatabase,
	tableExists,
	testServer,
} from "./__test__/database";
import { createMemoryStorage } from "./__test__/memory-storage";
import { reviewedPublication } from "./__test__/publication";
import { codeOf, gate, holdingAfter, overlap, waitForLockWaits } from "./__test__/race";
import {
	changedPath,
	compatibleVariants,
	copyClocks,
	copyRowsOf,
	copyState,
	displaySchema,
	expectedSemantic,
	generationAdvanced,
	generationPreserved,
	legacyVersionSchema,
	logicalText,
	noOld,
	observedVersions,
	prepareLegacyCopies,
	rawVersions,
	readDraft,
	registryOf,
	rejectedReviews,
	relationRowsOf,
	reviewActions,
	reviewedOperation,
	seedVersionCopies,
	usesRowsOf,
	validDistinct,
	versionSchema,
	withoutVersions,
} from "./__test__/schema-versions";
import { lockSchemaChanges } from "./db/locks";
import { reindexRegisteredEntryMediaUses } from "./db/media-use-reindex";
import { initial } from "./db/migrations/0001-initial";
import type { Database, Migration, MigrationDb } from "./db/types";
import { createMonti } from "./engine/engine";
import { defineWrite } from "./engine/operation";
import {
	COLLECTION_ICONS,
	coreMigrations,
	type MontiConfig,
	type MontiError,
	migrate,
	migrateMonti,
	type Plugin,
	planSchemaDiff,
	type Schema,
	type SchemaSnapshot,
	snapshotOf,
	specOf,
	startMonti,
} from "./index";

let testDb: TestDatabase;
let db: Kysely<Database>;
let dir: string;
let schemaFile: string;
let configFile: string;

const schema: Schema = { locales: ["ko"], collections: { posts: { fields: { title: { type: "text" } } } } };

/** 8종 밖의 `type`을 가진 필드가 있는 스키마: 타입 없이 부르는 쪽이 보내는 그대로. */
const unknownType: Schema = JSON.parse(
	JSON.stringify({ locales: ["ko"], collections: { posts: { fields: { title: { type: "richtext" } } } } }),
);

const empty: Schema = { locales: ["ko"], collections: {} };

/** 본문, 단건·다건 미디어와 관계, 조건부 필드를 가진 `posts`와 그 관계 대상 `authors`. */
const blog: Schema = {
	locales: ["ko"],
	collections: {
		authors: { fields: {} },
		posts: {
			body: true,
			fields: {
				cover: { type: "media" },
				gallery: { type: "media", many: true },
				author: { type: "relation", to: "authors" },
				reviewers: { type: "relation", to: "authors", many: true },
				hero: { type: "conditional", options: { quote: { fields: { text: { type: "text" } } } } },
			},
		},
	},
};

const people = { authors: { fields: {} }, members: { fields: {} } };
const category = { type: "select" as const, options: ["news", "tech"] };

/** 바꾸기 전 스키마: 지울 `legacy` 컬렉션과, 종류·관계 대상을 바꿀 필드와 지울 필드를 가진 `posts`. */
const beforeChange: Schema = {
	locales: ["ko"],
	collections: {
		...people,
		legacy: { fields: {} },
		posts: {
			fields: {
				code: { type: "number" },
				category,
				author: { type: "relation", to: "authors" },
				writer: { type: "relation", to: "authors" },
				old_col: { type: "text" },
			},
		},
	},
};

/** 바꾼 뒤 스키마: `legacy`를 지우고, `posts`의 필드 종류·관계 대상을 바꾸고, `old_col` 대신 `new_col`을 둔다. */
const afterChange: Schema = {
	locales: ["ko"],
	collections: {
		...people,
		posts: {
			fields: {
				code: { type: "text" },
				category: { ...category, many: true },
				author: { type: "text" },
				writer: { type: "relation", to: "members" },
				new_col: { type: "text" },
			},
		},
	},
};

/** `core.md` 7절 표의 `리소스.동작` 전체. */
const coreOperations = [
	"entries.list",
	"entries.get",
	"entries.create",
	"entries.update",
	"entries.publish",
	"entries.unpublish",
	"entries.duplicate",
	"entries.replaceReferences",
	"entries.addLocale",
	"entries.removeLocale",
	"entries.setSourceLocale",
	"translationStatus.list",
	"translationStatus.get",
	"translationStatus.update",
	"templates.list",
	"templates.get",
	"templates.create",
	"templates.update",
	"templates.delete",
	"folders.list",
	"folders.create",
	"folders.update",
	"media.list",
	"media.get",
	"media.create",
	"media.update",
	"media.startUpload",
	"trash.list",
	"trash.get",
	"trash.delete",
	"trash.move",
	"trash.restore",
	"schema.get",
	"schema.update",
	"config.get",
	"config.update",
	"keys.list",
	"keys.services",
	"keys.create",
	"keys.update",
	"keys.delete",
	"keys.check",
	"session.get",
	"session.create",
	"session.delete",
	"admin.create",
	"admin.update",
];

beforeEach(async () => {
	testDb = await createTestDatabase();
	db = testDb.db as Kysely<Database>;
	dir = await mkdtemp(path.join(tmpdir(), "monti-start-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default ${JSON.stringify(schema)};\n`);
	await writeFile(configFile, `export default { name: "Monti Blog" };\n`);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true });
});

/** `migrateMonti`로 테스트 DB를 준비한다. */
function prepare(plugins: Plugin[], prepareSchema: Schema = schema, config: Partial<MontiConfig> = {}) {
	return migrateMonti({ db, schema: prepareSchema, config: { name: "Monti Blog", plugins, ...config } });
}

/** `startMonti`로 엔진을 조립한다. */
function start(plugins: Plugin[], startSchema: Schema = schema, config: Partial<MontiConfig> = {}) {
	return startMonti({
		db,
		schema: startSchema,
		config: { name: "Monti Blog", plugins, ...config },
		schemaFile,
		configFile,
	});
}

/** 코어 테이블을 가리키는 플러그인 테이블: 코어 마이그레이션 뒤에만 만들 수 있다. */
async function createPhotos(pluginDb: MigrationDb): Promise<void> {
	await pluginDb.schema
		.createTable("albums_photos")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.addColumn("folder_id", "uuid", (column) => column.references("folders.id"))
		.execute();
}

async function tagRun(input: { name: string }): Promise<{ tag: string }> {
	return { tag: input.name };
}

/** 프로젝트의 마이그레이션 단계가 만드는 테이블. */
async function createNotes(projectDb: MigrationDb): Promise<void> {
	await projectDb.schema
		.createTable("project_notes")
		.addColumn("id", "uuid", (column) => column.primaryKey())
		.execute();
}

/** 마이그레이션 CLI가 만든 파일처럼 DDL 문장들을 차례로 실행한다. */
async function runStatements(statements: string[]): Promise<void> {
	await db.transaction().execute(async (tx) => {
		for (const statement of statements) await sql.raw(statement).execute(tx);
	});
}

it("START-1 코어와 플러그인의 내장 마이그레이션을 코어 먼저 실행한다", async () => {
	const plugin: Plugin = { name: "albums", migrations: [{ name: "photos", up: createPhotos }] };

	await prepare([plugin]);

	// START-1.1
	expect(await recordedMigrations(testDb.db)).toEqual([
		["@monti-cms/core", initial.name],
		["@monti-cms/core", "0002-entry-revisions"],
		["@monti-cms/core", "0003-entry-media-uses"],
		["albums", "photos"],
	]);
	// START-1.2
	expect(await tableExists(testDb.db, "albums_photos")).toBe(true);
});

it("START-2 `monti` 객체로 코어 리소스와 플러그인 Operation을 모두 실행할 수 있다", async () => {
	const tag = defineWrite({ input: z.object({ name: z.string() }), run: tagRun });
	const plugin: Plugin = { name: "albums", operations: { albums: { tag } } };
	await prepare([plugin]);

	const monti = start([plugin]);
	const folder = await monti.folders.create({ scope: "media", name: "Photos" });
	// 플러그인 Operation은 `monti`의 타입에 없으므로 이름으로 꺼낸다.
	const albums: { tag: (input: { name: string }) => Promise<{ tag: string }> } = Reflect.get(monti, "albums");
	const output = await albums.tag({ name: "Summer" });

	// START-2.1
	expect(await db.selectFrom("folders").select(["id", "name"]).execute()).toEqual([{ id: folder.id, name: "Photos" }]);
	// START-2.2
	expect(output).toEqual({ tag: "Summer" });
});

it("START-3 스키마에 지원하지 않는 필드 종류가 들어 있으면 마이그레이션 전에 거절한다", async () => {
	const migrated = prepare([], unknownType);

	// START-3.1
	await expect(migrated).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// START-3.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

it("START-4 플러그인의 키 서비스가 `keys.check`에 연결된다", async () => {
	const check = vi.fn<(secret: string) => Promise<void>>().mockResolvedValue(undefined);
	const plugin: Plugin = { name: "mail", keyServices: [{ service: "mail", check }] };

	const monti = start([plugin]);
	await monti.keys.check({ service: "mail", secret: "mail-secret-1234" });

	// START-4.1
	expect(check).toHaveBeenCalledExactlyOnceWith("mail-secret-1234");
});

it("START-5 `monti` 객체의 명세에 코어의 모든 Operation이 들어 있다", async () => {
	const monti = start([]);

	const names = monti.spec().map((entry) => entry.name);

	// START-5.1
	expect({ names: names.sort(), withStoredKey: names.includes("withStoredKey") }).toEqual({
		names: [...coreOperations].sort(),
		withStoredKey: false,
	});
});

it("START-6 개발 서버에서 DB를 준비하면 스키마에 정의된 컬렉션 테이블도 함께 만든다", async () => {
	await prepare([], schema, { dev: true });

	// START-6.1
	expect({ posts: await tableExists(testDb.db, "posts"), data: await tableExists(testDb.db, "posts_data") }).toEqual({
		posts: true,
		data: true,
	});
});

it("START-7 운영 서버에서 DB를 준비하면 등록된 마이그레이션만 실행하고 컬렉션 테이블은 자동으로 만들지 않는다", async () => {
	await prepare([], schema, { dev: false });

	// START-7.1
	expect({
		migrations: await tableExists(testDb.db, "migrations"),
		posts: await tableExists(testDb.db, "posts"),
		data: await tableExists(testDb.db, "posts_data"),
	}).toEqual({ migrations: true, posts: false, data: false });
});

it("START-14 엔진 조립만 호출하면 개발 설정이어도 DB 테이블을 만들거나 바꾸지 않는다", async () => {
	// 돌려준 값이 `Promise`라도 끝날 때까지 기다린 뒤 DB를 본다.
	await start([], schema, { dev: true });

	// START-14.1
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
	// START-14.2
	expect(await tableExists(testDb.db, "posts")).toBe(false);
});

/** 키 서비스 `mail`을 등록하는 플러그인. */
const mailServicePlugin: Plugin = { name: "mail", keyServices: [{ service: "mail", check: async () => {} }] };

/** START-8.2: `sensitive: true`로 표시되어야 하는 코어 작업. */
const SENSITIVE = [
	"admin.create",
	"admin.update",
	"session.get",
	"session.create",
	"session.delete",
	"keys.services",
	"keys.create",
	"keys.update",
	"keys.check",
	"media.startUpload",
];

it("START-8 비밀값이 오가는 코어 작업은 이벤트 구독자에게 통지하지 않고 명세에 민감으로 표시된다", async () => {
	await prepare([]);
	const config = { name: "Monti Blog", storage: createMemoryStorage(), plugins: [mailServicePlugin] };
	const monti = startMonti({ db, schema, config, schemaFile, configFile, secret: "test monti secret" });
	const listener = vi.fn();
	monti.onEvent(listener);
	const account = { email: "admin@example.com", password: "admin-password" };

	await monti.admin.create(account);
	await monti.session.create(account);
	await monti.keys.services({});
	await monti.keys.create({ service: "mail", name: "Mail", secret: "mail-secret-1234" });
	await monti.media.startUpload({ mime_type: "image/png", size: 10 });
	const spec = monti.spec();

	// START-8.1
	expect(listener).not.toHaveBeenCalled();
	// START-8.2
	expect(spec.filter((entry) => "sensitive" in entry).map((entry) => [entry.name, entry.sensitive])).toEqual(
		expect.arrayContaining(SENSITIVE.map((name) => [name, true])),
	);
	// START-8.2
	expect(spec.filter((entry) => "sensitive" in entry)).toHaveLength(SENSITIVE.length);
	// START-8.2
	expect(spec.find((entry) => entry.name === "media.startUpload")?.kind).toBe("effect");
});

it("START-9 DB 연결 없이도 코어와 플러그인의 Operation 명세를 얻을 수 있다", async () => {
	const tag = defineWrite({ input: z.object({ name: z.string() }), run: tagRun });
	const plugin: Plugin = { name: "albums", operations: { albums: { tag } } };

	const spec = specOf([plugin]);
	const monti = start([plugin]);

	// START-9.1
	expect(spec.map((entry) => entry.name).sort()).toEqual([...coreOperations, "albums.tag"].sort());
	// START-9.2
	expect(spec).toEqual(monti.spec());
});

it("ENG-SPEC-2 글을 발행하거나 발행을 취소하는 도구의 명세에는 확인해야 할 글 버전이 필수로 들어 있다", () => {
	const specs = start([])
		.spec()
		.filter((spec) => ["entries.publish", "entries.unpublish"].includes(spec.name));
	const required = ["expected_published_version", "expected_version", "id", "locale"];
	// ENG-SPEC-2.1
	expect(specs.map((spec) => [...(spec.input.required as string[])].sort())).toEqual([required, required]);
	const versionShape = (value: unknown) => {
		const field = value as { type?: string; pattern?: string } | undefined;
		const expression = typeof field?.pattern === "string" ? new RegExp(field.pattern) : undefined;
		return {
			type: field?.type,
			valid: expression?.test("v1:1:9007199254740993"),
			invalid: ["v2:1:1", "v1:01:1", "v1:1:01", "v1:-1:1", "not-version"].some((one) => expression?.test(one)),
		};
	};
	// ENG-SPEC-2.2
	expect(
		specs.map(({ input }) => {
			const props = input.properties as Record<string, unknown>;
			const published = props.expected_published_version as { anyOf?: { type?: string }[] } | undefined;
			return {
				draft: versionShape(props.expected_version),
				published: versionShape(published?.anyOf?.find((branch) => branch.type === "string")),
				absent: published?.anyOf?.find((branch) => branch.type === "null"),
				legacy: ["expected_updated_at", "expected_published"].filter((key) => Object.hasOwn(props, key)),
			};
		}),
	).toEqual(
		Array(2).fill({
			draft: { type: "string", valid: true, invalid: false },
			published: { type: "string", valid: true, invalid: false },
			absent: { type: "null" },
			legacy: [],
		}),
	);
});

it("START-10 공개 마이그레이션 실행기로 프로젝트 출처의 마이그레이션 단계를 실행할 수 있다", async () => {
	await migrate(db, "@monti-cms/core", coreMigrations);
	const step: Migration = { name: "0001-notes", up: createNotes };

	await migrate(db, "project", [step]);

	// START-10.1
	expect(await tableExists(testDb.db, "project_notes")).toBe(true);
	// START-10.2
	expect(await recordedMigrations(testDb.db)).toContainEqual(["project", step.name]);
});

it("START-13 공개된 코어 내장 마이그레이션 목록을 단일 롤백 트랜잭션으로 시험 실행하면 DB에 변경을 남기지 않는다", async () => {
	const tx = await testDb.db.startTransaction().execute();
	let foldersInside = false;
	try {
		for (const migration of coreMigrations) await migration.up(tx);
		foldersInside = await tableExists(tx, "folders");
	} finally {
		await tx.rollback().execute();
	}

	// START-13.1
	expect(foldersInside).toBe(true);
	// START-13.2
	expect({
		folders: await tableExists(testDb.db, "folders"),
		migrations: await tableExists(testDb.db, "migrations"),
	}).toEqual({ folders: false, migrations: false });
});

it("START-11 빈 스냅샷과 새 스키마의 차이를 SQL로 생성해 적용하면 개발 서버 동기화와 같은 테이블과 열이 만들어진다", async () => {
	await migrate(db, "@monti-cms/core", coreMigrations);

	await runStatements(planSchemaDiff(snapshotOf(empty), blog));

	// START-11.1
	expect({
		posts: await columnDefinitionsOf(testDb.db, "posts"),
		data: await columnDefinitionsOf(testDb.db, "posts_data"),
		rels: await columnDefinitionsOf(testDb.db, "posts_rels"),
	}).toEqual({
		posts: {
			id: "uuid",
			source_locale: "text",
			folder_id: "uuid references folders",
			trashed_at: "timestamp with time zone",
		},
		data: {
			entry_id: "uuid references posts",
			locale: "text",
			status: "text",
			slug: "text",
			published_at: "timestamp with time zone",
			created_at: "timestamp(3) with time zone",
			updated_at: "timestamp(3) with time zone",
			translation_seen: "jsonb",
			__monti_revision: "bigint",
			__monti_published_from_revision: "bigint",
			body: "jsonb",
			cover: "uuid references media",
			author: "uuid references authors",
			hero: "text",
			hero__quote__text: "text",
		},
		rels: {
			entry_id: "uuid",
			locale: "text",
			status: "text",
			path: "text",
			position: "integer",
			media_id: "uuid references media",
			authors_id: "uuid references authors",
		},
	});
	// START-11.2
	expect(planSchemaDiff(snapshotOf(blog), blog)).toEqual([]);
});

it("START-12 스키마 변경 SQL은 열 추가·타입 변환·외래 키 대상 교체·열 삭제·컬렉션 삭제를 실제 DB에서 정상 실행한다", async () => {
	await prepare([], beforeChange, { dev: true });
	const [post, author] = [randomUUID(), randomUUID()];
	await sql`insert into authors (id, source_locale) values (${author}, 'ko')`.execute(db);
	await sql`insert into posts (id, source_locale) values (${post}, 'ko')`.execute(db);
	await sql`insert into posts_data (entry_id, locale, status, code, category, author, writer, old_col)
		values (${post}, 'ko', 'draft', 42, 'news', ${author}, ${author}, '지울 값')`.execute(db);
	const previous = snapshotOf(beforeChange);

	await runStatements(planSchemaDiff(previous, afterChange));
	const columns = await columnDefinitionsOf(testDb.db, "posts_data");
	const { rows } = await sql<Record<string, unknown>>`
		select code, category, author, writer from posts_data
	`.execute(db);
	const legacy = ["legacy", "legacy_data", "legacy_rels"].map((table) => tableExists(testDb.db, table));

	// START-12.1
	expect({ legacy: await Promise.all(legacy), new_col: columns.new_col, old_col: columns.old_col }).toEqual({
		legacy: [false, false, false],
		new_col: "text",
		old_col: undefined,
	});
	// START-12.2
	expect({ code: [columns.code, rows[0]?.code], category: [columns.category, rows[0]?.category] }).toEqual({
		code: ["text", "42"],
		category: ["text[]", ["news"]],
	});
	// START-12.3
	expect({ author: [columns.author, rows[0]?.author], writer: [columns.writer, rows[0]?.writer] }).toEqual({
		author: ["text", null],
		writer: ["uuid references members", null],
	});
});

it("START-15 개발 서버를 동시에 두 번 띄워도 컬렉션 테이블 준비가 둘 다 성공한다", async () => {
	// 첫 준비를 `posts` 테이블을 만든 직후(커밋 전)에 멈춰 두고 두 번째 준비를 시작한다.
	const runs = await overlap(
		db,
		(hold) =>
			migrateMonti({
				db: holdingAfter(db, /^create table "posts" /, hold),
				schema,
				config: { name: "Monti Blog", dev: true },
			}),
		() => prepare([], schema, { dev: true }),
	);

	// START-15.1
	expect(runs.map((run) => run.code)).toEqual([null, null]);
	// START-15.2
	expect([await tableExists(testDb.db, "posts"), await tableExists(testDb.db, "posts_data")]).toEqual([true, true]);
});

/** 같은 플러그인을 엔진 직접 조립·코어 조립·명세·DB 준비에 각각 넘긴다. */
function pluginCalls(plugins: Plugin[], on = db): (() => unknown)[] {
	const config: MontiConfig = { name: "Monti Blog", plugins };
	const definitions = plugins.map(({ name, keyServices, migrations }) => ({ name, keyServices, migrations }));
	return [
		() => createMonti(on, {}, definitions),
		() => startMonti({ db: on, schema, config, schemaFile, configFile }),
		() => specOf(plugins),
		() => migrateMonti({ db: on, schema, config }),
	];
}

async function pluginCodes(plugins: Plugin[], includeEngine = true): Promise<(string | null)[]> {
	const calls = pluginCalls(plugins).slice(includeEngine ? 0 : 1);
	const codes: (string | null)[] = [];
	for (const call of calls) codes.push(await codeOf(Promise.resolve().then(call)));
	return codes;
}

it("START-16 이름이 같은 플러그인이 둘 이상 있으면 조립하거나 마이그레이션할 수 없다", async () => {
	const codes = await pluginCodes([{ name: "albums" }, { name: "albums" }]);
	// START-16.1
	expect(codes).toEqual(Array(4).fill("CONFLICT"));
	// START-16.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

it("START-17 예약된 출처 이름의 플러그인으로는 조립하거나 마이그레이션할 수 없다", async () => {
	const codes = [];
	for (const name of ["@monti-cms/core", "project"]) codes.push(await pluginCodes([{ name }]));
	// START-17.1
	expect(codes).toEqual([Array(4).fill("BAD_REQUEST"), Array(4).fill("BAD_REQUEST")]);
	// START-17.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

it("START-18 허용되지 않은 식별자가 들어 있는 이전 스냅샷으로는 스키마 변경 SQL을 만들 수 없다", () => {
	const column = (name: string) => ({ data: [{ name, type: "text" }], rels: [] });
	const snapshots: SchemaSnapshot[] = [
		{ collections: { 'po"sts': column("title") } },
		{ collections: { "po.sts": column("title") } },
		{ collections: { "": column("title") } },
		{ collections: { ["c".repeat(64)]: column("title") } },
		{ collections: { ["c".repeat(59)]: column("title") } },
		{ collections: { admin: column("title") } },
		{ collections: { notes_data: column("title") } },
		{ collections: { notes_rels: column("title") } },
		{ collections: { posts: column('ti"tle') } },
		{ collections: { posts: column("ti.tle") } },
		{ collections: { posts: column("") } },
		{ collections: { posts: column("가".repeat(22)) } },
	];

	const codes = snapshots.map((prev) => {
		try {
			planSchemaDiff(prev, schema);
			return null;
		} catch (error) {
			return (error as { code: string }).code;
		}
	});

	// START-18.1
	expect(codes).toEqual(snapshots.map(() => "BAD_REQUEST"));
});

/** `search_path`가 `app` 스키마인 연결로 같은 테스트 DB를 여는 Kysely. */
async function appSchemaDb(): Promise<Kysely<Database>> {
	await sql`create schema app`.execute(db);
	const { rows } = await sql<{ name: string }>`select current_database() as name`.execute(db);
	const pool = new pg.Pool({ ...testServer(rows[0]?.name), options: "-c search_path=app", max: 2 });
	return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}

it("START-19 기본 DB 스키마가 `public`이 아니면 개발 서버 동기화는 그 스키마의 테이블만 바꾼다", async () => {
	const config = { name: "Monti Blog", dev: true };
	const withHeadline: Schema = {
		locales: ["ko"],
		collections: { posts: { fields: { headline: { type: "text" } } } },
	};
	await migrateMonti({ db, schema: withHeadline, config });
	const publicColumns = await columnDefinitionsOf(testDb.db, "posts_data");
	const appDb = await appSchemaDb();
	const withSummary: Schema = {
		locales: ["ko"],
		collections: { posts: { fields: { title: { type: "text" }, summary: { type: "text" } } } },
	};
	try {
		await migrateMonti({ db: appDb, schema, config });

		await migrateMonti({ db: appDb, schema: withSummary, config });
	} finally {
		await appDb.destroy();
	}
	const { rows } = await sql<{ name: string }>`
		select column_name as name from information_schema.columns
		where table_schema = 'app' and table_name = 'posts_data' and column_name = 'summary'
	`.execute(db);

	// START-19.1
	expect(rows).toEqual([{ name: "summary" }]);
	// START-19.2
	expect(await columnDefinitionsOf(testDb.db, "posts_data")).toEqual(publicColumns);
});

it("START-23 플러그인의 이벤트 구독에는 저장된 키의 원문을 읽는 기능이 제공되지 않는다", async () => {
	await prepare([], schema, { dev: true });
	const received = Promise.withResolvers<object>();
	const plugin: Plugin = {
		name: "watcher",
		onEvent(_event, ctx) {
			received.resolve(ctx.monti);
		},
	};
	const monti = startMonti({
		db,
		schema,
		config: { name: "Monti Blog", plugins: [plugin] },
		schemaFile,
		configFile,
		secret: "test monti secret",
	});

	const created = await monti.folders.create({ scope: "posts", name: "Drafts" }).then(
		() => true,
		() => false,
	);
	// 이벤트는 커밋 뒤 따로 통지된다: 2초 안에 오지 않으면 호출되지 않은 것으로 본다.
	const pluginMonti = await Promise.race([
		received.promise,
		new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
	]);

	// START-23.1
	expect({ created, called: pluginMonti !== null }).toEqual({ created: true, called: true });
	// START-23.2
	expect(pluginMonti === null ? null : "withStoredKey" in pluginMonti).toBe(false);
});

it("START-24 언어 목록이 비어 있거나 잘못된 언어 코드가 들어 있는 스키마로는 시작하거나 마이그레이션할 수 없다", async () => {
	const invalid = [[], [""], ["ko kr"], ["ko\u0000"], ["ko/kr"], ["ko\\kr"], ["en-US", "en-us"]];
	const config: MontiConfig = { name: "Monti Blog" };

	const results: { start: string | null; migrate: string | null }[] = [];
	for (const locales of invalid) {
		const bad: Schema = { locales, collections: {} };
		results.push({
			start: conflictCode(() => startMonti({ db, schema: bad, config, schemaFile, configFile })),
			migrate: await codeOf(migrateMonti({ db, schema: bad, config })),
		});
	}

	// START-24.1
	expect(results).toEqual(invalid.map(() => ({ start: "BAD_REQUEST", migrate: "BAD_REQUEST" })));
	// START-24.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

it("START-25 서비스 식별자가 빈 키 서비스를 등록한 플러그인으로는 시작하거나 마이그레이션할 수 없다", async () => {
	const check = async () => {};
	const results = [];
	for (const service of ["", "  "]) {
		const plugins: Plugin[] = [{ name: "mail", keyServices: [{ service, check }] }];
		results.push(await pluginCodes(plugins));
	}
	// START-25.1
	expect(results).toEqual([Array(4).fill("BAD_REQUEST"), Array(4).fill("BAD_REQUEST")]);
	// START-25.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

it("START-26 같은 키 서비스를 둘 이상 등록한 플러그인으로는 시작하거나 마이그레이션할 수 없다", async () => {
	const mail = { service: "mail", check: async () => {} };
	const same: Plugin[] = [{ name: "mail", keyServices: [mail, mail] }];
	const across: Plugin[] = [
		{ name: "mail", keyServices: [mail] },
		{ name: "newsletter", keyServices: [mail] },
	];
	// START-26.1
	expect(await pluginCodes(same)).toEqual(Array(4).fill("CONFLICT"));
	// START-26.2
	expect(await pluginCodes(across)).toEqual(Array(4).fill("CONFLICT"));
	// START-26.3
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

/** `fn`이 던진 `MontiError`의 `code`, 던지지 않으면 `null`. */
function conflictCode(fn: () => unknown): string | null {
	try {
		fn();
		return null;
	} catch (error) {
		return (error as MontiError).code;
	}
}

it("SCH-UPD-34 컬렉션에 허용된 아이콘을 지정해 저장하면 DB 테이블을 바꾸지 않고 스키마와 파일에 반영된다", async () => {
	await prepare([], schema, { dev: true });
	const monti = start([], schema, { dev: true });
	await monti.entries.create({ collection: "posts", locale: "ko", fields: { title: "첫 글" } });
	const tables = async () => ({
		columns: [await columnDefinitionsOf(testDb.db, "posts"), await columnDefinitionsOf(testDb.db, "posts_data")],
		rows: [
			(await sql`select * from posts`.execute(db)).rows,
			(await sql`select * from posts_data order by status`.execute(db)).rows,
		],
	});
	const before = await tables();

	await monti.schema.update({
		collections: { posts: { icon: "book-open", fields: { title: { type: "text" } } } },
	});

	const file: { default: Schema } = await import(`${schemaFile}?read=${randomUUID()}`);
	// SCH-UPD-34.1
	expect([(await monti.schema.get({})).collections.posts?.icon, file.default.collections.posts?.icon]).toEqual([
		"book-open",
		"book-open",
	]);
	// SCH-UPD-34.2
	expect(await tables()).toEqual(before);
	// SCH-UPD-34.3
	expect([COLLECTION_ICONS, new Set(COLLECTION_ICONS).size]).toEqual([iconsSubpath, 96]);
});

it("ENG-PLG-3 서버가 이미 쓰는 이름은 플러그인 리소스 이름으로 쓸 수 없다", () => {
	const tag = defineWrite({ input: z.object({ name: z.string() }), run: tagRun });
	const names = ["spec", "transaction", "dryRun", "onEvent", "flushEvents", "withStoredKey"];
	const codes = names.map((resource) => {
		const plugin = { name: "named-plugin", operations: { [resource]: { tag } } };
		return {
			createMonti: conflictCode(() => createMonti(db, { folders: { tag } }, [plugin])),
			specOf: conflictCode(() => specOf([plugin])),
		};
	});

	// ENG-PLG-3.1
	expect(codes).toEqual(names.map(() => ({ createMonti: "CONFLICT", specOf: "CONFLICT" })));
});

/** 암호화 비밀값으로 `startMonti`를 한 `monti`. `null`을 주면 암호화 비밀값이 없다. */
async function keyMonti(secret: string | null = "test monti secret") {
	await prepare([]);
	return startMonti({
		db,
		schema,
		config: { name: "Monti Blog", plugins: [mailServicePlugin] },
		schemaFile,
		configFile,
		secret: secret ?? undefined,
	});
}

const mailKey = { service: "mail", name: "Mail", secret: "mail-secret-1234" };

it("KEY-USE-1 서버 코드가 저장된 키의 원문을 받아 쓰고 그 결과를 돌려받는다", async () => {
	const monti = await keyMonti();
	const { id } = await monti.keys.create(mailKey);
	const use = vi.fn<(apiKey: string) => Promise<string>>().mockResolvedValue("모델 목록");

	const output = await monti.withStoredKey({ id, service: mailKey.service }, use);

	// KEY-USE-1.1
	expect(use.mock.calls).toEqual([[mailKey.secret, { baseUrl: null }]]);
	// KEY-USE-1.2
	expect(output).toBe("모델 목록");
});

it("KEY-USE-2 암호화 비밀값이 없으면 저장된 키를 받아 쓸 수 없다", async () => {
	const { id } = await (await keyMonti()).keys.create(mailKey);
	const use = vi.fn<(apiKey: string) => Promise<string>>().mockResolvedValue("모델 목록");

	const used = (await keyMonti(null)).withStoredKey({ id, service: mailKey.service }, use);

	// KEY-USE-2.1
	await expect(used).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-USE-2.2
	expect(use).not.toHaveBeenCalled();
});

it("KEY-USE-3 존재하지 않는 키는 받아 쓸 수 없다", async () => {
	const use = vi.fn<(apiKey: string) => Promise<string>>().mockResolvedValue("모델 목록");

	const used = (await keyMonti()).withStoredKey({ id: "no-such-key", service: mailKey.service }, use);

	// KEY-USE-3.1
	await expect(used).rejects.toMatchObject({ code: "NOT_FOUND" });
	// KEY-USE-3.2
	expect(use).not.toHaveBeenCalled();
});

it("KEY-USE-4 다른 서비스의 키로 저장된 키는 받아 쓸 수 없다", async () => {
	const monti = await keyMonti();
	const { id } = await monti.keys.create(mailKey);
	const use = vi.fn<(apiKey: string) => Promise<string>>().mockResolvedValue("모델 목록");

	const used = monti.withStoredKey({ id, service: "storage" }, use);

	// KEY-USE-4.1
	await expect(used).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-USE-4.2
	expect(use).not.toHaveBeenCalled();
});

it("KEY-USE-5 저장된 키를 받아 쓰는 콜백이 키와 함께 저장된 API 주소도 받는다", async () => {
	const keyServices = [{ service: "compatible", baseUrl: true, check: async () => {} }];
	await prepare([]);
	const config = { name: "Monti Blog", plugins: [{ name: "compatible-plugin", keyServices }] };
	const monti = startMonti({ db, schema, config, schemaFile, configFile, secret: "test monti secret" });
	const key = { service: "compatible", name: "Kimi", secret: "kimi-secret", base_url: "https://api.moonshot.ai/v1" };
	const { id } = await monti.keys.create(key);
	const use = vi.fn<(apiKey: string, context: { baseUrl: string | null }) => Promise<void>>();

	await monti.withStoredKey({ id, service: key.service }, use);

	// KEY-USE-5.1
	expect(use.mock.calls).toEqual([[key.secret, { baseUrl: key.base_url }]]);
});

const versionConfig = { name: "Monti Blog", dev: true };
async function syncVersions(shape: Schema) {
	await writeFile(
		schemaFile,
		`export default ${JSON.stringify(shape)};
`,
	);
	await migrateMonti({ db, schema: shape, config: versionConfig });
}
const allVersionCopies = () => Promise.all(Object.keys(versionSchema.collections).map((name) => copyRowsOf(db, name)));
const allVersionComments = () =>
	Promise.all(Object.keys(versionSchema.collections).map((name) => registryOf(db, name)));
const versionMetadata = (shape: Schema, name = "posts") => expectedSemantic(shape, name);

it("START-27 개발 서버 시작 동기화도 마지막으로 적용한 저장 의미를 기준으로 사본 버전을 갱신한다", async () => {
	await syncVersions(versionSchema);
	const results = [];
	for (const variant of [noOld, logicalText, changedPath]) {
		await syncVersions(versionSchema);
		const ids = await seedVersionCopies(db);
		const reviewed = await readDraft(start([], versionSchema), ids.published);
		const before = await copyRowsOf(db, "posts"),
			beforeMeta = await registryOf(db, "posts"),
			notes = await copyRowsOf(db, "notes");
		await syncVersions(variant);
		const intermediate = await copyRowsOf(db, "posts");
		const changedComment = await registryOf(db, "posts");
		await syncVersions(versionSchema);
		const after = await copyRowsOf(db, "posts");
		const rejected = await rejectedReviews(db, start([], versionSchema), reviewed);
		const allBefore = await allVersionCopies();
		await syncVersions(displaySchema);
		const displayed = await allVersionCopies();
		await syncVersions(displaySchema);
		results.push({
			versionContracts: [
				generationAdvanced(beforeMeta, changedComment, before, intermediate),
				(variant === noOld ? generationPreserved : generationAdvanced)(
					changedComment,
					await registryOf(db, "posts"),
					intermediate,
					after,
				),
			],
			clocks: [copyClocks(before), copyClocks(intermediate), copyClocks(after)],
			states: [copyState(intermediate), copyState(after)],
			oldState: copyState(before),
			rejected,
			unchanged: [await copyRowsOf(db, "notes"), displayed, await allVersionCopies()],
			expectedUnchanged: [notes, allBefore, allBefore],
			comments: [changedComment?.semantic, (await registryOf(db, "posts"))?.semantic],
			expectedComments: [versionMetadata(variant), versionMetadata(versionSchema)],
		});
	}
	const compatible = [];
	for (const variant of compatibleVariants) {
		await syncVersions(versionSchema);
		await seedVersionCopies(db);
		const before = await copyRowsOf(db, "posts"),
			meta = await registryOf(db, "posts");
		await syncVersions(variant);
		const after = await copyRowsOf(db, "posts"),
			next = await registryOf(db, "posts");
		compatible.push({
			actual: [next?.epoch, rawVersions(next, after), copyClocks(after), next?.semantic],
			expected: [meta?.epoch, rawVersions(meta, before), copyClocks(before), expectedSemantic(variant, "posts")],
		});
	}
	// START-27.1
	expect(results.map(({ versionContracts, states, clocks }) => [versionContracts, states, clocks])).toEqual(
		results.map(({ oldState, clocks }) => [
			[true, true],
			[oldState, oldState],
			[clocks[0], clocks[0], clocks[0]],
		]),
	);
	// START-27.2
	expect(results.map(({ rejected }) => rejected.outcomes.map(({ code }) => code))).toEqual(
		results.map(() => reviewActions.map(() => "CONFLICT")),
	);
	// START-27.3
	expect(
		results.flatMap(({ rejected }) => rejected.outcomes.map(({ copies, rels, uses }) => [copies, rels, uses])),
	).toEqual(
		results.flatMap(({ rejected }) =>
			reviewActions.map(() => [rejected.before.copies, rejected.before.rels, rejected.before.uses]),
		),
	);
	// START-27.4
	expect(results.map(({ unchanged }) => unchanged)).toEqual(results.map(({ expectedUnchanged }) => expectedUnchanged));
	// START-27.5
	expect(results.map(({ comments }) => comments)).toEqual(results.map(({ expectedComments }) => expectedComments));
	// START-27.6
	expect(compatible.map(({ actual }) => actual)).toEqual(compatible.map(({ expected }) => expected));
}, 60000);

it("START-28 저장 의미를 알 수 없는 기존 DB에 처음 기준을 기록할 때만 기존 사본 버전을 갱신한다", async () => {
	const names = Object.keys(legacyVersionSchema.collections);
	const result = [];
	for (const mode of ["startup", "admin"] as const) {
		const fixture = await createTestDatabase();
		const legacy = fixture.db as Kysely<Database>;
		try {
			const ids = await prepareLegacyCopies(legacy);
			const copies = () => Promise.all(names.map((name) => copyRowsOf(legacy, name)));
			const registry = () => Promise.all(names.map((name) => registryOf(legacy, name)));
			const before = await copies(),
				links = await relationRowsOf(legacy),
				uses = await usesRowsOf(legacy);
			const config = { name: "기존", dev: true };
			const engine = () => startMonti({ db: legacy, schema: legacyVersionSchema, config, schemaFile, configFile });
			await writeFile(
				schemaFile,
				`export default ${JSON.stringify(legacyVersionSchema)};
`,
			);
			if (mode === "admin") await migrate(legacy, "@monti-cms/core", coreMigrations);
			const apply = () =>
				mode === "startup"
					? migrateMonti({ db: legacy, schema: legacyVersionSchema, config })
					: engine().schema.update(legacyVersionSchema);
			await apply();
			const first = await copies(),
				meta = await registry();
			const observed = await observedVersions(engine(), first[names.indexOf("posts")], ids.trashed);
			const valid = first.every((rows, i) => validDistinct(meta[i], rows));
			const expectedObserved = rawVersions(
				meta[names.indexOf("posts")],
				first[names.indexOf("posts")].filter((row) => row.entry_id !== ids.trashed),
			);
			const actual = [
				first.map(withoutVersions),
				await relationRowsOf(legacy),
				await usesRowsOf(legacy),
				first.map(copyState),
			];
			const expected = [before, links, uses, before.map(copyState)];
			await apply();
			result.push({
				valid,
				observed,
				expectedObserved,
				actual,
				expected,
				meta,
				second: [await copies(), await registry()],
				recorded: [first, meta],
			});
		} finally {
			await fixture.drop();
		}
	}
	// START-28.1
	expect(result.map(({ valid, observed }) => [valid, observed])).toEqual(
		result.map(({ expectedObserved }) => [true, expectedObserved]),
	);
	// START-28.2
	expect(result.map(({ actual }) => actual)).toEqual(result.map(({ expected }) => expected));
	// START-28.3
	expect(result.map(({ meta }) => meta.map((x) => x?.semantic))).toEqual(
		result.map(() => names.map((name) => expectedSemantic(legacyVersionSchema, name))),
	);
	// START-28.4
	expect(result.map(({ second }) => second)).toEqual(result.map(({ recorded }) => recorded));
}, 60000);

it("START-29 시작 동기화가 실패하면 그 동기화의 사본·저장 의미 기록이 함께 원복된다", async () => {
	await syncVersions(versionSchema);
	await seedVersionCopies(db);
	const before = {
		columns: await columnDefinitionsOf(testDb.db, "posts_data"),
		copies: await allVersionCopies(),
		comments: await allVersionComments(),
	};
	const failed = await migrateMonti({
		db: holdingAfter(db, /(insert into|update)\s+"?__monti_collection_versions"?/i, async () => {
			throw new Error("커밋 전 실패");
		}),
		schema: noOld,
		config: versionConfig,
	}).then(
		() => false,
		() => true,
	);
	// START-29.1
	expect(failed).toBe(true);
	// START-29.2
	expect([await columnDefinitionsOf(testDb.db, "posts_data"), await allVersionCopies()]).toEqual([
		before.columns,
		before.copies,
	]);
	// START-29.3
	expect(await allVersionComments()).toEqual(before.comments);
}, 60000);

it("START-30 개발 시작 동기화에서 저장 의미가 먼저 바뀌면 잠금을 기다린 이전 요청은 거절된다", async () => {
	await syncVersions(versionSchema);
	const cases = [];
	for (const action of reviewActions) {
		await syncVersions(versionSchema);
		const ids = await seedVersionCopies(db);
		const reviewed = await readDraft(start([], versionSchema), ids.published);
		const before = await copyRowsOf(db, "posts"),
			rels = await relationRowsOf(db);
		const [first, stale] = await overlap(
			db,
			(hold) =>
				migrateMonti({
					db: holdingAfter(db, /(insert into|update)\s+"?__monti_collection_versions"?/i, hold),
					schema: logicalText,
					config: versionConfig,
				}),
			() =>
				reviewedOperation(start([], versionSchema), action, reviewed, { ...reviewed.fields, keep: "이전 화면 저장" }),
			{ waits: true },
		);
		const after = await copyRowsOf(db, "posts");
		cases.push({
			first: first.code,
			stale: stale.code,
			actual: [after, await relationRowsOf(db), copyState(after)],
			expected: [before, rels, copyState(before)],
		});
	}
	// START-30.1
	expect(cases.map(({ first }) => first)).toEqual(reviewActions.map(() => null));
	// START-30.2
	expect(cases.map(({ stale }) => stale)).toEqual(reviewActions.map(() => "CONFLICT"));
	// START-30.3
	expect(cases.map(({ actual }) => actual)).toEqual(cases.map(({ expected }) => expected));
}, 60000);

it("START-31 구버전 DB의 사본과 사용자 필드를 손상하지 않고 버전 저장을 도입한다", async () => {
	const ids = await prepareLegacyCopies(db);
	const before = await copyRowsOf(db, "posts"),
		links = await relationRowsOf(db),
		ledger = await recordedMigrations(testDb.db);
	const config = { name: "기존", dev: true };
	await migrateMonti({ db, schema: legacyVersionSchema, config });
	const after = await copyRowsOf(db, "posts"),
		meta = await registryOf(db, "posts"),
		engine = start([], legacyVersionSchema, { dev: true });
	const observed = await observedVersions(engine, after, ids.trashed);
	const expectedObserved = rawVersions(
		meta,
		after.filter((row) => row.entry_id !== ids.trashed),
	);
	const fields = (await readDraft(engine, ids.published)).fields;
	const first = [await copyRowsOf(db, "posts"), await registryOf(db, "posts")];
	await migrateMonti({ db, schema: legacyVersionSchema, config });
	const repeat = [await copyRowsOf(db, "posts"), await registryOf(db, "posts")];
	const fresh = await createTestDatabase();
	let freshEvidence: unknown;
	try {
		const freshDb = fresh.db as Kysely<Database>;
		await migrateMonti({ db: freshDb, schema: legacyVersionSchema, config });
		const client = startMonti({ db: freshDb, schema: legacyVersionSchema, config, schemaFile, configFile });
		const created = await client.entries.create({
			collection: "posts",
			locale: "ko",
			fields: { version: "새 필드", revision: "새 revision", schema_epoch: "새 epoch" },
		});
		const opened = await readDraft(client, created.id);
		const updated = await codeOf(
			reviewedOperation(client, "update", opened, { ...opened.fields, version: "수정 필드" }),
		);
		freshEvidence = {
			created: opened.fields,
			valid: typeof opened.version === "string",
			updated,
			stored: (await readDraft(client, created.id)).fields.version,
		};
	} finally {
		await fresh.drop();
	}
	const collisions = [];
	for (const ddl of ["create table __monti_revision_seq (value text)", "create sequence __monti_collection_versions"]) {
		const fixture = await createTestDatabase();
		const other = fixture.db as Kysely<Database>;
		try {
			await prepareLegacyCopies(other);
			await sql.raw(ddl).execute(other);
			const objects = async () =>
				(
					await sql`select relname,relkind from pg_class where relnamespace=current_schema()::regnamespace and relname like '__monti_%' order by relname`.execute(
						other,
					)
				).rows;
			const saved = [await objects(), await copyRowsOf(other, "posts"), await recordedMigrations(fixture.db)];
			const failed = await migrateMonti({ db: other, schema: legacyVersionSchema, config }).then(
				() => false,
				() => true,
			);
			collisions.push({
				failed,
				actual: [await objects(), await copyRowsOf(other, "posts"), await recordedMigrations(fixture.db)],
				saved,
			});
		} finally {
			await fixture.drop();
		}
	}
	// START-31.1
	expect([
		withoutVersions(after),
		await relationRowsOf(db),
		{ version: fields.version, revision: fields.revision, schema_epoch: fields.schema_epoch, layout: fields.layout },
	]).toEqual([
		before,
		links,
		{
			version: "사용자 버전",
			revision: "사용자 revision",
			schema_epoch: "사용자 schema epoch",
			layout: {
				option: "one",
				fields: {
					text: "유지",
					target: [ids.target],
					version: "하위 버전",
					revision: "하위 revision",
					schema_epoch: "하위 schema epoch",
				},
			},
		},
	]);
	// START-31.2
	expect([copyClocks(after), copyState(after)]).toEqual([copyClocks(before), copyState(before)]);
	// START-31.3
	expect([validDistinct(meta, after), observed]).toEqual([true, expectedObserved]);
	// START-31.4
	expect((await recordedMigrations(testDb.db)).filter(([, name]) => name === "0001-initial")).toEqual(ledger);
	// START-31.5
	expect(repeat).toEqual(first);
	// START-31.6
	expect(freshEvidence).toEqual({
		created: { version: "새 필드", revision: "새 revision", schema_epoch: "새 epoch" },
		valid: true,
		updated: null,
		stored: "수정 필드",
	});
	// START-31.7
	expect(collisions.map(({ failed, actual }) => [failed, actual])).toEqual(
		collisions.map(({ saved }) => [true, saved]),
	);
}, 90000);

it("START-34 시작할 수 없는 작업 경로의 충돌은 DB 준비 전에 거절한다", async () => {
	const tag = defineWrite({ input: z.object({ name: z.string() }), run: tagRun });
	const collisions: Plugin[][] = [
		[{ name: "core-path", operations: { entries: { get: tag } } }],
		[
			{ name: "first", operations: { extra: { tag } } },
			{ name: "second", operations: { extra: { tag } } },
		],
		[{ name: "method", operations: { withStoredKey: { tag } } }],
	];
	const codes = [];
	for (const plugins of collisions) codes.push(await pluginCodes(plugins, false));
	// START-34.1
	expect(codes).toEqual(collisions.map(() => Array(3).fill("CONFLICT")));
	// START-34.2
	expect(await tableExists(testDb.db, "migrations")).toBe(false);
});

async function rejectedMessage(call: () => unknown): Promise<string | null> {
	return Promise.resolve()
		.then(call)
		.then(
			() => null,
			(error: Error) => error.message,
		);
}

it("START-35 중복 마이그레이션 단계 이름을 가진 설정은 단계 실행 전에 거절한다", async () => {
	const existing = await createTestDatabase();
	const existingDb = existing.db as Kysely<Database>;
	const initialStep = {
		name: "same",
		up: async (tx: MigrationDb) => {
			await sql`create table step_witness (id int)`.execute(tx);
		},
	};
	const name = "duplicate-steps";
	try {
		await migrateMonti({
			db: existingDb,
			schema,
			config: { name: "Monti Blog", plugins: [{ name, migrations: [initialStep] }] },
		});
		const before = await recordedMigrations(existing.db);
		let executed = 0;
		const step = {
			name: "same",
			up: async () => {
				executed += 1;
			},
		};
		const steps = [step, step];
		const plugins: Plugin[] = [{ name, migrations: steps }];
		const messages = [];
		for (const on of [db, existingDb]) {
			const calls = [...pluginCalls(plugins, on), () => migrate(on, name, steps)];
			messages.push(await Promise.all(calls.map(rejectedMessage)));
		}
		// START-35.1
		expect(messages).toEqual([
			Array(5).fill('마이그레이션 단계 이름 "same"이 중복된다'),
			Array(5).fill('마이그레이션 단계 이름 "same"이 중복된다'),
		]);
		// START-35.2
		expect([
			executed,
			await tableExists(testDb.db, "migrations"),
			await recordedMigrations(existing.db),
			await tableExists(existing.db, "step_witness"),
		]).toEqual([0, false, before, true]);
	} finally {
		await existing.drop();
	}
});

const usageSchema: Schema = {
	locales: ["ko"],
	collections: {
		posts: {
			body: true,
			fields: {
				cover: { type: "media" },
				gallery: { type: "media", many: true },
				layout: {
					type: "conditional",
					options: {
						hero: {
							fields: {
								image: { type: "media" },
								photos: { type: "media", many: true },
							},
						},
					},
				},
			},
		},
	},
};
const mediaPaths = ["body", "cover", "gallery", "layout.hero.image", "layout.hero.photos"];
function entryUses(source_id: string, media_id: string, paths = mediaPaths) {
	return paths.map((field_path) => ({ source_kind: "entry", source_id, media_id, field_path }));
}
async function usageRows() {
	return db
		.selectFrom("media_uses")
		.selectAll()
		.orderBy("source_kind")
		.orderBy("source_id")
		.orderBy("field_path")
		.orderBy("media_id")
		.execute();
}
type UseRow = Awaited<ReturnType<typeof usageRows>>[number];
function sortedUses(uses: UseRow[]) {
	return uses
		.map(({ source_kind, source_id, media_id, field_path }) =>
			JSON.stringify([source_kind, source_id, field_path, media_id]),
		)
		.sort();
}
async function usageContent(database = db) {
	const rows = database.withTables<Record<string, Record<string, unknown>>>();
	return [
		await rows.selectFrom("posts").selectAll().orderBy("id").execute(),
		await copyRowsOf(database, "posts"),
		await relationRowsOf(database),
		await database.selectFrom("media").selectAll().orderBy("id").execute(),
	];
}

it("START-32 기존 적용 DB의 글 미디어 사용처를 모든 저장 사본의 참조로 교정한다", async () => {
	await migrate(db, "@monti-cms/core", coreMigrations.slice(0, 2));
	await runStatements(planSchemaDiff({ collections: {} }, usageSchema));
	const a = randomUUID(),
		b = randomUUID();
	await db
		.insertInto("media")
		.values(
			[a, b].map((id) => ({
				id,
				folder_id: null,
				key: randomUUID(),
				filename: "seed.png",
				mime_type: "image/png",
				size: 4,
			})),
		)
		.execute();
	const rows = db.withTables<Record<string, Record<string, unknown>>>();
	const ids = [randomUUID(), randomUUID()];
	for (const [i, id] of ids.entries()) {
		await rows
			.insertInto("posts")
			.values({ id, source_locale: "ko", trashed_at: i === 1 ? new Date() : null })
			.execute();
		for (const [status, media_id] of [
			["draft", b],
			["published", a],
		] as const) {
			await rows
				.insertInto("posts_data")
				.values({
					entry_id: id,
					locale: "ko",
					status,
					slug: `post-${id}`,
					cover: media_id,
					layout: "hero",
					layout__hero__image: media_id,
					body: JSON.stringify({
						blocks: [{ id: "q", type: "quote", children: [{ id: "i", type: "image", attrs: { mediaId: media_id } }] }],
					}),
					published_at: status === "published" ? new Date("2025-01-01") : null,
				})
				.execute();
			await rows
				.insertInto("posts_rels")
				.values(
					["gallery", "layout.hero.photos"].map((path) => ({
						entry_id: id,
						locale: "ko",
						status,
						path,
						position: 0,
						media_id,
					})),
				)
				.execute();
		}
		await db.insertInto("media_uses").values(entryUses(id, b)).execute();
	}
	const unrelated = ["template", "inbox"].map((source_kind) => ({
		source_kind,
		source_id: randomUUID(),
		media_id: a,
		field_path: "body",
	}));
	await db.insertInto("media_uses").values(unrelated).execute();
	const before = await usageContent();
	await migrate(db, "@monti-cms/core", coreMigrations);
	const after = await usageRows();
	// START-32.1
	expect(sortedUses(after.filter((row) => row.source_kind === "entry"))).toEqual(
		sortedUses(ids.flatMap((id) => [...entryUses(id, a), ...entryUses(id, b)])),
	);
	// START-32.2
	expect([sortedUses(after.filter((row) => row.source_kind !== "entry")), await usageContent()]).toEqual([
		sortedUses(unrelated),
		before,
	]);
	const history = await recordedMigrations(testDb.db);
	await migrate(db, "@monti-cms/core", coreMigrations);
	// START-32.3
	expect([await usageRows(), await recordedMigrations(testDb.db), await usageContent()]).toEqual([
		after,
		history,
		before,
	]);
});

it("START-33 미디어 사용처 교정은 동시 쓰기와 충돌해도 오래된 사용처나 고아 행을 남기지 않는다", async () => {
	const storage = createMemoryStorage(),
		config = { dev: true, storage };
	await prepare([], usageSchema, config);
	const monti = start([], usageSchema, config);
	const createMedia = async () => {
		const { key } = await monti.media.startUpload({ mime_type: "image/png", size: 4 });
		storage.seed(key, { mime: "image/png", size: 4 });
		return (await monti.media.create({ key })).id;
	};
	const a = await createMedia(),
		b = await createMedia();
	const entry = await monti.entries.create({ collection: "posts", locale: "ko", slug: "post", fields: { cover: a } });
	await monti.entries.publish(reviewedPublication(entry));
	await monti.entries.update({ id: entry.id, fields: { cover: b } });
	const draft = await monti.entries.get({ id: entry.id, draft: true });
	const run = (name: string) => migrate(db, "usage-reindex-test", [{ name, up: reindexRegisteredEntryMediaUses }]);
	const heldWrite = async (name: string, write: (pause: () => Promise<void>) => Promise<unknown>) => {
		const hold = gate();
		const writing = write(hold.pass);
		await Promise.race([hold.reached, writing]);
		const settled = Promise.allSettled([writing, run(name)]);
		try {
			await waitForLockWaits(db, 1);
		} finally {
			hold.open();
		}
		return settled;
	};
	const publication = await heldWrite("publish", (pause) =>
		monti.transaction(async (tx) => {
			await tx.entries.publish(reviewedPublication(draft));
			await pause();
		}),
	);
	await monti.trash.move({ id: a });
	const removed = await heldWrite("delete", (pause) =>
		monti.transaction(async (tx) => {
			await tx.trash.delete({ id: a });
			await pause();
		}),
	);
	// START-33.1
	expect([
		[...publication, ...removed].map((result) => result.status),
		sortedUses(await usageRows()),
		await db.selectFrom("media").select("id").where("id", "=", a).execute(),
	]).toEqual([["fulfilled", "fulfilled", "fulfilled", "fulfilled"], sortedUses(entryUses(entry.id, b, ["cover"])), []]);
	await db.deleteFrom("media_uses").where("source_id", "=", entry.id).execute();
	const before = [await usageRows(), await recordedMigrations(testDb.db), await usageContent()];
	const hold = gate();
	const blocked = db.transaction().execute(async (tx) => {
		await lockSchemaChanges(tx);
		await hold.pass();
	});
	await Promise.race([hold.reached, blocked]);
	let error: string | null;
	try {
		error = await run("retry").then(
			() => null,
			(error) => String(error.message),
		);
	} finally {
		hold.open();
		await blocked;
	}
	// START-33.2
	expect([error, [await usageRows(), await recordedMigrations(testDb.db), await usageContent()]]).toEqual([
		expect.stringContaining("다시 실행"),
		before,
	]);
	await run("retry");
	// START-33.3
	expect(sortedUses(await usageRows())).toEqual(sortedUses(entryUses(entry.id, b, ["cover"])));
});

/** 기존 SQL의 내용과 발행 상태를 실제 구형 물리 테이블로 준비한다. 새 미디어는 발행본의 본문에만 있다. */
async function legacyMediaFixture(database: Kysely<Database>) {
	const ids = await prepareLegacyCopies(database);
	const media = randomUUID();
	await database
		.insertInto("media")
		.values({
			id: media,
			folder_id: null,
			key: randomUUID(),
			filename: "live-only.png",
			mime_type: "image/png",
			size: 4,
		})
		.execute();
	const body = JSON.stringify({ blocks: [{ id: "image", type: "image", attrs: { mediaId: media } }] });
	await sql`update posts_data set body=${body}::jsonb where entry_id=${ids.published} and locale='ko' and status='published'`.execute(
		database,
	);
	return { media, id: ids.published };
}

async function registerLegacyMedia(database: Kysely<Database>, includeQueue: boolean) {
	await migrate(database, "@monti-cms/core", includeQueue ? coreMigrations : coreMigrations.slice(0, 2));
	const snapshot = snapshotOf(legacyVersionSchema);
	const previous = {
		collections: Object.fromEntries(
			Object.entries(snapshot.collections).map(([name, { data, rels }]) => [name, { data, rels }]),
		),
	};
	await database.transaction().execute(async (tx) => {
		for (const statement of planSchemaDiff(previous, legacyVersionSchema)) await sql.raw(statement).execute(tx);
	});
}
function legacyMediaClient(database: Kysely<Database>, storage = createMemoryStorage()) {
	return startMonti({
		db: database,
		schema: legacyVersionSchema,
		config: { name: "기존", storage },
		schemaFile,
		configFile,
	});
}
function liveUse(id: string) {
	return { source_kind: "entry", source_id: id, field_path: "body" };
}
async function mediaGuardError(run: Promise<unknown>) {
	return run.then(
		() => null,
		(error) => ({ code: error.code, message: String(error.message) }),
	);
}
const needsUsageMigration = { code: "CONFLICT", message: expect.stringContaining("monti migrate up") };

it("MED-READ-11 기존 사용처 교정이 끝나기 전에는 불완전한 사용처를 돌려주지 않는다", async () => {
	const result = [];
	for (const pending of [false, true]) {
		const fixture = await createTestDatabase();
		const legacy = fixture.db as Kysely<Database>;
		try {
			const { media, id } = await legacyMediaFixture(legacy);
			await registerLegacyMedia(legacy, pending);
			const client = legacyMediaClient(legacy);
			const item = await client.entries.create({
				collection: "posts",
				locale: "ko",
				slug: "new-write",
				fields: { keep: "a" },
			});
			await client.entries.update({ id: item.id, fields: { keep: "b" } });
			const saved = await client.entries.get({ id: item.id, draft: true });
			const pub = await client.entries.publish(reviewedPublication(saved));
			const read = await client.entries.get({ id: item.id, draft: true });
			const unpub = await client.entries.unpublish(reviewedPublication(read));
			const ordinary = [
				saved.fields.keep,
				pub.locales.ko,
				read.fields.keep,
				unpub.locales.ko,
				(await client.media.list()).items.some((row) => row.id === media),
			];
			const before = [
				await usesRowsOf(legacy),
				await copyRowsOf(legacy, "posts"),
				await recordedMigrations(fixture.db),
			];
			const error = await mediaGuardError(client.media.get({ id: media }));
			const after = [await usesRowsOf(legacy), await copyRowsOf(legacy, "posts"), await recordedMigrations(fixture.db)];
			await migrateMonti({ db: legacy, schema: legacyVersionSchema, config: { name: "기존" } });
			result.push({
				ordinary,
				error,
				before,
				after,
				uses: (await client.media.get({ id: media })).uses,
				expected: [liveUse(id)],
			});
		} finally {
			await fixture.drop();
		}
	}
	// MED-READ-11.1
	expect(result.map(({ ordinary }) => ordinary)).toEqual(
		Array.from({ length: 2 }, () => ["b", "published", "b", "draft", true]),
	);
	// MED-READ-11.2
	expect(result.map(({ error, after }) => [error, after])).toEqual(
		result.map(({ before }) => [needsUsageMigration, before]),
	);
	// MED-READ-11.3
	expect(result.map(({ uses }) => uses)).toEqual(result.map(({ expected }) => expected));
}, 60000);

it("START-36 새 컬렉션의 등록과 기존 컬렉션의 늦은 등록에서 사용처 준비 상태를 구분한다", async () => {
	await migrate(db, "@monti-cms/core", coreMigrations);
	await runStatements(planSchemaDiff({ collections: {} }, usageSchema));
	const storage = createMemoryStorage();
	const client = start([], usageSchema, { storage });
	const { key } = await client.media.startUpload({ mime_type: "image/png", size: 4 });
	storage.seed(key, { mime: "image/png", size: 4 });
	const media = await client.media.create({ key });
	const emptyUses = (await client.media.get({ id: media.id })).uses;
	const item = await client.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "fresh",
		fields: { cover: media.id },
	});
	// START-36.1
	expect([emptyUses, (await client.media.get({ id: media.id })).uses]).toEqual([
		[],
		[{ source_kind: "entry", source_id: item.id, field_path: "cover" }],
	]);
	const direct = await createTestDatabase(),
		dev = await createTestDatabase();
	try {
		const late = direct.db as Kysely<Database>,
			synced = dev.db as Kysely<Database>;
		const old = await legacyMediaFixture(late),
			registered = await legacyMediaFixture(synced);
		await registerLegacyMedia(late, true);
		const lateClient = legacyMediaClient(late);
		const error = await mediaGuardError(lateClient.media.get({ id: old.media }));
		const prior = await recordedMigrations(direct.db);
		await migrateMonti({ db: late, schema: legacyVersionSchema, config: { name: "기존" } });
		// START-36.2
		expect([error, await recordedMigrations(direct.db), (await lateClient.media.get({ id: old.media })).uses]).toEqual([
			needsUsageMigration,
			prior,
			[liveUse(old.id)],
		]);
		const before = await copyRowsOf(synced, "posts"),
			relations = await relationRowsOf(synced);
		await migrateMonti({ db: synced, schema: legacyVersionSchema, config: { name: "기존", dev: true } });
		const after = await copyRowsOf(synced, "posts");
		// START-36.3
		expect([
			(await legacyMediaClient(synced).media.get({ id: registered.media })).uses,
			withoutVersions(after),
			copyState(after),
			await relationRowsOf(synced),
			validDistinct(await registryOf(synced, "posts"), after),
		]).toEqual([[liveUse(registered.id)], before, copyState(before), relations, true]);
	} finally {
		await Promise.all([direct.drop(), dev.drop()]);
	}
}, 60000);

it("TRH-DEL-10 미디어 사용처 교정 전에 미디어를 영구 삭제하지 않는다", async () => {
	const fixtures: TestDatabase[] = [],
		results = [];
	try {
		for (const pending of [false, true]) {
			const fixture = await createTestDatabase();
			fixtures.push(fixture);
			const legacy = fixture.db as Kysely<Database>;
			await legacyMediaFixture(legacy);
			await registerLegacyMedia(legacy, pending);
			const storage = createMemoryStorage();
			const client = legacyMediaClient(legacy, storage);
			const folder = await client.folders.create({ scope: "media", name: "미디어" });
			const createMedia = async (folder_id?: string) => {
				const { key } = await client.media.startUpload({ mime_type: "image/png", size: 4 });
				storage.seed(key, { mime: "image/png", size: 4 });
				return client.media.create({ key, folder_id });
			};
			const a = await createMedia(),
				b = await createMedia(folder.id);
			const item = await client.entries.create({ collection: "posts", locale: "ko", slug: "to-delete" });
			for (const id of [a.id, folder.id, item.id]) await client.trash.move({ id });
			const snapshot = async () => [
				await usageContent(legacy),
				await usesRowsOf(legacy),
				await legacy.selectFrom("folders").selectAll().orderBy("id").execute(),
				await legacy.selectFrom("loose_files").selectAll().orderBy("key").execute(),
			];
			const before = await snapshot(),
				failures = [];
			for (const input of [{ id: a.id }, { id: folder.id }, { ids: [item.id, a.id] }, { all: true } as const]) {
				failures.push([await mediaGuardError(client.trash.delete(input)), await snapshot()]);
			}
			results.push({ legacy, client, folder, a, b, item, before, failures });
		}
		// TRH-DEL-10.1
		expect(results.map(({ failures }) => failures)).toEqual(
			results.map(({ before }) => Array.from({ length: 4 }, () => [needsUsageMigration, before])),
		);
		const removedEntries = [];
		for (const { legacy, client, item } of results) {
			await client.trash.delete({ id: item.id });
			removedEntries.push(
				await legacy
					.withTables<Record<string, Record<string, unknown>>>()
					.selectFrom("posts")
					.select("id")
					.where("id", "=", item.id)
					.execute(),
			);
		}
		// TRH-DEL-10.2
		expect(removedEntries).toEqual([[], []]);
		const afterRepair = [];
		for (const { legacy, client, folder, a, b } of results) {
			await migrateMonti({ db: legacy, schema: legacyVersionSchema, config: { name: "기존" } });
			await client.trash.delete({ id: a.id });
			await client.trash.delete({ id: folder.id });
			afterRepair.push([
				await legacy.selectFrom("media").select("id").where("id", "in", [a.id, b.id]).execute(),
				await legacy.selectFrom("folders").select("id").where("id", "=", folder.id).execute(),
				(await legacy.selectFrom("loose_files").select("key").execute()).map(({ key }) => key).sort(),
			]);
		}
		// TRH-DEL-10.3
		expect(afterRepair).toEqual(results.map(({ a, b }) => [[], [], [a.key, b.key].sort()]));
	} finally {
		await Promise.all(fixtures.map((fixture) => fixture.drop()));
	}
}, 60000);
