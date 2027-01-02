import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Database, type Entry, type Monti, type Schema, startMonti } from "@monti-cms/core";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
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
	expectedComment,
	legacySnapshotOf,
	migrationSchema,
	relationSchema,
	reviewed,
	selectSchema,
	semanticComment,
} from "../__test__/schema-migration";
import { generateMigration } from "./files";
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
		metadata: await Promise.all(["posts", "notes", catalogCollection].map((name) => semanticComment(db, name))),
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
				live === undefined ? "draft" : draft.updated_at > live.updated_at ? "changed" : "published",
			];
		});
}

function advancing(before: Copy[], after: Copy[]) {
	return (
		before.length === after.length &&
		before.every((row) => {
			const current = after.find((value) => key(value) === key(row));
			return current !== undefined && current.updated_at.getTime() >= row.updated_at.getTime() + 1;
		})
	);
}

function stableCopies(rows: Copy[], omit: readonly string[] = []) {
	return rows.map((row) =>
		Object.fromEntries(Object.entries(row).filter(([name]) => name !== "updated_at" && !omit.includes(name))),
	);
}

function versionCorrect(before: Copy[], after: Copy[], omit: readonly string[] = []) {
	return { advanced: advancing(before, after), states: publicationStates(after), stable: stableCopies(after, omit) };
}

function expectedVersion(before: Copy[], omit: readonly string[] = []) {
	return { advanced: true, states: publicationStates(before), stable: stableCopies(before, omit) };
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
				expected_updated_at: update.updated_at.toISOString(),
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
					const before = await copies(db);
					const result = await apply(site, next);
					const after = await copies(db);
					versions.push({
						actual: versionCorrect(before, after, ["obsolete"]),
						expected: expectedVersion(before, ["obsolete"]),
					});
					metadata.push({
						actual: {
							comment: await semanticComment(db, "posts"),
							filename: result.filename,
							applied: result.applied,
							history: (await recordedMigrations(db))
								.filter(([source]) => source === "project")
								.map(([, name]) => name),
						},
						expected: { comment: expectedComment(next, "posts"), file: `000${step + 2}_schema_update.sql` },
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

it("CLI-MGR-14 저장 의미가 없는 기존 운영 DB의 최초 기준은 한 번만 적용한다", async () => {
	await withSite(async (site) => {
		const db = site.test.db;
		// 실제 기존 DB와 파일 이력은 유지하고, 구버전에서 기록하지 않던 metadata만 제거한다.
		await sql`comment on table posts_data is null`.execute(db);
		await sql`comment on table notes_data is null`.execute(db);
		await sql`comment on table ${sql.table(`${catalogCollection}_data`)} is null`.execute(db);
		await writeFile(path.join(site.dir, "_snapshot.json"), JSON.stringify(legacySnapshotOf(site.original)));
		const before = await databaseState(db);
		const result = await apply(site, site.original);
		const applied = await databaseState(db);
		await runMigrations({ db, project: project(site.root, site.original), dir: site.dir });
		const repeated = await databaseState(db);
		// CLI-MGR-14.1
		expect({
			posts: advancing(before.rows.copies, applied.rows.copies),
			notes: advancing(before.notes, applied.notes),
			catalog: advancing(before.catalog, applied.catalog),
		}).toEqual({ posts: true, notes: true, catalog: true });
		// CLI-MGR-14.2
		expect({
			posts: stableCopies(applied.rows.copies),
			notes: stableCopies(applied.notes),
			catalog: stableCopies(applied.catalog),
			rels: applied.rows.rels,
			states: publicationStates(applied.rows.copies),
		}).toEqual({
			posts: stableCopies(before.rows.copies),
			notes: stableCopies(before.notes),
			catalog: stableCopies(before.catalog),
			rels: before.rows.rels,
			states: publicationStates(before.rows.copies),
		});
		// CLI-MGR-14.3
		expect(applied.metadata).toEqual(
			["posts", "notes", catalogCollection].map((name) => expectedComment(site.original, name)),
		);
		// CLI-MGR-14.4
		expect(repeated).toEqual(applied);
		// CLI-MGR-14.5
		expect({
			file: result.filename,
			history: repeated.history.filter(([source, name]) => source === "project" && name === result.filename),
		}).toEqual({
			file: "0002_schema_update.sql",
			history: [["project", "0002_schema_update.sql"]],
		});
	});
}, 60_000);

it("CLI-MGR-15 운영 마이그레이션의 드라이런과 중간 파일 실패는 각 단계의 사본 버전과 저장 의미도 함께 되돌린다", async () => {
	await withSite(async (site) => {
		const db = site.test.db;
		const first = structuredClone(site.original);
		first.collections.posts.fields.subtitle = { type: "text" };
		const second = structuredClone(first);
		second.collections.posts.fields.later = { type: "text" };
		const third = structuredClone(second);
		third.collections.posts.fields.last = { type: "text" };
		const one = await generateMigration({ dir: site.dir, schema: first, name: "one" });
		const two = await generateMigration({ dir: site.dir, schema: second, name: "two" });
		const three = await generateMigration({ dir: site.dir, schema: third, name: "three" });
		if (!one || !two || !three) throw new Error("물리 변경 세 파일이 생성되지 않았다");
		// 첫 파일이 반영한 버전과 물리 행을 그 파일 안에서 읽어 둔다.
		await writeFile(
			path.join(site.dir, one.filename),
			`${one.sql}\ncreate table first_stage_copies as select * from posts_data;\n`,
		);
		const options = { db, project: project(site.root, third), dir: site.dir };
		const before = await databaseState(db);
		const tried = await runMigrations({ ...options, dryRun: true });
		const afterTry = await databaseState(db);
		await writeFile(path.join(site.dir, two.filename), `${two.sql}\nselect 1 / 0;\n`);
		const dryError = await codeOf(runMigrations({ ...options, dryRun: true }));
		const afterFailedTry = await databaseState(db);
		const error = await codeOf(runMigrations(options));
		const after = await databaseState(db);
		const firstStage = await copies(db, "first_stage_copies");
		// CLI-MGR-15.1
		expect({ tried, afterTry, dryError, afterFailedTry }).toEqual({
			tried: [one.filename, two.filename, three.filename],
			afterTry: before,
			dryError: "22012",
			afterFailedTry: before,
		});
		// CLI-MGR-15.2
		expect(error).toBe("22012");
		// CLI-MGR-15.3
		expect({
			columns: after.columns,
			advanced: advancing(before.rows.copies, firstStage),
			rows: after.rows.copies,
			metadata: after.metadata[0],
			firstStageSaved: after.firstStageSaved,
			history: after.history,
		}).toEqual({
			columns: [...before.columns, "subtitle"].sort(),
			advanced: true,
			rows: firstStage,
			metadata: expectedComment(first, "posts"),
			firstStageSaved: true,
			history: [...before.history, ["project", one.filename]],
		});
		// CLI-MGR-15.4
		expect({
			columns: after.columns.filter((column) => column === "later" || column === "last"),
			history: after.history.filter(
				([source, name]) => source === "project" && [two.filename, three.filename].includes(name),
			),
		}).toEqual({ columns: [], history: [] });
	});
}, 60_000);

const guardLock = 755016;

/** 실제 pg_stat_activity에서 대상 연결이 Lock 대기에 있는 것을 확인한다. */
async function waitForLocks(
	db: Kysely<Database>,
	writer: boolean,
	count: number,
	settled: () => boolean,
): Promise<boolean> {
	const end = Date.now() + 10_000;
	while (Date.now() < end) {
		const matched = await sql<{ waiting: number }>`select count(*)::int as waiting from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock' and
			${writer ? sql`application_name = 'monti-cli-755-writer'` : sql`exists (select 1 from pg_locks l where l.pid = pg_stat_activity.pid and l.locktype = 'advisory' and not l.granted and l.classid = 0 and l.objid = ${guardLock}::oid)`}`.execute(
			db,
		);
		if (matched.rows[0].waiting >= count) return true;
		if (settled()) return false;
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	return false;
}

it("CLI-MGR-16 운영 마이그레이션의 저장 의미 갱신이 먼저 커밋되면 잠금을 기다린 이전 요청은 거절된다", async () => {
	await withSite(async (site) => {
		const db = site.test.db;
		const next = selectSchema();
		const generated = await generateMigration({ dir: site.dir, schema: next });
		const before = await copies(db);
		const options = { db, project: project(site.root, next), dir: site.dir };
		const writer = new Kysely<Database>({
			dialect: new PostgresDialect({
				pool: new pg.Pool({ connectionString: site.test.url, application_name: "monti-cli-755-writer", max: 3 }),
			}),
		});
		let applied: string[] = [];
		let codes: (string | null)[] = [];
		let waited = false;
		let afterApplied = await relevantRows(db);
		try {
			const monti = startMonti({ db: writer, ...project(site.root, next) });
			if (generated) {
				// 실제 파일의 마지막에 당시 사본을 읽고, 세 요청이 실제 DB lock을 기다릴 때만 문을 연다.
				await writeFile(
					path.join(site.dir, generated.filename),
					generated.sql +
						"\ncreate table schema_guard_copies as select * from posts_data;\ncreate table schema_guard_rels as select * from posts_rels;\nselect pg_advisory_xact_lock(755016);\n",
				);
				await db.connection().execute(async (connection) => {
					await sql`select pg_advisory_lock(${guardLock})`.execute(connection);
					let firstDone = false;
					let writersDone = false;
					const first = runMigrations(options)
						.then(
							(value) => ({ value }),
							(error: unknown) => ({ error }),
						)
						.finally(() => {
							firstDone = true;
						});
					let requests: Promise<(string | null)[]> = Promise.resolve([]);
					let result: Awaited<typeof first>;
					try {
						if (!(await waitForLocks(db, false, 1, () => firstDone)))
							throw new Error("첫 마이그레이션이 실제 문 앞에 오지 않았다");
						requests = Promise.all(staleRequests(monti, site.entries)).finally(() => {
							writersDone = true;
						});
						waited = await waitForLocks(db, true, 3, () => writersDone);
					} finally {
						await sql`select pg_advisory_unlock(${guardLock})`.execute(connection);
						result = await first;
						codes = await requests;
					}
					if ("error" in result) throw result.error;
					applied = result.value;
				});
				afterApplied = {
					copies: await copies(db, "schema_guard_copies"),
					rels: await relations(db, "schema_guard_rels"),
					uses: afterApplied.uses,
				};
			} else {
				// 구버전은 의미가 바뀌어도 파일이 없다. 호출 결과까지 확인하되 경합 검증 성공으로 간주하지 않는다.
				applied = await runMigrations(options);
				codes = await Promise.all(staleRequests(monti, site.entries));
			}
		} finally {
			await writer.destroy();
		}
		// CLI-MGR-16.1
		expect({
			applied,
			comment: await semanticComment(db, "posts"),
			advanced: advancing(before, afterApplied.copies),
		}).toEqual({
			applied: ["0002_schema_update.sql"],
			comment: expectedComment(next, "posts"),
			advanced: true,
		});
		// CLI-MGR-16.2
		expect({ waited, codes }).toEqual({ waited: true, codes: ["CONFLICT", "CONFLICT", "CONFLICT"] });
		// CLI-MGR-16.3
		expect(await relevantRows(db)).toEqual(afterApplied);
	});
}, 60_000);
