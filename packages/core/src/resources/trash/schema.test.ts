import { randomUUID } from "node:crypto";
import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { expect, it } from "vitest";
import { createTestDatabase } from "../../__test__/database";
import { createMemoryStorage, type MemoryStorage } from "../../__test__/memory-storage";
import { codeOf, holdingAfter, overlap } from "../../__test__/race";
import { migrate } from "../../db/migrate";
import { coreMigrations } from "../../db/migrations";
import type { Database, MigrationDb } from "../../db/types";
import { createMonti } from "../../engine/engine";
import type { Schema } from "../../engine/types";
import { migrateProject } from "../../migrate-project";
import { entries } from "../entries/entries";
import { folders } from "../folders/folders";
import { media } from "../media/media";
import { planSchemaDiff } from "../schema/schema-diff";
import { snapshotOf } from "../schema/snapshot";
import { syncSchemaTables } from "../schema/sync-tables";
import type { TrashRef } from "./items";
import { trash } from "./trash";

const INITIAL: Schema = {
	locales: ["ko"],
	collections: {
		posts: {
			fields: {
				title: { type: "text" },
				tags: { type: "relation", to: "tags", many: true },
				cover: { type: "media" },
			},
		},
		tags: { fields: { title: { type: "text" } } },
		retired: { fields: { title: { type: "text" } } },
	},
};
const added: Schema = { ...INITIAL, collections: { ...INITIAL.collections, notes: { fields: {} } } };
const removed: Schema = {
	...INITIAL,
	collections: { posts: INITIAL.collections.posts, tags: INITIAL.collections.tags },
};
const withoutTitle = structuredClone(INITIAL);
delete withoutTitle.collections.posts.fields.title;
const withField = structuredClone(INITIAL);
withField.collections.posts.fields.subtitle = { type: "text" };
const withValidation = structuredClone(INITIAL);
withValidation.collections.posts.fields.title = { type: "text", max: 100 };
const CHANGES = [added, removed, withoutTitle, withField, withValidation];

function engine(db: Kysely<Database>, schema: Schema, storage: MemoryStorage) {
	return createMonti(db, { entries, folders, media, trash }, [], {
		schema,
		config: { name: "휴지통", dev: false, storage },
		schemaFile: "unused",
		configFile: "unused",
	});
}
type Engine = ReturnType<typeof engine>;
type TrashClient = Pick<Engine, "trash">;

async function migrateTo(db: Kysely<Database>, schema: Schema, storage: MemoryStorage, hold?: () => Promise<void>) {
	const statements = planSchemaDiff(snapshotOf(INITIAL), schema);
	return migrateProject({
		db,
		schema,
		config: { name: "휴지통", dev: false, storage },
		projectSteps: [
			{
				name: "change-collections",
				up: async (trx: MigrationDb) => {
					for (const text of statements) await sql.raw(text).execute(trx);
					await hold?.();
				},
			},
		],
	});
}
async function withEngines<T>(
	run: (db: Kysely<Database>, nextDb: Kysely<Database>, old: Engine, storage: MemoryStorage) => Promise<T>,
): Promise<T> {
	const fixture = await createTestDatabase();
	const db = fixture.db as Kysely<Database>;
	const nextDb = new Kysely<Database>({
		dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: fixture.url }) }),
	});
	const storage = createMemoryStorage();
	try {
		await migrate(db, "@monti-cms/core", coreMigrations);
		await syncSchemaTables(db, INITIAL);
		return await run(db, nextDb, engine(db, INITIAL, storage), storage);
	} finally {
		await nextDb.destroy();
		await fixture.drop();
	}
}
async function mediaOf(monti: Engine, storage: MemoryStorage, filename: string) {
	const { key } = await monti.media.startUpload({ mime_type: "image/png", size: 1024 });
	storage.seed(key, { mime: "image/png", size: 1024 });
	return monti.media.create({ key, filename });
}
async function seed(monti: Engine, storage: MemoryStorage) {
	const tag = await monti.entries.create({ collection: "tags", locale: "ko" });
	const activeMedia = await mediaOf(monti, storage, "active.png");
	const trashMedia = await mediaOf(monti, storage, "trash.png");
	const activeEntry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "active",
		fields: { title: "활성 글", tags: [tag.id], cover: trashMedia.id },
	});
	const trashEntry = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "trash",
		fields: { title: "버릴 글", tags: [tag.id], cover: activeMedia.id },
	});
	const activeFolder = await monti.folders.create({ scope: "posts", name: "활성 폴더" });
	const trashFolder = await monti.folders.create({ scope: "posts", name: "버릴 폴더" });
	return {
		active: [activeEntry.id, activeFolder.id, activeMedia.id],
		trashed: [trashEntry.id, trashFolder.id, trashMedia.id],
	};
}
type Seed = Awaited<ReturnType<typeof seed>>;
type Request = (client: TrashClient) => Promise<unknown>;
type WriteTrashClient = { trash: Pick<TrashClient["trash"], "move" | "restore" | "delete"> };
type WriteRequest = (client: WriteTrashClient) => Promise<unknown>;
const cutoff = "9999-01-01T00:00:00.000Z";
function readRequests(seed: Seed): Request[] {
	return [
		(c) => c.trash.list({}),
		...seed.trashed.map(
			(id): Request =>
				(c) =>
					c.trash.get({ id }),
		),
	];
}
function writeRequests(seed: Seed): WriteRequest[] {
	return [
		...seed.active.map(
			(id): WriteRequest =>
				(c) =>
					c.trash.move({ id }),
		),
		...seed.trashed.map(
			(id): WriteRequest =>
				(c) =>
					c.trash.restore({ id }),
		),
		...seed.trashed.map(
			(id): WriteRequest =>
				(c) =>
					c.trash.delete({ id }),
		),
		(c) => c.trash.delete({ ids: seed.trashed }),
		(c) => c.trash.delete({ before: cutoff }),
		(c) => c.trash.delete({ all: true }),
	];
}
function validRequests(seed: Seed): Request[] {
	return [...readRequests(seed), ...writeRequests(seed)];
}
async function both(monti: Engine, requests: Request[]): Promise<(string | null)[]> {
	const codes: (string | null)[] = [];
	for (const run of requests) {
		codes.push(await codeOf(run(monti)));
		codes.push(await codeOf(monti.transaction((tx) => run(tx))));
	}
	return codes;
}

/** 실제 DB 행을 비교한다. 데이터 열·관계·날짜·버전·파일 대기를 모두 포함한다. */
async function snapshot(db: Kysely<Database>, schema: Schema, versions = true): Promise<unknown[]> {
	const names = [
		...Object.keys(schema.collections).flatMap((name) => [name, `${name}_data`, `${name}_rels`]),
		"folders",
		"media",
		"media_uses",
		"loose_files",
		...(versions ? ["__monti_collection_versions"] : []),
	];
	return Promise.all(
		names.map(async (name) => [
			name,
			(
				await sql<{
					data: unknown;
				}>`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) as data from ${sql.table(name)} as t`.execute(
					db,
				)
			).rows[0].data,
		]),
	);
}
function refsOf(value: TrashRef | TrashRef[]): TrashRef[] {
	return Array.isArray(value) ? value : [value];
}
async function currentActions(monti: Engine, seed: Seed) {
	const codes: (string | null)[] = [];
	for (const run of readRequests(seed)) codes.push(await codeOf(monti.transaction((tx) => run(tx))));
	for (const run of writeRequests(seed)) codes.push(await codeOf(monti.dryRun((tx) => run(tx))));
	// 직접 요청도 실제 커밋한다. 대상을 옮기고 복원한 뒤 네 가지 삭제 입력을 차례대로 확인한다.
	const listed = await monti.trash.list({});
	const shown = [];
	for (const id of seed.trashed) shown.push((await monti.trash.get({ id })).id);
	const moves = [];
	const restores = [];
	for (const id of seed.active) moves.push(await monti.trash.move({ id }));
	for (const id of seed.trashed) restores.push(await monti.trash.restore({ id }));
	const one = await monti.trash.delete({ id: seed.active[0] });
	const several = await monti.trash.delete({ ids: [seed.active[1]] });
	const older = await monti.trash.delete({ before: cutoff });
	await monti.trash.move({ id: seed.trashed[0] });
	const all = await monti.trash.delete({ all: true });
	return {
		codes,
		ids: [moves, restores, refsOf(one), refsOf(several)].map((refs) => refs.map((ref) => ref.id)),
		shown,
		listed: seed.trashed.every((id) => listed.some((item) => item.id === id)),
		older: refsOf(older)
			.map((ref) => ref.id)
			.includes(seed.active[2]),
		all: refsOf(all)
			.map((ref) => ref.id)
			.includes(seed.trashed[0]),
		remaining: await monti.trash.list({}),
	};
}
it("TRH-SCH-1 오래된 구조를 사용하는 휴지통 요청은 글과 미디어를 일부만 처리하지 않는다", async () => {
	const errors = [];
	const unchanged = [];
	const normal = [];
	const expectedErrors = [];
	const expectedNormal = [];
	for (const next of CHANGES) {
		const proof = await withEngines(async (db, nextDb, old, storage) => {
			const seeded = await seed(old, storage);
			await migrateTo(nextDb, next, storage);
			const current = engine(nextDb, next, storage);
			const absent = randomUUID();
			const empty = await both(old, [(c) => c.trash.list({}), (c) => c.trash.get({ id: absent })]);
			for (const id of seeded.trashed) await current.trash.move({ id });
			if (next === added) {
				const extra = await current.entries.create({ collection: "notes", locale: "ko" });
				await current.trash.move({ id: extra.id });
			}
			const before = [await snapshot(db, next), [...storage.removed]];
			const requests = [
				...validRequests(seeded),
				(c: TrashClient) => c.trash.get({ id: absent }),
				(c: TrashClient) => c.trash.move({ id: absent }),
				(c: TrashClient) => c.trash.restore({ id: absent }),
				(c: TrashClient) => c.trash.delete({ id: absent }),
				(c: TrashClient) => c.trash.delete({ ids: [...seeded.trashed, absent] }),
			];
			const failures = [...empty, ...(await both(old, requests))];
			const after = [await snapshot(db, next), [...storage.removed]];
			const normalExpected = {
				codes: validRequests(seeded).map(() => null),
				ids: [seeded.active, seeded.trashed, [seeded.active[0]], [seeded.active[1]]],
				shown: seeded.trashed,
				listed: true,
				older: true,
				all: true,
				remaining: [],
			};
			// 결함이 일부 삭제를 실행해도 인수 결과는 거절/변경 자체를 보여 준다.
			const normalResult = failures.every((code) => code === "CONFLICT") ? await currentActions(current, seeded) : null;
			return {
				failures,
				expected: Array(failures.length).fill("CONFLICT"),
				before,
				after,
				normalResult,
				normalExpected,
			};
		});
		errors.push(proof.failures);
		expectedErrors.push(proof.expected);
		unchanged.push({ before: proof.before, after: proof.after });
		normal.push(proof.normalResult);
		expectedNormal.push(proof.normalExpected);
	}
	// TRH-SCH-1.1
	expect(errors).toEqual(expectedErrors);
	// TRH-SCH-1.2
	expect(unchanged.map(({ after }) => after)).toEqual(unchanged.map(({ before }) => before));
	// TRH-SCH-1.3
	expect(normal).toEqual(expectedNormal);
}, 90000);

/** 첫 SQL 뒤 멈춘 동안의 두 번째 작업 결과를 기존 PostgreSQL 겹침 검사와 함께 기록한다. */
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
const TARGETS = /^select "item"\."kind", "item"\."id", "item"\."scope" from/;
it("TRH-SCH-2 휴지통 쓰기 도중 컬렉션 구조가 바뀌어 일부만 처리되는 일이 없다", async () => {
	const trashFirst = [];
	const migrationFirst = [];
	for (const next of [added, removed]) {
		trashFirst.push(
			await withEngines(async (db, nextDb, old, storage) => {
				const seeded = await seed(old, storage);
				for (const id of seeded.trashed) await old.trash.move({ id });
				const observed = await crossing(
					db,
					(hold) => engine(holdingAfter(db, TARGETS, hold), INITIAL, storage).trash.delete({ all: true }),
					() => migrateTo(nextDb, next, storage),
				);
				return {
					state: observed.state,
					deleteCode: observed.first.code,
					migrationCode: observed.second.code,
					deleted: refsOf(observed.first.value ?? [])
						.map((item) => item.id)
						.sort(),
					expected: [...seeded.trashed].sort(),
					remaining: await engine(nextDb, next, storage).trash.list({}),
				};
			}),
		);
		migrationFirst.push(
			await withEngines(async (db, nextDb, old, storage) => {
				const seeded = await seed(old, storage);
				for (const id of seeded.trashed) await old.trash.move({ id });
				const retained: Schema = {
					...INITIAL,
					collections: { posts: INITIAL.collections.posts, tags: INITIAL.collections.tags },
				};
				const before = await snapshot(db, retained, false);
				const observed = await crossing(
					db,
					(hold) => migrateTo(nextDb, next, storage, hold),
					() => old.trash.delete({ all: true }),
				);
				return {
					state: observed.state,
					migrationCode: observed.first.code,
					deleteCode: observed.second.code,
					unchanged: JSON.stringify(await snapshot(db, retained, false)) === JSON.stringify(before),
				};
			}),
		);
	}
	// TRH-SCH-2.1
	expect(trashFirst).toEqual(
		trashFirst.map(({ expected }) => ({
			state: "waiting",
			deleteCode: null,
			migrationCode: null,
			deleted: expected,
			expected,
			remaining: [],
		})),
	);
	// TRH-SCH-2.2
	expect(migrationFirst).toEqual(
		[added, removed].map(() => ({ state: "settled", migrationCode: null, deleteCode: "CONFLICT", unchanged: true })),
	);
}, 90000);
