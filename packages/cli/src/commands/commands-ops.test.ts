import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	coreMigrations,
	type Database,
	type MontiConfig,
	migrate,
	migrateMonti,
	type OperationSpec,
	type Plugin,
	specOf,
	startMonti,
} from "@monti-cms/core";
import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase, tableExists } from "../__test__/database";
import {
	defaultModule,
	migrateCore,
	parseOutput,
	postsSchema,
	projectModule,
	siteConfig,
	testIo,
	writeProject,
} from "../__test__/project";
import { formatGlobalHelp } from "../parse/help";
import { runCli } from "./run";

/** 테스트마다 새로 만드는 빈 임시 디렉터리: CLI를 실행한 작업 디렉터리. */
let cwd: string;
/** DB가 필요한 테스트만 만드는 DB. */
let testDb: TestDatabase | undefined;

beforeEach(async () => {
	cwd = await mkdtemp(path.join(tmpdir(), "monti-cli-"));
});

afterEach(async () => {
	await testDb?.drop();
	testDb = undefined;
	await rm(cwd, { recursive: true, force: true });
});

/** 이 테스트의 DB. 처음 부를 때 만들고, 테스트가 끝나면 지운다. */
async function database(): Promise<TestDatabase> {
	testDb ??= await createTestDatabase();
	return testDb;
}

/** `keys` 작업이 키를 암호화하는 비밀값(`MONTI_SECRET`). */
const masterSecret = "test-master-secret";

/** 쓰기 작업 `notes.ping`(받은 `text`를 `pong`으로 돌려준다)을 등록한 플러그인을 쓰는 `monti.config.ts`. */
const notesConfig = `import { defineWrite } from "@monti-cms/core";
import { z } from "zod";

async function ping(input: { text: string }): Promise<{ pong: string }> {
	return { pong: input.text };
}

const notes = { name: "notes", operations: { notes: { ping: defineWrite({ input: z.object({ text: z.string() }), run: ping }) } } };

export default { name: "테스트 사이트", plugins: [notes] };
`;

/**
 * 함수 속성, 자기 자신을 가리키는 속성, 두 속성(`first`·`second`)이 함께 가리키는 공유 객체를 가진 플러그인 `custom`을 쓰는
 * `monti.config.ts`.
 */
const customPluginConfig = `function ignoreEvent(): void {}

const shared = { label: "공유" };
const custom: Record<string, unknown> = { name: "custom", onEvent: ignoreEvent, first: shared, second: shared };
custom.self = custom;

export default { name: "테스트 사이트", plugins: [custom] };
`;

/** 개발 서버 설정(`dev: true`) `monti.config.ts`. */
const devConfig = defaultModule({ name: "테스트 사이트", dev: true });

/** 키 서비스 `openai`(어떤 비밀값이든 받아들인다)를 등록한 플러그인을 쓰는 `monti.config.ts`. */
const keyServiceConfig = `async function check(): Promise<void> {}

const openai = { name: "openai-keys", keyServices: [{ service: "openai", check }] };

export default { name: "테스트 사이트", plugins: [openai] };
`;

/** `words` 가운데 `text`에 들어 있지 않은 것. */
function missingFrom(text: string, words: string[]): string[] {
	return words.filter((word) => !text.includes(word));
}

/** core 마이그레이션이 적용된 `db`에 core로 API 키 하나를 저장하고 그 `id`를 돌려준다. */
async function storeKey(db: Kysely<Database>): Promise<string> {
	const openai: Plugin = { name: "openai", keyServices: [{ service: "openai", check: async () => {} }] };
	const monti = startMonti({
		db,
		schema: postsSchema,
		config: { ...siteConfig, plugins: [openai] },
		configFile: path.join(cwd, "monti.config.ts"),
		schemaFile: path.join(cwd, "monti.schema.ts"),
		secret: masterSecret,
	});
	const key = await monti.keys.create({ service: "openai", name: "main", secret: "sk-test-1234" });
	return key.id;
}

it("CLI-OPS-1 전역 `--help`는 설정 파일과 DB 없이 전체 도움말을 `stdout`에 출력한다", async () => {
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["--help"], io);

	// CLI-OPS-1.1
	expect(code).toBe(0);
	// CLI-OPS-1.2
	expect(stdout()).toBe(`${formatGlobalHelp()}\n`);
	// CLI-OPS-1.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-2 인자 없이 실행하면 전체 도움말을 `stdout`에 출력한다", async () => {
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli([], io);

	// CLI-OPS-2.1
	expect(code).toBe(0);
	// CLI-OPS-2.2
	expect(stdout()).toBe(`${formatGlobalHelp()}\n`);
	// CLI-OPS-2.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-3 플러그인이 더한 작업도 DB 없이 `--help`로 옵션을 볼 수 있다", async () => {
	await writeProject(cwd, { "monti.config.ts": notesConfig });
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["notes", "ping", "--help"], io);

	// CLI-OPS-3.1
	expect(code).toBe(0);
	// CLI-OPS-3.2
	expect(missingFrom(stdout(), ["--text", "--input", "--dry-run"])).toEqual([]);
	// CLI-OPS-3.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-4 `--version`은 설정 파일과 DB 없이 패키지 버전을 `stdout`에 출력한다", async () => {
	const { version } = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["--version"], io);

	// CLI-OPS-4.1
	expect(code).toBe(0);
	// CLI-OPS-4.2
	expect(stdout()).toBe(`${version}\n`);
	// CLI-OPS-4.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-5 `spec`은 DB 없이 코어와 플러그인의 작업 명세를 JSON으로 출력한다", async () => {
	await writeProject(cwd, { "monti.config.ts": notesConfig });
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["spec"], io);

	const config = (await projectModule(cwd, "monti.config.ts")).default as MontiConfig;
	// CLI-OPS-5.1
	expect(code).toBe(0);
	// CLI-OPS-5.2
	expect(parseOutput(stdout())).toEqual(specOf(config.plugins));
	// CLI-OPS-5.3
	expect(stderr()).toBe("");
	const specs = parseOutput(stdout()) as OperationSpec[];
	// CLI-OPS-5.4
	expect(
		["entries.publish", "entries.unpublish"].map((name) => specs.find((spec) => spec.name === name)?.input.required),
	).toEqual([
		expect.arrayContaining(["locale", "expected_version", "expected_published_version"]),
		expect.arrayContaining(["locale", "expected_version", "expected_published_version"]),
	]);
});

it("CLI-OPS-6 알 수 없는 리소스나 작업의 `--help`는 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["no_such_resource", "--help"], io);

	// CLI-OPS-6.1
	expect(code).toBe(2);
	// CLI-OPS-6.2
	expect(stderr()).toMatch(/\S/);
	// CLI-OPS-6.3
	expect(stdout()).toBe("");
});

it("CLI-OPS-7 플러그인이 등록한 작업을 실행해 결과를 순수 JSON으로 출력한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd, { "monti.config.ts": notesConfig });
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["notes", "ping", "--text", "hi"], io);

	// CLI-OPS-7.1
	expect(code).toBe(0);
	// CLI-OPS-7.2
	expect(parseOutput(stdout())).toEqual({ pong: "hi" });
	// CLI-OPS-7.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-8 반환값이 없는 작업을 실행하면 변경을 적용하고 `stdout`에 `null`을 출력한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd);
	const keyId = await storeKey(db);
	const { io, stdout } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["keys", "delete", "--id", keyId], io);

	// CLI-OPS-8.1
	expect(code).toBe(0);
	// CLI-OPS-8.2
	expect(parseOutput(stdout())).toBeNull();
	// CLI-OPS-8.3
	expect(await db.selectFrom("api_keys").select("id").where("id", "=", keyId).execute()).toEqual([]);
});

it("CLI-OPS-9 함수나 순환 참조가 섞인 설정 객체도 비순환 공유 참조와 직렬화 가능한 값을 보존하며 JSON으로 출력한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd, { "monti.config.ts": customPluginConfig });
	const { io, stdout } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["config", "get"], io);

	const output = parseOutput(stdout()) as { plugins?: unknown };
	// CLI-OPS-9.1
	expect(code).toBe(0);
	// CLI-OPS-9.2
	expect(output).toMatchObject({
		name: "테스트 사이트",
		plugins: [{ first: { label: "공유" }, second: { label: "공유" } }],
	});
	// CLI-OPS-9.3
	expect(output.plugins).toMatchObject([{ name: "custom" }]);
});

it("CLI-OPS-10 쓰기 작업에 `--dry-run`을 붙이면 개발 설정에서도 테이블 동기화나 저장 없이 결과만 출력한다", async () => {
	const { url, db } = await database();
	// 코어 마이그레이션만 적용한다: 개발 서버 설정으로 `migrateMonti`를 부르면 `posts` 테이블까지 맞춰 버린다.
	await migrate(db, "@monti-cms/core", coreMigrations);
	await writeProject(cwd, { "monti.config.ts": devConfig });
	const media = testIo(cwd, { env: { DATABASE_URL: url } });
	const posts = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["folders", "create", "--scope", "media", "--name", "시험", "--dry-run"], media.io);
	const conflict = await runCli(["folders", "create", "--scope", "posts", "--name", "시험", "--dry-run"], posts.io);

	const after = {
		folders: await db.selectFrom("folders").select("id").where("name", "=", "시험").execute(),
		posts: await tableExists(db, "posts"),
		registrations: (await sql`select collection from __monti_collection_versions`.execute(db)).rows,
	};
	// CLI-OPS-10.1
	expect(code).toBe(0);
	// CLI-OPS-10.2
	expect(parseOutput(media.stdout())).toMatchObject({ name: "시험", scope: "media" });
	// CLI-OPS-10.3
	expect(after).toEqual({ folders: [], posts: false, registrations: [] });
	// CLI-OPS-10.4
	expect({ code: conflict, stderr: posts.stderr(), stdout: posts.stdout() }).toEqual({
		code: 1,
		stderr: expect.stringMatching(/^\[CONFLICT\].*posts.*마이그레이션/u),
		stdout: "",
	});
});

it("CLI-OPS-11 대화형 터미널에서 필수 민감 필드가 빠지면 숨김 입력으로 받아 실행한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd, { "monti.config.ts": keyServiceConfig });
	const env = { DATABASE_URL: url, MONTI_SECRET: masterSecret };
	const { io, prompts } = testIo(cwd, { env, isTTY: true, secret: "sk-test-9876" });

	const code = await runCli(["keys", "create", "--service", "openai", "--name", "main"], io);

	// CLI-OPS-11.1
	expect(prompts).toEqual(["secret"]);
	// CLI-OPS-11.2
	expect(code).toBe(0);
	// CLI-OPS-11.3
	expect(await db.selectFrom("api_keys").select("last4").execute()).toEqual([{ last4: "9876" }]);
});

it("CLI-OPS-12 선택 민감 필드는 대화형 터미널에서도 숨김 입력을 묻지 않는다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd);
	const keyId = await storeKey(db);
	const env = { DATABASE_URL: url, MONTI_SECRET: masterSecret };
	const { io, prompts } = testIo(cwd, { env, isTTY: true, secret: "sk-test-0000" });

	const code = await runCli(["keys", "update", "--id", keyId, "--name", "renamed"], io);

	// CLI-OPS-12.1
	expect(prompts).toEqual([]);
	// CLI-OPS-12.2
	expect(code).toBe(0);
	// CLI-OPS-12.3
	expect(await db.selectFrom("api_keys").select("name").where("id", "=", keyId).execute()).toEqual([
		{ name: "renamed" },
	]);
});

it("CLI-OPS-13 비대화형 터미널에서 필수 민감 필드가 빠지면 숨김 입력을 묻지 않고 거절한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd);
	const env = { DATABASE_URL: url, MONTI_SECRET: masterSecret };
	const { io, stderr, prompts } = testIo(cwd, { env, isTTY: false, secret: "sk-test-9876" });

	const code = await runCli(["keys", "create", "--service", "openai", "--name", "main"], io);

	// CLI-OPS-13.1
	expect(prompts).toEqual([]);
	// CLI-OPS-13.2
	expect(code).toBe(1);
	// CLI-OPS-13.3
	expect(stderr()).toMatch(/^\[BAD_REQUEST\] /);
});

it("CLI-OPS-14 읽기·외부 효과 작업에 `--dry-run`을 붙이면 DB를 열지 않고 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const read = testIo(cwd);
	const effect = testIo(cwd);

	const codes = [
		await runCli(["folders", "list", "--scope", "posts", "--dry-run"], read.io),
		await runCli(["media", "startUpload", "--mime_type", "image/png", "--size", "10", "--dry-run"], effect.io),
	];

	// CLI-OPS-14.1
	expect(codes).toEqual([2, 2]);
	// CLI-OPS-14.2
	expect([read.stderr(), effect.stderr()]).toEqual([expect.stringMatching(/\S/), expect.stringMatching(/\S/)]);
	// CLI-OPS-14.3
	expect([read.stdout(), effect.stdout()]).toEqual(["", ""]);
});

it("CLI-OPS-15 알 수 없는 명령은 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["unknown-cmd"], io);

	// CLI-OPS-15.1
	expect(code).toBe(2);
	// CLI-OPS-15.2
	expect(stderr()).toMatch(/\S/);
	// CLI-OPS-15.3
	expect(stdout()).toBe("");
});

it("CLI-OPS-16 `--input`과 개별 플래그를 함께 주면 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["folders", "list", "--input", '{"scope":"posts"}', "--scope", "posts"], io);

	// CLI-OPS-16.1
	expect(code).toBe(2);
	// CLI-OPS-16.2
	expect(stderr()).toMatch(/\S/);
	// CLI-OPS-16.3
	expect(stdout()).toBe("");
});

it("CLI-OPS-17 작업이 코어 오류로 거절되면 이유를 `[코드] 메시지` 형식으로 `stderr`에 출력한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["keys", "delete", "--id", "missing-key-id"], io);

	// CLI-OPS-17.1
	expect(code).toBe(1);
	// CLI-OPS-17.2
	expect(stderr()).toMatch(/^\[NOT_FOUND\] \S/);
	// CLI-OPS-17.3
	expect(stdout()).toBe("");
});

it("CLI-OPS-18 작업 이름 없이 리소스 이름만 실행하면 그 리소스의 도움말을 `stdout`에 출력한다", async () => {
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["folders"], io);

	// CLI-OPS-18.1
	expect(code).toBe(0);
	// CLI-OPS-18.2
	expect(missingFrom(stdout(), ["list", "create", "update"])).toEqual([]);
	// CLI-OPS-18.3
	expect(stderr()).toBe("");
});

it("CLI-OPS-19 `anyOf` 분기 중 `id`로 선택된 `keys.check`에서는 대화형 터미널에서도 다른 분기의 `secret`을 묻지 않는다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd, { "monti.config.ts": keyServiceConfig });
	const keyId = await storeKey(db);
	const env = { DATABASE_URL: url, MONTI_SECRET: masterSecret };
	const { io, prompts } = testIo(cwd, { env, isTTY: true, secret: "sk-test-0000" });

	const code = await runCli(["keys", "check", "--id", keyId], io);

	// CLI-OPS-19.1
	expect(prompts).toEqual([]);
	// CLI-OPS-19.2
	expect(code).toBe(0);
});

it("CLI-OPS-20 `spec --dry-run`이나 오타 옵션을 붙인 작업은 DB를 열지 않고 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const spec = testIo(cwd);
	const typo = testIo(cwd);

	const codes = [
		await runCli(["spec", "--dry-run"], spec.io),
		await runCli(["folders", "list", "--scoep", "posts"], typo.io),
	];

	// CLI-OPS-20.1
	expect(codes).toEqual([2, 2]);
	// CLI-OPS-20.2
	expect([spec, typo].map((run) => ({ stderr: /\S/.test(run.stderr()), stdout: run.stdout() }))).toEqual([
		{ stderr: true, stdout: "" },
		{ stderr: true, stdout: "" },
	]);
});

/** 새 테스트 프로젝트에 발행 가능한 글을 준비한다. */
async function publicationSite() {
	const { url, db } = await database();
	const config = { ...siteConfig, dev: true };
	await migrateMonti({ db, schema: postsSchema, config });
	await writeProject(cwd, { "monti.config.ts": devConfig });
	const monti = startMonti({
		db,
		schema: postsSchema,
		config,
		configFile: path.join(cwd, "monti.config.ts"),
		schemaFile: path.join(cwd, "monti.schema.ts"),
	});
	const draft = await monti.entries.create({ collection: "posts", locale: "ko", slug: "hello" });
	await monti.entries.publish({
		id: draft.id,
		locale: draft.locale,
		expected_version: draft.version,
		expected_published_version: null,
		published_at: "2026-12-01T00:00:00.000Z",
	});
	const reviewed = await monti.entries.get({ id: draft.id, locale: "ko", draft: true });
	return { url, db, monti, reviewed };
}

function entryRows(db: Kysely<Database>, id: string) {
	return db
		.withTables<Record<string, Record<string, unknown>>>()
		.selectFrom("posts_data")
		.selectAll()
		.where("entry_id", "=", id)
		.orderBy("locale")
		.orderBy("status")
		.execute();
}

it("CLI-OPS-21 CLI에서 검토했던 버전과 다른 글을 발행할 수 없다", async () => {
	const { url, db, monti, reviewed } = await publicationSite();
	if (reviewed.published_version === null) throw new Error("발행본이 없다");
	const input = {
		id: reviewed.id,
		locale: reviewed.locale,
		expected_version: reviewed.version,
		expected_published_version: reviewed.published_version,
	};
	await monti.entries.publish({ ...input, published_at: "2026-12-02T00:00:00.000Z" });
	const before = await entryRows(db, reviewed.id);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["entries", "publish", "--input", JSON.stringify(input)], io);

	// CLI-OPS-21.1
	expect(code).toBe(1);
	// CLI-OPS-21.2
	expect(stderr()).toMatch(/^\[CONFLICT\] /);
	// CLI-OPS-21.3
	expect(stdout()).toBe("");
	// CLI-OPS-21.4
	expect(await entryRows(db, reviewed.id)).toEqual(before);
});

it("CLI-OPS-22 새 비교 버전이 없거나 이전 날짜 기반 비교 키가 명시된 글 변경 명령은 거절한다", async () => {
	const { url, db, reviewed } = await publicationSite();
	const address = { id: reviewed.id, locale: reviewed.locale };
	if (reviewed.published_at === null || reviewed.published_updated_at === null) throw new Error("발행본이 없다");
	const legacy = {
		expected_updated_at: reviewed.updated_at.toISOString(),
		expected_published: {
			published_at: reviewed.published_at.toISOString(),
			updated_at: reviewed.published_updated_at.toISOString(),
		},
	};
	const current = { expected_version: reviewed.version, expected_published_version: reviewed.published_version };
	const update = { ...address, slug: "legacy-guard-must-not-write", expected_updated_at: legacy.expected_updated_at };
	const attempts = [
		{ action: "unpublish", input: address },
		{ action: "unpublish", input: { ...address, ...legacy } },
		{ action: "unpublish", input: { ...address, ...current, ...legacy } },
		{ action: "update", input: update },
		{ action: "update", input: { ...update, expected_version: current.expected_version } },
	];
	const before = await entryRows(db, reviewed.id);
	const results = [];
	for (const { action, input } of attempts) {
		const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });
		const code = await runCli(["entries", action, "--input", JSON.stringify(input)], io);
		results.push({ code, stderr: stderr(), stdout: stdout(), rows: await entryRows(db, reviewed.id) });
	}
	// CLI-OPS-22.1
	expect(results.map(({ code }) => code)).toEqual(attempts.map(() => 1));
	// CLI-OPS-22.2
	expect(results.map(({ stderr }) => stderr)).toEqual(attempts.map(() => expect.stringMatching(/^\[BAD_REQUEST\] /)));
	// CLI-OPS-22.3
	expect(results.map(({ stdout }) => stdout)).toEqual(attempts.map(() => ""));
	// CLI-OPS-22.4
	expect(results.map(({ rows }) => rows)).toEqual(attempts.map(() => before));
});

const CACHE_NOTICE =
	"안내: CLI는 실행 중인 사이트의 캐시를 자동으로 재검증하지 않는다. 캐시된 공개 페이지는 사이트에서 별도로 재검증해야 한다.\n";

async function jsonCommand(url: string, resource: string, action: string, input: unknown, dryRun = false) {
	const run = testIo(cwd, { env: { DATABASE_URL: url } });
	const args = [resource, action, "--input", JSON.stringify(input)];
	if (dryRun) args.push("--dry-run");
	const code = await runCli(args, run.io);
	return { code, output: parseOutput(run.stdout()), stderr: run.stderr() };
}

it("CLI-OPS-23 공개 화면에 영향을 줄 수 있는 커밋된 코어 작업은 사이트 캐시를 자동 재검증하지 않는다고 안내한다", async () => {
	const { url, db, monti, reviewed } = await publicationSite();
	const address = { id: reviewed.id, locale: reviewed.locale };
	const guard = (entry: typeof reviewed) => ({
		...address,
		expected_version: entry.version,
		expected_published_version: entry.published_version,
	});
	const draft = () => monti.entries.get({ ...address, draft: true });
	const live = () => monti.entries.get(address);
	const json = (entry: typeof reviewed) => parseOutput(JSON.stringify(entry));
	const folder = await monti.folders.create({ scope: "posts", name: "이동할 폴더" });

	const unpublish = await jsonCommand(url, "entries", "unpublish", guard(reviewed));
	const unpublished = await draft();
	const update = await jsonCommand(url, "entries", "update", {
		...address,
		expected_version: unpublished.version,
		fields: { title: "수정한 작업본" },
	});
	const edited = await draft();
	const priorDryRun = await entryRows(db, reviewed.id);
	const preview = await jsonCommand(url, "entries", "publish", guard(edited), true);
	const afterDryRun = await entryRows(db, reviewed.id);
	const publish = await jsonCommand(url, "entries", "publish", guard(edited));
	const published = await live();
	const move = await jsonCommand(url, "entries", "update", { ids: [reviewed.id], folder_id: folder.id });
	const moved = await live();
	const read = await jsonCommand(url, "entries", "get", address);
	const priorStale = await entryRows(db, reviewed.id);
	const stale = await jsonCommand(url, "entries", "publish", guard(edited));
	const afterStale = await entryRows(db, reviewed.id);

	// CLI-OPS-23.1
	expect({
		codes: [unpublish.code, publish.code, move.code],
		outputs: [unpublish.output, publish.output, move.output],
		states: [unpublished.locales.ko, published.locales.ko],
		title: published.fields.title,
		folder: moved.folder_id,
	}).toEqual({
		codes: [0, 0, 0],
		outputs: [json(unpublished), json(published), [{ id: reviewed.id, folder_id: folder.id }]],
		states: ["draft", "published"],
		title: "수정한 작업본",
		folder: folder.id,
	});
	// CLI-OPS-23.2
	expect([unpublish.stderr, publish.stderr, move.stderr]).toEqual([CACHE_NOTICE, CACHE_NOTICE, CACHE_NOTICE]);
	// CLI-OPS-23.3
	expect({ update, preview, read, afterDryRun }).toEqual({
		update: { code: 0, output: json(edited), stderr: "" },
		preview: {
			code: 0,
			output: expect.objectContaining({
				id: reviewed.id,
				locales: { ko: "published" },
				fields: { title: "수정한 작업본" },
			}),
			stderr: "",
		},
		read: { code: 0, output: json(moved), stderr: "" },
		afterDryRun: priorDryRun,
	});
	// CLI-OPS-23.4
	expect({ stale, afterStale }).toEqual({
		stale: { code: 1, output: "", stderr: expect.stringMatching(/^\[CONFLICT\] [^\n]+\n$/) },
		afterStale: priorStale,
	});
});

const nestedPublicationConfig = `import { defineWrite, MontiError } from "@monti-cms/core";
import { z } from "zod";
const publish = defineWrite({ input: z.object({ ids: z.array(z.string()), fail: z.boolean() }), async run(input, ctx) {
 for (const id of input.ids) {
  const draft = await ctx.core.entries.get({ id, locale: "ko", draft: true });
  await ctx.core.entries.publish({ id, locale: "ko", expected_version: draft.version, expected_published_version: draft.published_version });
  if (input.fail) throw new MontiError("BAD_REQUEST", "qa rollback");
 }
 return { count: input.ids.length };
} });
const untouched = defineWrite({ input: z.object({}), async run() { return { ok: true }; } });
export default { name: "테스트 사이트", dev: true, plugins: [{ name: "qa-publication", operations: { entries: { qaPublish: publish, qaUntouched: untouched } } }] };
`;

it("CLI-OPS-24 플러그인의 커밋된 코어 공개 변경도 같은 안내를 한 번만 출력한다", async () => {
	const { url, db } = await database();
	const config = { ...siteConfig, dev: true };
	await migrateMonti({ db, schema: postsSchema, config });
	await writeProject(cwd, { "monti.config.ts": nestedPublicationConfig });
	const monti = startMonti({
		db,
		schema: postsSchema,
		config,
		configFile: path.join(cwd, "monti.config.ts"),
		schemaFile: path.join(cwd, "monti.schema.ts"),
	});
	const first = await monti.entries.create({ collection: "posts", locale: "ko", slug: "one" });
	const second = await monti.entries.create({ collection: "posts", locale: "ko", slug: "two" });
	const ids = [first.id, second.id];
	const states = () =>
		Promise.all(ids.map(async (id) => (await monti.entries.get({ id, locale: "ko", draft: true })).locales.ko));
	const rolledBack = await jsonCommand(url, "entries", "qaPublish", { ids, fail: true });
	const afterRollback = await states();
	const success = await jsonCommand(url, "entries", "qaPublish", { ids, fail: false });
	const afterSuccess = await states();
	const untouched = await jsonCommand(url, "entries", "qaUntouched", {});

	// CLI-OPS-24.1
	expect({ success, afterSuccess }).toEqual({
		success: { code: 0, output: { count: 2 }, stderr: CACHE_NOTICE },
		afterSuccess: ["published", "published"],
	});
	// CLI-OPS-24.2
	expect({ rolledBack, afterRollback }).toEqual({
		rolledBack: { code: 1, output: "", stderr: "[BAD_REQUEST] qa rollback\n" },
		afterRollback: ["draft", "draft"],
	});
	// CLI-OPS-24.3
	expect(untouched).toEqual({ code: 0, output: { ok: true }, stderr: "" });
});
