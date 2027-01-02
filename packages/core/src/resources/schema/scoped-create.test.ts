import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { expect, it } from "vitest";
import { createTestDatabase } from "../../__test__/database";
import { createMemoryStorage, type MemoryStorage } from "../../__test__/memory-storage";
import { codeOf, overlap } from "../../__test__/race";
import { migrate } from "../../db/migrate";
import { coreMigrations } from "../../db/migrations";
import type { Database, MigrationDb } from "../../db/types";
import { createMonti } from "../../engine/engine";
import type { Schema } from "../../engine/types";
import { migrateProject } from "../../migrate-project";
import { folders } from "../folders/folders";
import { templates } from "../templates/templates";
import { schema } from "./schema";
import { planSchemaDiff } from "./schema-diff";
import { snapshotOf } from "./snapshot";
import { syncSchemaTables } from "./sync-tables";

const initial: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: {} }, retired: { fields: {} } },
};
/** 남은 컬렉션의 쓰기 의미도 달라지지만 폴더·템플릿의 범위는 여전히 존재한다. */
const changed: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: { title: { type: "text", required: true } } } },
};
const MODES = ["dev", "project"] as const;
type Mode = (typeof MODES)[number];

function engine(db: Kysely<Database>, schemaFile: string, storage: MemoryStorage, dev: boolean) {
	return createMonti(db, { folders, templates, schema }, [], {
		schema: initial,
		config: { name: "Monti", dev, storage },
		schemaFile,
		configFile: "unused",
	});
}
type Engine = ReturnType<typeof engine>;
type ScopedClient = Pick<Engine, "folders" | "templates">;

interface Fixture {
	db: Kysely<Database>;
	old: Engine;
	mediaId: string;
	change: (mode: Mode, hold?: () => Promise<void>) => Promise<unknown>;
}
async function withFixture<T>(run: (f: Fixture) => Promise<T>): Promise<T> {
	const fixture = await createTestDatabase();
	const db = fixture.db as Kysely<Database>;
	const other = new Kysely<Database>({
		dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: fixture.url }) }),
	});
	const dir = await mkdtemp(path.join(tmpdir(), "monti-scoped-create-"));
	const schemaFile = path.join(dir, "monti.schema.ts");
	const storage = createMemoryStorage();
	try {
		await writeFile(schemaFile, `export default ${JSON.stringify(initial)};\n`);
		await migrate(db, "@monti-cms/core", coreMigrations);
		await syncSchemaTables(db, initial);
		const mediaId = randomUUID();
		const key = randomUUID();
		storage.seed(key, { mime: "image/png", size: 1024 });
		await db
			.insertInto("media")
			.values({ id: mediaId, key, filename: "사진.png", mime_type: "image/png", size: 1024 })
			.execute();
		const old = engine(db, schemaFile, storage, false);
		const updating = engine(other, schemaFile, storage, true);
		async function change(mode: Mode, hold?: () => Promise<void>) {
			if (mode === "dev") {
				return updating.transaction(async (tx) => {
					const result = await tx.schema.update({ collections: changed.collections });
					await hold?.();
					return result;
				});
			}
			const statements = planSchemaDiff(snapshotOf(initial), changed);
			return migrateProject({
				db: other,
				schema: changed,
				config: { name: "Monti", dev: false, storage },
				projectSteps: [
					{
						name: "remove-collection",
						up: async (trx: MigrationDb) => {
							for (const statement of statements) await sql.raw(statement).execute(trx);
							await hold?.();
						},
					},
				],
			});
		}
		return await run({ db, old, mediaId, change });
	} finally {
		await other.destroy();
		await fixture.drop();
		await rm(dir, { recursive: true, force: true });
	}
}

function content(mediaId: string) {
	return { blocks: [{ id: "image", type: "image", attrs: { mediaId } }] };
}
async function folderRows(db: Kysely<Database>) {
	return db.selectFrom("folders").selectAll().where("scope", "=", "retired").orderBy("id").execute();
}
async function templateRows(db: Kysely<Database>) {
	return [
		await db.selectFrom("templates").selectAll().orderBy("id").execute(),
		await db.selectFrom("media_uses").selectAll().orderBy("source_id").execute(),
	];
}
it("FLD-CRT-10 삭제된 컬렉션을 오래된 화면에서 선택해도 새 폴더가 생기지 않는다", async () => {
	const errors = [];
	const unchanged = [];
	const kept = [];
	for (const mode of MODES) {
		const proof = await withFixture(async ({ db, old, change }) => {
			await change(mode);
			const before = await folderRows(db);
			const errors = [
				await codeOf(old.folders.create({ scope: "retired", name: "오래된 화면" })),
				await codeOf(old.transaction((tx) => tx.folders.create({ scope: "retired", name: "이전 트랜잭션" }))),
			];
			const after = await folderRows(db);
			const post = await old.folders.create({ scope: "posts", name: "글 폴더" });
			const media = await old.folders.create({ scope: "media", name: "파일 폴더" });
			const rows = await db
				.selectFrom("folders")
				.select(["id", "scope"])
				.where("id", "in", [post.id, media.id])
				.orderBy("scope")
				.execute();
			return { errors, unchanged: { before, after }, kept: rows.map((row) => row.scope) };
		});
		errors.push(proof.errors);
		unchanged.push(proof.unchanged);
		kept.push(proof.kept);
	}
	// FLD-CRT-10.1
	expect(errors).toEqual(MODES.map(() => ["CONFLICT", "CONFLICT"]));
	// FLD-CRT-10.2
	expect(unchanged.map(({ after }) => after)).toEqual(unchanged.map(({ before }) => before));
	// FLD-CRT-10.3
	expect(kept).toEqual(MODES.map(() => ["media", "posts"]));
});

it("TPL-CRT-11 삭제된 컬렉션을 오래된 화면에서 선택해도 새 템플릿이 생기지 않는다", async () => {
	const errors = [];
	const unchanged = [];
	const kept = [];
	for (const mode of MODES) {
		const proof = await withFixture(async ({ db, old, change, mediaId }) => {
			await change(mode);
			const before = await templateRows(db);
			const body = content(mediaId);
			const errors = [
				await codeOf(old.templates.create({ collection: "retired", name: "오래된 화면", content: body })),
				await codeOf(
					old.transaction((tx) => tx.templates.create({ collection: "retired", name: "이전 트랜잭션", content: body })),
				),
			];
			const after = await templateRows(db);
			const template = await old.templates.create({ collection: "posts", name: "남은 템플릿", content: body });
			const row = await db.selectFrom("templates").selectAll().where("id", "=", template.id).executeTakeFirst();
			const uses = await db
				.selectFrom("media_uses")
				.select(["source_id", "source_kind", "media_id", "field_path"])
				.where("source_id", "=", template.id)
				.execute();
			return {
				errors,
				unchanged: { before, after },
				kept: { template: row, uses },
				expected: {
					template,
					uses: [{ source_id: template.id, source_kind: "template", media_id: mediaId, field_path: "content" }],
				},
			};
		});
		errors.push(proof.errors);
		unchanged.push(proof.unchanged);
		kept.push({ actual: proof.kept, expected: proof.expected });
	}
	// TPL-CRT-11.1
	expect(errors).toEqual(MODES.map(() => ["CONFLICT", "CONFLICT"]));
	// TPL-CRT-11.2
	expect(unchanged.map(({ after }) => after)).toEqual(unchanged.map(({ before }) => before));
	// TPL-CRT-11.3
	expect(kept.map(({ actual }) => actual)).toEqual(kept.map(({ expected }) => expected));
});

/** 기존 겹침 검사는 둘째 실행의 실제 PG 잠금 대기 또는 종료를 관찰한다. */
async function crossing<A, B>(
	db: Kysely<Database>,
	first: (hold: () => Promise<void>) => Promise<A>,
	second: () => Promise<B>,
) {
	let completed = false;
	let state = "waiting";
	const [firstResult, secondResult] = await overlap(
		db,
		(hold) =>
			first(async () => {
				await hold();
				state = completed ? "settled" : "waiting";
			}),
		() =>
			second().finally(() => {
				completed = true;
			}),
	);
	return { state, first: firstResult, second: secondResult };
}

type ScopedCreate = (client: ScopedClient, mediaId: string) => Promise<{ id: string }>;
type ScopedRows = (db: Kysely<Database>) => Promise<unknown>;
async function raceCreation(create: ScopedCreate, rows: ScopedRows) {
	const createFirst = [];
	const removalFirst = [];
	for (const mode of MODES) {
		createFirst.push(
			await withFixture(async ({ db, old, change, mediaId }) => {
				const race = await crossing(
					db,
					(hold) =>
						old.transaction(async (tx) => {
							const result = await create(tx, mediaId);
							await hold();
							return result;
						}),
					() => change(mode),
				);
				return {
					state: race.state,
					createCode: race.first.code,
					removalCode: race.second.code,
					created: race.first.value !== undefined,
				};
			}),
		);
		removalFirst.push(
			await withFixture(async ({ db, old, change, mediaId }) => {
				const before = await rows(db);
				const race = await crossing(
					db,
					(hold) => change(mode, hold),
					() => create(old, mediaId),
				);
				return {
					state: race.state,
					removalCode: race.first.code,
					createCode: race.second.code,
					unchanged: JSON.stringify(await rows(db)) === JSON.stringify(before),
				};
			}),
		);
	}
	return { createFirst, removalFirst };
}
const createdFirst = MODES.map(() => ({ state: "waiting", createCode: null, removalCode: null, created: true }));
const removedFirst = MODES.map(() => ({
	state: "settled",
	removalCode: null,
	createCode: "CONFLICT",
	unchanged: true,
}));

it("FLD-CRT-11 컬렉션 삭제와 폴더 생성이 겹쳐도 삭제된 컬렉션에 새 폴더를 만들지 않는다", async () => {
	const result = await raceCreation((c) => c.folders.create({ scope: "retired", name: "새 폴더" }), folderRows);
	// FLD-CRT-11.1
	expect(result.createFirst).toEqual(createdFirst);
	// FLD-CRT-11.2
	expect(result.removalFirst).toEqual(removedFirst);
});

it("TPL-CRT-12 컬렉션 삭제와 템플릿 생성이 겹쳐도 삭제된 컬렉션에 새 템플릿을 만들지 않는다", async () => {
	const result = await raceCreation(
		(c, mediaId) => c.templates.create({ collection: "retired", name: "새 템플릿", content: content(mediaId) }),
		templateRows,
	);
	// TPL-CRT-12.1
	expect(result.createFirst).toEqual(createdFirst);
	// TPL-CRT-12.2
	expect(result.removalFirst).toEqual(removedFirst);
});
