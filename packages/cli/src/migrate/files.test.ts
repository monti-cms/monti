import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Schema, snapshotOf } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
	legacyMigrationSchema,
	legacySnapshotOf,
	migrationSchema,
	relationSchema,
	selectSchema,
} from "../__test__/schema-migration";
import { generateMigration, listMigrationFiles } from "./files";

/** 테스트마다 새로 만드는 빈 임시 디렉터리. */
let root: string;
/** 마이그레이션 폴더. 처음 만들 때처럼 아직 없다. */
let dir: string;

const posts: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: { title: { type: "text" } } } },
};

/** `posts`에 `text` 필드 `subtitle`을 더한 스키마. */
const postsWithSubtitle: Schema = {
	locales: ["ko"],
	collections: { posts: { fields: { title: { type: "text" }, subtitle: { type: "text" } } } },
};

beforeEach(async () => {
	root = await mkdtemp(path.join(tmpdir(), "monti-cli-"));
	dir = path.join(root, "migrations");
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

/** 마이그레이션 폴더의 `_snapshot.json`을 읽어 JSON으로 돌려준다. */
async function savedSnapshot(): Promise<unknown> {
	return JSON.parse(await readFile(path.join(dir, "_snapshot.json"), "utf8"));
}

/** 마이그레이션 폴더의 파일 `name`의 내용. */
async function migrationText(name: string): Promise<string> {
	return readFile(path.join(dir, name), "utf8");
}

/** `0001_init_posts.sql`과 `posts` 스키마의 `_snapshot.json`이 있는 마이그레이션 폴더를 만든다. */
async function initPosts(): Promise<void> {
	await generateMigration({ dir, schema: posts, name: "init posts" });
}

it("CLI-MGF-1 처음 마이그레이션을 만들면 `0001_<이름>.sql` 파일과 `_snapshot.json`을 저장한다", async () => {
	const generated = await generateMigration({ dir, schema: posts, name: "init posts" });
	// CLI-MGF-1.1
	expect(generated).toMatchObject({ filename: "0001_init_posts.sql", sql: expect.stringMatching(/\S/) });
	// CLI-MGF-1.2
	expect(await readFile(path.join(dir, "0001_init_posts.sql"), "utf8")).toContain('create table "posts"');
	// CLI-MGF-1.3
	expect(await savedSnapshot()).toEqual(snapshotOf(posts));
});

it("CLI-MGF-2 기존 마이그레이션이 있으면 다음 4자리 번호로 변경분 SQL 파일을 추가하고 `_snapshot.json`을 갱신한다", async () => {
	await initPosts();
	const generated = await generateMigration({ dir, schema: postsWithSubtitle });
	// CLI-MGF-2.1
	expect(generated?.filename).toBe("0002_schema_update.sql");
	// CLI-MGF-2.2
	expect(
		(await readFile(path.join(dir, "0002_schema_update.sql"), "utf8")).match(/(?:create|alter|drop) table [^;]+;/gi),
	).toEqual(['alter table "posts_data" add column "subtitle" text;']);
	// CLI-MGF-2.3
	expect(await savedSnapshot()).toEqual(snapshotOf(postsWithSubtitle));
});

it("CLI-MGF-3 스키마가 직전 `_snapshot.json`과 같으면 새 `.sql` 파일을 만들지 않는다", async () => {
	await initPosts();
	const generated = await generateMigration({ dir, schema: posts });
	// CLI-MGF-3.1
	expect(generated).toBeNull();
	// CLI-MGF-3.2
	expect(await listMigrationFiles(dir)).toEqual(["0001_init_posts.sql"]);
});

it("CLI-MGF-4 `--dry-run`으로 마이그레이션을 만들면 파일을 쓰지 않고 생성될 SQL만 돌려준다", async () => {
	const generated = await generateMigration({ dir, schema: posts, dryRun: true });
	// CLI-MGF-4.1
	expect(generated?.sql).toContain('create table "posts"');
	// CLI-MGF-4.2
	expect(await readdir(root, { recursive: true })).toEqual([]);
});

it("CLI-MGF-5 번호가 없는 `.sql` 파일이 섞여 있어도 숫자 접두사 파일만 기준으로 다음 번호를 매기고 기존 파일을 덮어쓰지 않는다", async () => {
	await generateMigration({ dir, schema: posts, name: "init" });
	await writeFile(path.join(dir, "manual.sql"), "select 1;\n");
	const before = { manual: await migrationText("manual.sql"), init: await migrationText("0001_init.sql") };

	const generated = await generateMigration({ dir, schema: postsWithSubtitle, name: "add subtitle" });

	// CLI-MGF-5.1
	expect(generated?.filename).toBe("0002_add_subtitle.sql");
	// CLI-MGF-5.2
	expect({ manual: await migrationText("manual.sql"), init: await migrationText("0001_init.sql") }).toEqual(before);
});

it("CLI-MGF-6 허용되지 않은 식별자나 고정 열이 섞인 `_snapshot.json`으로는 마이그레이션 파일을 만들 수 없다", async () => {
	const schema: Schema = {
		...postsWithSubtitle,
		collections: {
			...postsWithSubtitle.collections,
			notes: posts.collections.posts,
			한글: posts.collections.posts,
			"line\n": posts.collections.posts,
		},
	};
	const original = snapshotOf(schema);
	const collectionError = (name: string) =>
		`이전 _snapshot.json의 컬렉션 식별자 ${name}는 허용되지 않는다. 이전 _snapshot.json 확인이 필요하다`;
	const columnError = (table: string, name: string) =>
		`이전 _snapshot.json의 ${table} 사용자 열 목록의 열 식별자 ${name}는 허용되지 않는다. 이전 _snapshot.json 확인이 필요하다`;
	const fixedMessage = (table: string, name: string) =>
		`이전 _snapshot.json의 ${table} 사용자 열 목록에 고정·예약 열 "${name}"이 있다. 이전 _snapshot.json 확인이 필요하다`;
	const fixedCase = (collection: string, role: "data" | "rels", name: string, table: string) => {
		const snapshot = structuredClone(original);
		snapshot.collections[collection][role].push({ name, type: "text" });
		return { snapshot, message: fixedMessage(table, name) };
	};
	const unsafe = 'bad"\n\r\u001b\u0085\u007f\u2028\u2029\u202e\u2069';
	const escaped = String.raw`"bad\"\n\r\u001b\u0085\u007f\u2028\u2029\u202e\u2069"`;
	const snapshots = [
		{
			snapshot: { collections: { 'po"sts': original.collections.posts } },
			message: collectionError(String.raw`"po\"sts"`),
		},
		{
			snapshot: { collections: { [unsafe]: original.collections.posts } },
			message: collectionError(escaped),
		},
		{
			snapshot: { collections: { posts: { data: [{ name: unsafe, type: "text" }], rels: [] } } },
			message: columnError('"posts_data"', escaped),
		},
		...[
			"entry_id",
			"locale",
			"status",
			"slug",
			"published_at",
			"created_at",
			"updated_at",
			"translation_seen",
			"__monti_revision",
			"__monti_published_from_revision",
		].map((name) => fixedCase("posts", "data", name, '"posts_data"')),
		...["entry_id", "locale", "status", "path", "position", "__monti_revision", "__monti_published_from_revision"].map(
			(name) => fixedCase("notes", "rels", name, '"notes_rels"'),
		),
		fixedCase("한글", "data", "translation_seen", '"한글_data"'),
		fixedCase("line\n", "rels", "position", String.raw`"line\n_rels"`),
		{
			snapshot: {
				collections: { old_posts: { data: [{ name: "locale", type: "text" }], rels: [] } },
				value: "PRIVATE_VALUE_ONLY",
			},
			message: fixedMessage('"old_posts_data"', "locale"),
		},
	];
	const cases = snapshots.flatMap((item) => [false, true].map((dryRun) => ({ ...item, dryRun })));
	const results = [];
	for (const [index, { snapshot, dryRun }] of cases.entries()) {
		const place = path.join(root, String(index));
		await mkdir(place);
		const saved = `${JSON.stringify(snapshot)}\n`;
		const file = path.join(place, "_snapshot.json");
		await writeFile(file, saved);
		const failure = await generateMigration({ dir: place, schema, dryRun }).then(
			() => ({ code: "성공", message: "" }),
			(error: { code?: string; message: string }) => ({ code: error.code, message: error.message }),
		);
		results.push({ ...failure, files: await listMigrationFiles(place), snapshot: await readFile(file, "utf8"), saved });
	}
	// CLI-MGF-6.1
	expect(results.map(({ code }) => code)).toEqual(cases.map(() => "BAD_REQUEST"));
	// CLI-MGF-6.2
	expect(results.map(({ files }) => files)).toEqual(cases.map(() => []));
	// CLI-MGF-6.3
	expect(results.map(({ snapshot }) => snapshot)).toEqual(results.map(({ saved }) => saved));
	// CLI-MGF-6.4
	expect(results.map(({ message }) => message)).toEqual(cases.map(({ message }) => message));
});

it("CLI-MGF-7 같은 변경을 동시에 생성해도 새 SQL 파일 하나가 추가되고 스냅샷은 그 변경에 맞춰 갱신된다", async () => {
	await generateMigration({ dir, schema: posts, name: "init" });
	const change = { dir, schema: postsWithSubtitle, name: "subtitle" };
	const planned = await generateMigration({ ...change, dryRun: true });

	// 이름을 달리해, 같은 파일 이름 때문에 두 번째 쓰기가 실패하는 것으로 디렉터리 잠금이 없는 것을 가리지 않게 한다.
	await Promise.allSettled([generateMigration(change), generateMigration({ ...change, name: "subtitle_again" })]);

	const names = await readdir(dir);
	const added = names.filter((name) => name.endsWith(".sql") && name !== "0001_init.sql");
	const sqls = await Promise.all(added.map((name) => migrationText(name)));
	// CLI-MGF-7.2
	expect(sqls).toEqual([planned?.sql]);
	const temporary = names.filter((name) => name.endsWith(".tmp"));
	// CLI-MGF-7.3
	expect({ snapshot: await savedSnapshot(), temporary }).toEqual({
		snapshot: snapshotOf(postsWithSubtitle),
		temporary: [],
	});
});

/** 이 단계의 생성 SQL에서 epoch/사본 수정과 새 적용 정의를 분리해 확인한다. */
function sqlEvidence(text: string) {
	return {
		epoch: /nextval[\s\S]*__monti_revision_seq/i.test(text),
		semantic: /__monti_collection_versions/i.test(text) && /semantic/i.test(text),
		rowWrite: /\bupdate\s+"?[a-z]+_data"?\s+set/i.test(text),
		physical: text.match(/(?:create|alter|drop) table [^;]+;/gi) ?? [],
	};
}

it("CLI-MGF-8 물리 열이 같아도 저장 의미가 바뀌면 마이그레이션을 만들고 표시 정보만 바뀌면 만들지 않는다", async () => {
	const compatibleAdd = structuredClone(migrationSchema);
	compatibleAdd.collections.posts.fields.subtitle = { type: "text" };
	const validation = structuredClone(migrationSchema);
	validation.collections.posts.fields.title = { type: "text", required: true, max: 12 };
	const changes = [selectSchema(), relationSchema(), compatibleAdd, validation];
	const observed = [];
	for (const [index, changed] of changes.entries()) {
		const place = path.join(root, String(index));
		await generateMigration({ dir: place, schema: migrationSchema, name: "init" });
		const generated = await generateMigration({ dir: place, schema: changed });
		const filenames = await listMigrationFiles(place);
		const snapshot = JSON.parse(await readFile(path.join(place, "_snapshot.json"), "utf8"));
		const uiOnly = structuredClone(changed);
		uiOnly.collections.posts.description = "표시 정보";
		uiOnly.collections.posts.fields.title.label = "표시 이름";
		const title = uiOnly.collections.posts.fields.title;
		if (title.type === "select") title.options.reverse();
		const same = await generateMigration({ dir: place, schema: changed });
		const display = await generateMigration({ dir: place, schema: uiOnly });
		const evidence = sqlEvidence(generated?.sql ?? "");
		observed.push({
			filename: generated?.filename,
			filenames,
			evidence,
			snapshot,
			noOp: { same, display, filenames: await listMigrationFiles(place) },
		});
	}
	const filenames = ["0001_init.sql", "0002_schema_update.sql"];
	// CLI-MGF-8.1
	expect(
		observed.map(({ filename, filenames, evidence }) => [filename, filenames, evidence.epoch, evidence.semantic]),
	).toEqual(changes.map((_, i) => ["0002_schema_update.sql", filenames, i < 2, true]));
	// CLI-MGF-8.2
	expect(observed.map(({ evidence }) => evidence.physical)).toEqual([
		[],
		[],
		['alter table "posts_data" add column "subtitle" text;'],
		[],
	]);
	// CLI-MGF-8.3
	expect(observed.map(({ snapshot }) => snapshot)).toEqual(changes.map(snapshotOf));
	// CLI-MGF-8.4
	expect(observed.map(({ noOp }) => noOp)).toEqual(changes.map(() => ({ same: null, display: null, filenames })));
	// CLI-MGF-8.5
	expect(observed.slice(2).map(({ evidence }) => [evidence.epoch, evidence.rowWrite])).toEqual([
		[false, false],
		[false, false],
	]);
});

it("CLI-MGF-9 이전 물리 스냅샷에 저장 의미가 없으면 최초 기준을 기록할 SQL을 한 번 생성한다", async () => {
	await mkdir(dir);
	const legacy = await readFile(new URL("../__test__/legacy-project.sql", import.meta.url), "utf8");
	await writeFile(path.join(dir, "0001_init.sql"), legacy);
	await writeFile(path.join(dir, "_snapshot.json"), JSON.stringify(legacySnapshotOf(legacyMigrationSchema)));
	const oldSnapshot = await migrationText("_snapshot.json");
	const tried = await generateMigration({ dir, schema: legacyMigrationSchema, dryRun: true });
	const afterTry = {
		files: await listMigrationFiles(dir),
		sql: await migrationText("0001_init.sql"),
		snapshot: await migrationText("_snapshot.json"),
	};
	const made = await generateMigration({ dir, schema: legacyMigrationSchema });
	const afterMade = { files: await listMigrationFiles(dir), snapshot: await savedSnapshot() };
	const repeated = await generateMigration({ dir, schema: legacyMigrationSchema });
	const text = tried?.sql ?? "",
		evidence = sqlEvidence(text);
	// CLI-MGF-9.1
	expect([
		evidence.epoch,
		evidence.semantic,
		text.includes("__monti_revision"),
		text.includes("__monti_published_from_revision"),
		/\bset\s+updated_at/i.test(text),
	]).toEqual([true, true, true, true, false]);
	// CLI-MGF-9.2
	expect(afterTry).toEqual({ files: ["0001_init.sql"], sql: legacy, snapshot: oldSnapshot });
	// CLI-MGF-9.3
	expect({ filename: made?.filename, ...afterMade }).toEqual({
		filename: "0002_schema_update.sql",
		files: ["0001_init.sql", "0002_schema_update.sql"],
		snapshot: snapshotOf(legacyMigrationSchema),
	});
	// CLI-MGF-9.4
	expect({ repeated, files: await listMigrationFiles(dir) }).toEqual({ repeated: null, files: afterMade.files });
});
