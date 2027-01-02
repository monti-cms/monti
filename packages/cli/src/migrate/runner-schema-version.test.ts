import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	coreMigrations,
	type Database,
	type Entry,
	type Monti,
	migrate,
	type Schema,
	startMonti,
} from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { expect, it } from "vitest";
import {
	columnsOf,
	createTestDatabase,
	recordedMigrations,
	type TestDatabase,
	tableExists,
} from "../__test__/database";
import {
	catalogCollection,
	expectedSemantic,
	legacyMigrationSchema,
	legacySnapshotOf,
	type Metadata,
	migrationSchema,
	registryOf,
	relationSchema,
	reviewed,
	selectSchema,
	type Versioned,
} from "../__test__/schema-migration";
import { generateMigration, listMigrationFiles } from "./files";
import { type LoadedProject, runMigrations } from "./runner";

type Copy = Record<string, unknown> & {
	entry_id: string;
	locale: string;
	status: "draft" | "published";
	updated_at: Date;
};
type Row = Record<string, unknown>;

interface Site {
	test: TestDatabase;
	root: string;
	dir: string;
	original: Schema;
	entries: [Entry, Entry, Entry];
}

function project(root: string, schema: Schema): LoadedProject {
	return {
		config: { name: "버전 테스트", dev: false },
		schema,
		configFile: path.join(root, "monti.config.ts"),
		schemaFile: path.join(root, "monti.schema.ts"),
	};
}

function copies(db: Kysely<Database>, table = "posts_data"): Promise<Copy[]> {
	return sql<Copy>`select * from ${sql.table(table)} order by entry_id, locale, status`
		.execute(db)
		.then(({ rows }) => rows);
}

function relations(db: Kysely<Database>, table = "posts_rels"): Promise<Row[]> {
	return db
		.withTables<Record<string, Row>>()
		.selectFrom(table)
		.selectAll()
		.orderBy("entry_id")
		.orderBy("locale")
		.orderBy("status")
		.orderBy("path")
		.orderBy("position")
		.execute();
}

async function relevantRows(db: Kysely<Database>) {
	return {
		copies: await copies(db),
		rels: await relations(db),
		uses: await db
			.selectFrom("media_uses")
			.selectAll()
			.orderBy("source_id")
			.orderBy("field_path")
			.orderBy("media_id")
			.execute(),
	};
}

async function databaseState(db: Kysely<Database>) {
	return {
		columns: await columnsOf(db, "posts_data"),
		rows: await relevantRows(db),
		notes: await copies(db, "notes_data"),
		catalog: await copies(db, `${catalogCollection}_data`),
		metadata: await Promise.all(["posts", "notes", catalogCollection].map((name) => registryOf(db, name))),
		history: await recordedMigrations(db),
		firstStageSaved: await tableExists(db, "first_stage_copies"),
	};
}

const key = ({ entry_id, locale, status }: Copy) => JSON.stringify([entry_id, locale, status]);

/** 실제 DB 행으로 사본 상태(발행 없음, 동일 버전, 작업본이 늦음)를 계산한다. */
function publicationStates(rows: Copy[]) {
	return rows
		.filter(({ status }) => status === "draft")
		.map((draft) => {
			const live = rows.find(
				(row) => row.entry_id === draft.entry_id && row.locale === draft.locale && row.status === "published",
			);
			return [
				draft.entry_id,
				draft.locale,
				live === undefined
					? "draft"
					: Object.hasOwn(draft, "__monti_revision")
						? draft.__monti_revision === live.__monti_published_from_revision
							? "published"
							: "changed"
						: draft.updated_at > live.updated_at
							? "changed"
							: "published",
			];
		});
}

function versions(meta: Metadata | null, rows: Copy[]) {
	return rows.map((row) =>
		meta === null || typeof row.__monti_revision !== "string" ? null : `v1:${meta.epoch}:${row.__monti_revision}`,
	);
}
function validVersions(meta: Metadata | null, rows: Copy[]) {
	const values = versions(meta, rows);
	return (
		meta !== null &&
		values.every((value) => value !== null && /^v1:[1-9][0-9]*:[1-9][0-9]*$/.test(value)) &&
		new Set(values).size === values.length
	);
}
function advancing(old: Metadata | null, current: Metadata | null, before: Copy[], after: Copy[]) {
	return (
		old !== null &&
		current !== null &&
		BigInt(current.epoch) > BigInt(old.epoch) &&
		validVersions(old, before) &&
		validVersions(current, after) &&
		before.length === after.length &&
		before.every((row, i) => key(row) === key(after[i]) && versions(old, [row])[0] !== versions(current, [after[i]])[0])
	);
}
function preserved(old: Metadata | null, current: Metadata | null, before: Copy[], after: Copy[]) {
	return (
		old !== null &&
		current !== null &&
		old.epoch === current.epoch &&
		validVersions(old, before) &&
		validVersions(current, after) &&
		before.length === after.length &&
		before.every((row, i) => key(row) === key(after[i]) && versions(old, [row])[0] === versions(current, [after[i]])[0])
	);
}
function stableCopies(rows: Copy[], omit: readonly string[] = []) {
	return rows.map((row) => Object.fromEntries(Object.entries(row).filter(([name]) => !omit.includes(name))));
}
function legacyRows(rows: Copy[]) {
	return stableCopies(rows, ["__monti_revision", "__monti_published_from_revision"]);
}
function versionCorrect(
	old: Metadata | null,
	current: Metadata | null,
	before: Copy[],
	after: Copy[],
	omit: readonly string[] = [],
	compatible = false,
) {
	return {
		versionContract: (compatible ? preserved : advancing)(old, current, before, after),
		states: publicationStates(after),
		stable: stableCopies(after, omit),
	};
}
function expectedVersion(before: Copy[], omit: readonly string[] = []) {
	return { versionContract: true, states: publicationStates(before), stable: stableCopies(before, omit) };
}
/** 글 편집·발행·취소의 세 이전 요청은 서로 다른 글에 적용하여 독립적인 결과를 관찰한다. */
async function seed(monti: Monti, db: Kysely<Database>): Promise<Site["entries"]> {
	const note = await monti.entries.create({
		collection: "notes",
		locale: "ko",
		slug: "note",
		fields: { title: "Other" },
	});
	await monti.entries.create({
		collection: catalogCollection,
		locale: "ko",
		slug: "literal",
		fields: { title: "그대로" },
	});
	const related = [note.id];
	const body = { blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "본문 보존" }] }] };
	const create = (title: string, slug: string) =>
		monti.entries.create({
			collection: "posts",
			locale: "ko",
			slug,
			fields: { title, obsolete: "삭제 전 값", related, secondary: related },
			body,
		});
	const draft = await create("Draft", "draft");
	const changed = await create("Changed", "changed");
	await monti.entries.publish({ ...reviewed(changed), published_at: "2026-11-01T09:00:00.000Z" });
	await monti.entries.update({ id: changed.id, fields: { ...changed.fields, title: "Updated" } });
	const translation = await monti.entries.addLocale({
		id: changed.id,
		locale: "en",
		slug: "translated",
		fields: { title: "Translation", related, secondary: related },
		body,
	});
	await monti.entries.publish({ ...reviewed(translation), published_at: "2026-11-02T09:00:00.000Z" });
	const live = await create("Public", "public");
	await monti.entries.publish({ ...reviewed(live), published_at: "2026-11-01T09:00:00.000Z" });
	const trashed = await monti.entries.create({ collection: "posts", locale: "ko", slug: "trashed" });
	await monti.trash.move({ id: trashed.id });
	// 미래 시각·발행됨(동일 시각)·바뀜(작업본이 더 늦음)도 같은 갱신 계약을 거친다.
	await sql`update posts_data set updated_at = '2090-01-01T00:00:00.000Z'::timestamptz +
		case when entry_id = ${changed.id} and status = 'draft' then interval '1 millisecond' else interval '0' end
		where locale = 'ko' and entry_id in (${changed.id}, ${live.id})`.execute(db);
	const read = (id: string) => monti.entries.get({ id, locale: "ko", draft: true });
	return [await read(draft.id), await read(changed.id), await read(live.id)];
}

async function withSite<T>(run: (site: Site) => Promise<T>): Promise<T> {
	const test = await createTestDatabase();
	const root = await mkdtemp(path.join(tmpdir(), "monti-cli-schema-"));
	const dir = path.join(root, "migrations");
	try {
		const original = structuredClone(migrationSchema);
		await generateMigration({ dir, schema: original, name: "init" });
		await runMigrations({ db: test.db, project: project(root, original), dir });
		const monti = startMonti({ db: test.db, ...project(root, original) });
		return await run({ test, root, dir, original, entries: await seed(monti, test.db) });
	} finally {
		await test.drop();
		await rm(root, { recursive: true, force: true });
	}
}

function codeOf(run: Promise<unknown>): Promise<string | null> {
	return run.then(
		() => null,
		(error: { code?: string }) => error.code ?? String(error),
	);
}

function staleRequests(monti: Monti, entries: Site["entries"]) {
	const [update, publish, unpublish] = entries;
	return [
		codeOf(
			monti.entries.update({
				id: update.id,
				locale: update.locale,
				expected_version: (update as Versioned).version,
				fields: update.fields,
			}),
		),
		codeOf(monti.entries.publish(reviewed(publish))),
		codeOf(monti.entries.unpublish(reviewed(unpublish))),
	];
}

async function apply(site: Site, next: Schema) {
	const generated = await generateMigration({ dir: site.dir, schema: next });
	const applied = await runMigrations({ db: site.test.db, project: project(site.root, next), dir: site.dir });
	return { filename: generated?.filename, applied };
}

it("CLI-MGR-13 생성한 운영 마이그레이션도 영향받은 컬렉션의 검토 버전을 무효화한다", async () => {
	const removed = structuredClone(migrationSchema);
	delete removed.collections.posts.fields.obsolete;
	const cases = [[removed, migrationSchema], [selectSchema()], [relationSchema(), migrationSchema]];
	const observed = [];
	for (const changes of cases) {
		observed.push(
			await withSite(async (site) => {
				const db = site.test.db;
				const other = { notes: await copies(db, "notes_data"), catalog: await copies(db, `${catalogCollection}_data`) };
				const versions = [];
				const metadata = [];
				for (const [step, next] of changes.entries()) {
					const before = await copies(db),
						beforeMeta = await registryOf(db, "posts");
					const result = await apply(site, next);
					const after = await copies(db);
					versions.push({
						actual: versionCorrect(
							beforeMeta,
							await registryOf(db, "posts"),
							before,
							after,
							["obsolete"],
							changes[0] === removed && step === 1,
						),
						expected: expectedVersion(before, ["obsolete"]),
					});
					metadata.push({
						actual: {
							comment: (await registryOf(db, "posts"))?.semantic,
							filename: result.filename,
							applied: result.applied,
							history: (await recordedMigrations(db))
								.filter(([source]) => source === "project")
								.map(([, name]) => name),
						},
						expected: { comment: expectedSemantic(next, "posts"), file: `000${step + 2}_schema_update.sql` },
					});
				}
				const beforeRequests = await relevantRows(db);
				const monti = startMonti({ db, ...project(site.root, changes[changes.length - 1]) });
				const codes = await Promise.all(staleRequests(monti, site.entries));
				return {
					versions,
					metadata,
					codes,
					beforeRequests,
					afterRequests: await relevantRows(db),
					other,
					otherAfter: { notes: await copies(db, "notes_data"), catalog: await copies(db, `${catalogCollection}_data`) },
				};
			}),
		);
	}
	const versions = observed.flatMap((result) => result.versions);
	// CLI-MGR-13.1
	expect(versions.map(({ actual }) => actual)).toEqual(versions.map(({ expected }) => expected));
	// CLI-MGR-13.2
	expect(observed.map(({ codes }) => codes)).toEqual(cases.map(() => ["CONFLICT", "CONFLICT", "CONFLICT"]));
	// CLI-MGR-13.3
	expect(observed.map(({ afterRequests }) => afterRequests)).toEqual(
		observed.map(({ beforeRequests }) => beforeRequests),
	);
	// CLI-MGR-13.4
	expect(observed.map(({ otherAfter }) => otherAfter)).toEqual(observed.map(({ other }) => other));
	const metadata = observed.flatMap((result) => result.metadata);
	// CLI-MGR-13.5
	expect(
		metadata.map(({ actual }) => ({
			comment: actual.comment,
			applied: actual.applied,
			recorded: actual.history.includes(actual.filename ?? ""),
		})),
	).toEqual(metadata.map(({ expected }) => ({ comment: expected.comment, applied: [expected.file], recorded: true })));
}, 60_000);

async function seedLegacy(db: Kysely<Database>) {
	const t = db.withTables<Record<string, Row>>();
	const note = randomUUID(),
		id = randomUUID(),
		unsent = randomUUID();
	await t.insertInto("notes").values({ id: note, source_locale: "ko" }).execute();
	await t.insertInto("notes_data").values({ entry_id: note, locale: "ko", status: "draft", title: "관계" }).execute();
	const body = JSON.stringify({
		blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text: "기존 본문" }] }],
	});
	for (const one of [id, unsent]) {
		await t.insertInto("posts").values({ id: one, source_locale: "ko" }).execute();
		for (const locale of ["ko", "en"]) {
			for (const status of one === unsent ? ["draft"] : ["draft", "published"]) {
				await t
					.insertInto("posts_data")
					.values({
						entry_id: one,
						locale,
						status,
						slug: `${one}-${locale}`,
						title: "원문",
						body,
						version: "사용자 version",
						revision: "사용자 revision",
						schema_epoch: "사용자 epoch",
						layout: "one",
						layout__one__version: "하위 version",
						layout__one__revision: "하위 revision",
						layout__one__schema_epoch: "하위 epoch",
						created_at: "2020-01-01T00:00:00.000Z",
						updated_at: locale === "en" && status === "draft" ? "2026-01-01T00:00:00.001Z" : "2026-01-01T00:00:00.000Z",
						published_at: status === "published" ? "2026-01-02T00:00:00.000Z" : null,
					})
					.execute();
				await t
					.insertInto("posts_rels")
					.values({ entry_id: one, locale, status, path: "related", position: 0, notes_id: note })
					.execute();
			}
		}
	}
	return id;
}

async function actualReadVersions(monti: Monti, rows: Copy[]) {
	return Promise.all(
		rows.map(
			async (row) =>
				(
					(await monti.entries.get({
						id: row.entry_id,
						locale: row.locale,
						draft: row.status === "draft",
					})) as Versioned
				).version,
		),
	);
}

/** 이전 생성 프로젝트 파일과 기존 DB를 준비한다. 버전 도입 SQL이나 내장 0002는 적용하지 않는다. */
async function prepareLegacy(db: Kysely<Database>, dir: string) {
	await mkdir(dir);
	const oldSql = await readFile(new URL("../__test__/legacy-project.sql", import.meta.url), "utf8");
	const oldFile = path.join(dir, "0001_init.sql");
	const snapshotFile = path.join(dir, "_snapshot.json");
	await writeFile(oldFile, oldSql);
	await writeFile(snapshotFile, JSON.stringify(legacySnapshotOf(legacyMigrationSchema)));
	await migrate(db, "@monti-cms/core", coreMigrations.slice(0, 1));
	await migrate(db, "project", [
		{
			name: "0001_init.sql",
			up: async (trx) => {
				await sql.raw(oldSql).execute(trx);
			},
		},
	]);
	return { id: await seedLegacy(db), oldSql, oldFile, snapshotFile };
}

it("CLI-MGR-14 이미 적용된 구형 프로젝트와 새 DB 모두에서 버전 저장을 안전하게 도입한다", async () => {
	const root = await mkdtemp(path.join(tmpdir(), "monti-cli-legacy-"));
	const dir = path.join(root, "migrations");
	const legacy = await createTestDatabase(),
		fresh = await createTestDatabase();
	try {
		const { id, oldSql, oldFile } = await prepareLegacy(legacy.db, dir);
		const before = await relevantRows(legacy.db),
			history = await recordedMigrations(legacy.db);
		const beforeOther = await copies(legacy.db, "notes_data");
		const generated = await generateMigration({ dir, schema: legacyMigrationSchema });
		const baselineFile = generated?.filename;
		const projectConfig = project(root, legacyMigrationSchema);
		const dryBefore = await databaseState(legacy.db);
		const dry = await runMigrations({ db: legacy.db, project: projectConfig, dir, dryRun: true });
		const dryAfter = await databaseState(legacy.db);
		const applied = await runMigrations({ db: legacy.db, project: projectConfig, dir });
		const newApplied = await runMigrations({ db: fresh.db, project: projectConfig, dir });
		const postUpgrade = await relevantRows(legacy.db),
			postOther = await copies(legacy.db, "notes_data");
		const legacyClient = startMonti({ db: legacy.db, ...projectConfig }),
			freshClient = startMonti({ db: fresh.db, ...projectConfig });
		const actual = await actualReadVersions(legacyClient, postUpgrade.copies),
			meta = await registryOf(legacy.db, "posts");
		const first = [await registryOf(legacy.db, "posts"), await registryOf(fresh.db, "posts")];
		const freshEntry = await freshClient.entries.create({
			collection: "posts",
			locale: "ko",
			slug: "fresh",
			fields: { title: "새 글", version: "내 version" },
		});
		const updatedCodes = [],
			publishedCodes = [];
		for (const [client, entryId] of [
			[legacyClient, id],
			[freshClient, freshEntry.id],
		] as const) {
			const opened = (await client.entries.get({ id: entryId, locale: "ko", draft: true })) as Versioned;
			updatedCodes.push(
				await codeOf(
					client.entries.update({
						id: entryId,
						locale: "ko",
						fields: { ...opened.fields, title: "새 저장" },
						expected_version: opened.version,
					}),
				),
			);
			const saved = await client.entries.get({ id: entryId, locale: "ko", draft: true });
			publishedCodes.push(await codeOf(client.entries.publish(reviewed(saved))));
		}
		const allBefore = await Promise.all([legacy, fresh].map((site) => databaseState(site.db)));
		const again = await Promise.all(
			[legacy, fresh].map((site) => runMigrations({ db: site.db, project: projectConfig, dir })),
		);
		const allAfter = await Promise.all([legacy, fresh].map((site) => databaseState(site.db)));
		const changed = structuredClone(legacyMigrationSchema);
		delete changed.collections.posts.fields.obsolete;
		const failure = await generateMigration({ dir, schema: changed });
		const failurePath = path.join(dir, failure?.filename ?? "missing.sql");
		await writeFile(
			failurePath,
			`${failure?.sql ?? ""}
select 1/0;
`,
		);
		const failureBefore = await databaseState(legacy.db);
		const failed = await runMigrations({ db: legacy.db, project: project(root, changed), dir }).then(
			() => false,
			() => true,
		);
		const failureAfter = await databaseState(legacy.db);
		const freshRaw = await copies(fresh.db),
			freshMeta = await registryOf(fresh.db, "posts");
		// CLI-MGR-14.1
		expect([
			await readFile(oldFile, "utf8"),
			(await recordedMigrations(legacy.db)).filter((item) =>
				history.some((old) => JSON.stringify(old) === JSON.stringify(item)),
			),
			applied,
			newApplied,
		]).toEqual([oldSql, history, [baselineFile], ["0001_init.sql", baselineFile]]);
		// CLI-MGR-14.2
		expect([
			legacyRows(postUpgrade.copies),
			postUpgrade.rels,
			legacyRows(postOther),
			publicationStates(postUpgrade.copies),
		]).toEqual([before.copies, before.rels, beforeOther, publicationStates(before.copies)]);
		// CLI-MGR-14.3
		expect([
			validVersions(meta, postUpgrade.copies),
			actual,
			validVersions(freshMeta, freshRaw),
			first.map((row) => row?.semantic),
		]).toEqual([
			true,
			versions(meta, postUpgrade.copies),
			true,
			[expectedSemantic(legacyMigrationSchema, "posts"), expectedSemantic(legacyMigrationSchema, "posts")],
		]);
		// CLI-MGR-14.4
		expect([updatedCodes, publishedCodes]).toEqual([
			[null, null],
			[null, null],
		]);
		// CLI-MGR-14.5
		expect([again, allAfter]).toEqual([[[], []], allBefore]);
		// CLI-MGR-14.6
		expect([dry, dryAfter, failed, failureAfter]).toEqual([[baselineFile], dryBefore, true, failureBefore]);
	} finally {
		await legacy.drop();
		await fresh.drop();
		await rm(root, { recursive: true, force: true });
	}
}, 90000);

/** 아직 버전 도입을 적용하지 않은 DB의 테이블·시퀀스·인덱스 목록. 빈 DB도 같은 쿼리로 비교한다. */
async function schemaObjects(db: Kysely<Database>) {
	return (
		await sql<{ name: string; kind: string }>`
		select c.relname as name, c.relkind as kind from pg_class c
		join pg_namespace n on n.oid=c.relnamespace
		where n.nspname=current_schema() order by c.relname
	`.execute(db)
	).rows;
}

it("CLI-MGR-15 버전 도입 SQL을 만들기 전에는 기존 및 빈 DB에 구형 생성 프로젝트를 적용하지 않는다", async () => {
	const root = await mkdtemp(path.join(tmpdir(), "monti-cli-legacy-preflight-"));
	const dir = path.join(root, "migrations");
	const legacy = await createTestDatabase();
	const fresh = await createTestDatabase();
	try {
		const { oldFile, snapshotFile } = await prepareLegacy(legacy.db, dir);
		const projectConfig = project(root, legacyMigrationSchema);
		const capture = async () => ({
			legacy: await databaseState(legacy.db),
			legacyObjects: await schemaObjects(legacy.db),
			freshObjects: await schemaObjects(fresh.db),
			files: await listMigrationFiles(dir),
			sql: await readFile(oldFile, "utf8"),
			snapshot: await readFile(snapshotFile, "utf8"),
		});
		const before = await capture();
		const rejected = [];
		const after = [];
		for (const dryRun of [true, false]) {
			for (const site of [legacy, fresh]) {
				rejected.push(
					await runMigrations({ db: site.db, project: projectConfig, dir, dryRun }).then(
						(result) => ({ result }),
						(error: unknown) => ({ exitCode: Reflect.get(Object(error), "exitCode"), message: String(error) }),
					),
				);
				after.push(await capture());
			}
		}
		// CLI-MGR-15.1
		expect(rejected).toEqual(
			Array.from({ length: 4 }, () => ({
				exitCode: 1,
				message: expect.stringMatching(/monti migrate generate --dry-run.*monti migrate generate/u),
			})),
		);
		// CLI-MGR-15.2
		expect(after).toEqual(Array.from({ length: 4 }, () => before));
	} finally {
		await legacy.drop();
		await fresh.drop();
		await rm(root, { recursive: true, force: true });
	}
}, 90000);

/** 기존 구형 프로젝트의 실제 발행본에만 있는 본문 미디어. */
async function publishedOnlyMedia(db: Kysely<Database>, id: string) {
	const media_id = randomUUID();
	await db
		.insertInto("media")
		.values({
			id: media_id,
			folder_id: null,
			key: randomUUID(),
			filename: "published.png",
			mime_type: "image/png",
			size: 4,
		})
		.execute();
	const body = JSON.stringify({ blocks: [{ id: "image", type: "image", attrs: { mediaId: media_id } }] });
	await sql`update posts_data set body=${body}::jsonb where entry_id=${id} and locale='ko' and status='published'`.execute(
		db,
	);
	return [{ media_id, source_kind: "entry", source_id: id, field_path: "body" }];
}
it("CLI-MGR-16 버전 저장이 도입되기 전의 DB도 컬렉션 등록 후 기존 글 미디어 사용처가 교정된다", async () => {
	const root = await mkdtemp(path.join(tmpdir(), "monti-cli-legacy-uses-"));
	const first = await createTestDatabase(),
		conflict = await createTestDatabase();
	try {
		const dir = path.join(root, "migrations");
		const { id, oldSql, oldFile } = await prepareLegacy(first.db, dir);
		// 같은 기존 SQL 파일을 적용한 두번째 운영 DB도 준비한다.
		const separate = await prepareLegacy(conflict.db, path.join(root, "conflict"));
		const expected = await publishedOnlyMedia(first.db, id),
			expectedConflict = await publishedOnlyMedia(conflict.db, separate.id);
		const generated = await generateMigration({ dir, schema: legacyMigrationSchema });
		if (!generated) throw new Error("기존 버전 도입 SQL이 만들어지지 않았다");
		const generatedFile = path.join(dir, generated.filename);
		const sourceBefore = await readFile(generatedFile, "utf8");
		const before = await copies(first.db);
		const run = (db: Kysely<Database>) => runMigrations({ db, project: project(root, legacyMigrationSchema), dir });
		await run(first.db);
		const after = await relevantRows(first.db);
		// CLI-MGR-16.1
		expect([
			after.uses,
			legacyRows(after.copies),
			publicationStates(after.copies),
			await readFile(oldFile, "utf8"),
			await readFile(generatedFile, "utf8"),
		]).toEqual([expected, before, publicationStates(before), oldSql, sourceBefore]);
		const histories = (await recordedMigrations(conflict.db)).filter(([source]) => source === "project");
		const hold = Promise.withResolvers<void>(),
			release = Promise.withResolvers<void>();
		const occupied = conflict.db.transaction().execute(async (tx) => {
			await sql`select pg_advisory_xact_lock(hashtextextended('monti:folders:posts',0))`.execute(tx);
			hold.resolve();
			await release.promise;
		});
		await Promise.race([hold.promise, occupied]);
		let error: string | null;
		try {
			error = await run(conflict.db).then(
				() => null,
				(error) => String(error.message),
			);
		} finally {
			release.resolve();
			await occupied;
		}
		// CLI-MGR-16.2
		expect([
			error,
			await registryOf(conflict.db, "posts"),
			(await relevantRows(conflict.db)).uses,
			(await recordedMigrations(conflict.db)).filter(([source]) => source === "project"),
		]).toEqual([expect.stringContaining("다시 실행"), null, [], histories]);
		await run(conflict.db);
		const corrected = await relevantRows(conflict.db),
			metadata = await registryOf(conflict.db, "posts"),
			history = await recordedMigrations(conflict.db);
		const rerun = await run(conflict.db);
		// CLI-MGR-16.3
		expect([
			corrected.uses,
			metadata?.semantic,
			rerun,
			await relevantRows(conflict.db),
			await registryOf(conflict.db, "posts"),
			await recordedMigrations(conflict.db),
		]).toEqual([expectedConflict, expectedSemantic(legacyMigrationSchema, "posts"), [], corrected, metadata, history]);
	} finally {
		await Promise.all([first.drop(), conflict.drop()]);
		await rm(root, { recursive: true });
	}
});
