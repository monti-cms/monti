import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir, userInfo } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coreMigrations, migrate, migrateMonti, snapshotOf } from "@monti-cms/core";
import { sql } from "kysely";
import pg from "pg";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase, tableExists } from "../__test__/database";
import {
	defaultModule,
	migrateCore,
	parseOutput,
	postsSchema,
	projectModule,
	testIo,
	writeProject,
} from "../__test__/project";
import { formatGlobalHelp } from "../parse/help";
import { runCli } from "./run";

/** 테스트마다 새로 만드는 빈 임시 디렉터리: CLI를 실행한 작업 디렉터리. */
let cwd: string;
/** 작업 디렉터리의 기본 마이그레이션 폴더. */
let dir: string;
/** DB가 필요한 테스트만 만드는 DB. */
let testDb: TestDatabase | undefined;

beforeEach(async () => {
	cwd = await mkdtemp(path.join(tmpdir(), "monti-cli-"));
	dir = path.join(cwd, "migrations");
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

/** 운영 설정(`dev: false`) `monti.config.ts`. */
const productionConfig = defaultModule({ name: "테스트 사이트", dev: false });

/** 개발 서버 설정(`dev: true`) `monti.config.ts`. */
const devConfig = defaultModule({ name: "테스트 사이트", dev: true });

/** 저장소 어댑터를 쓰는 `monti.config.ts`. 어댑터의 `remove`는 받은 키를 `removedKeys`에 적는다. */
const storageConfig = `export const removedKeys: string[] = [];

async function remove(key: string): Promise<void> {
	removedKeys.push(key);
}

export default { name: "테스트 사이트", storage: { remove } };
`;

/** `posts` 테이블을 만드는 SQL. */
const initSql = "create table posts (id uuid primary key);\n";

/** 코어 `folders(id)`를 참조하는 `posts` 테이블을 만드는 SQL. */
const initWithFolderSql = "create table posts (id uuid primary key, folder_id uuid references folders (id));\n";

/** 문법이 틀린 SQL. */
const badSql = "creat table broken (id integer);\n";

/** `bin.mjs`의 경로. */
const binFile = fileURLToPath(new URL("../bin.mjs", import.meta.url));

/** 마이그레이션 폴더에 `.sql` 파일을 쓴다. */
async function writeSql(name: string, text: string): Promise<void> {
	await mkdir(dir, { recursive: true });
	await writeFile(path.join(dir, name), text);
}

/** 마이그레이션 폴더의 파일 이름. 폴더가 없으면 비어 있다. */
async function migrationFiles(): Promise<string[]> {
	return existsSync(dir) ? readdir(dir) : [];
}

/**
 * `base` 연결 문자열에 비어 있는 호스트·사용자·비밀번호를 채운 URL. 채운 비밀번호는 가짜 값이다: 로컬 서버의 trust 인증은
 * 비밀번호를 보지 않고, 비밀번호가 있는 `TEST_DATABASE_URL`이면 그 비밀번호를 그대로 쓴다.
 */
function withCredentials(base: string): URL {
	const url = new URL(base);
	url.hostname ||= "localhost";
	url.username ||= userInfo().username;
	url.password ||= "fake-pass-5678";
	return url;
}

/**
 * 연결 문자열 `url`로 연결한 서버가 알려 주는 DB 이름, 주소(넷마스크 없이), 포트. `migrate up`이 `stderr`에 알릴 대상 DB와
 * 견준다.
 */
async function serverTarget(url: string): Promise<{ name: string; host: string; port: number }> {
	const client = new pg.Client({ connectionString: url });
	await client.connect();
	try {
		const { rows } = await client.query(
			"select current_database() as name, host(inet_server_addr()) as host, inet_server_port() as port",
		);
		return rows[0];
	} finally {
		await client.end();
	}
}

/** 자식 프로세스의 환경 변수: PATH·HOME·USER와 PostgreSQL 변수(`PG*`)만 이어 받고 `DATABASE_URL`을 둔다. */
function childEnv(databaseUrl: string): NodeJS.ProcessEnv {
	const kept = Object.entries(process.env).filter(
		([name]) => ["PATH", "HOME", "USER"].includes(name) || name.startsWith("PG"),
	);
	return { ...Object.fromEntries(kept), DATABASE_URL: databaseUrl };
}

it("CLI-TLS-1 `migrate generate`는 DB 없이 SQL 파일과 스냅샷을 만들고 결과를 JSON으로 출력한다", async () => {
	await writeProject(cwd);
	const { io, stdout } = testIo(cwd);

	const code = await runCli(["migrate", "generate", "init"], io);

	// CLI-TLS-1.1
	expect(code).toBe(0);
	// CLI-TLS-1.2
	expect(await migrationFiles()).toEqual(expect.arrayContaining(["0001_init.sql", "_snapshot.json"]));
	// CLI-TLS-1.3
	expect(parseOutput(stdout())).toMatchObject({ filename: "0001_init.sql", sql: expect.stringMatching(/\S/) });
});

it("CLI-TLS-2 `migrate generate --dry-run`은 파일을 쓰지 않고 `{ sql }` JSON만 출력한다", async () => {
	await writeProject(cwd);
	const { io, stdout } = testIo(cwd);

	const code = await runCli(["migrate", "generate", "--dry-run"], io);

	// CLI-TLS-2.1
	expect(code).toBe(0);
	// CLI-TLS-2.2
	expect(parseOutput(stdout())).toEqual({ sql: expect.stringMatching(/\S/) });
	// CLI-TLS-2.3
	expect(await migrationFiles()).toEqual([]);
});

it("CLI-TLS-3 스키마 변경이 없을 때 `migrate generate`는 `stdout`에 `null`, `stderr`에 변경 없음 안내를 출력한다", async () => {
	await writeProject(cwd);
	await mkdir(dir);
	await writeFile(path.join(dir, "_snapshot.json"), JSON.stringify(snapshotOf(postsSchema)));
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["migrate", "generate"], io);

	// CLI-TLS-3.1
	expect(code).toBe(0);
	// CLI-TLS-3.2
	expect(parseOutput(stdout())).toBeNull();
	// CLI-TLS-3.3
	expect(stderr()).toContain("변경 사항이 없다");
});

it("CLI-TLS-4 `migrate up`은 비밀번호를 가린 대상 DB 정보를 `stderr`에 출력하고 미적용 SQL을 적용한다", async () => {
	const { url: base, db } = await database();
	const url = withCredentials(base);
	await writeProject(cwd, { "monti.config.ts": productionConfig });
	await writeSql("0001_init.sql", initSql);
	const target = await serverTarget(url.href);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url.href } });

	const code = await runCli(["migrate", "up"], io);

	// CLI-TLS-4.1
	expect(code).toBe(0);
	// CLI-TLS-4.2
	expect(stderr()).toContain(`${target.name} (${target.host}:${target.port})`);
	// CLI-TLS-4.3
	expect(stderr()).not.toContain(url.password);
	// CLI-TLS-4.4
	expect(parseOutput(stdout())).toEqual(["0001_init.sql"]);
	// CLI-TLS-4.5
	expect(await tableExists(db, "posts")).toBe(true);
});

it("CLI-TLS-20 운영 마이그레이션 적용을 마쳤어도 컬렉션의 버전 기록이 없으면 사용 전에 확인하도록 안내한다", async () => {
	const warning = "적용된 스키마·버전 기록이 없다";
	const cases = [
		{
			schema: { ...postsSchema, collections: { ...postsSchema.collections, notes: { fields: {} } } },
			generated: false,
		},
		{ schema: postsSchema, generated: true },
		{ schema: { ...postsSchema, collections: {} }, generated: false },
	];
	const outcomes = [];
	for (const { schema, generated } of cases) {
		const root = await mkdtemp(path.join(tmpdir(), "monti-cli-warning-"));
		const { db, url, drop } = await createTestDatabase();
		try {
			await writeProject(root, {
				"monti.config.ts": productionConfig,
				"monti.schema.ts": defaultModule(schema),
			});
			const migrationDir = path.join(root, "migrations");
			if (generated) {
				const setup = testIo(root);
				if ((await runCli(["migrate", "generate", "init"], setup.io)) !== 0) throw new Error(setup.stderr());
			} else {
				await mkdir(migrationDir);
				await writeFile(path.join(migrationDir, "0001_init.sql"), initSql);
			}
			const run = testIo(root, { env: { DATABASE_URL: url } });
			const code = await runCli(["migrate", "up"], run.io);
			outcomes.push({
				code,
				stdout: parseOutput(run.stdout()),
				stderr: run.stderr(),
				table: await tableExists(db, "posts"),
			});
		} finally {
			await drop();
			await rm(root, { recursive: true, force: true });
		}
	}
	// CLI-TLS-20.1
	expect(outcomes.map(({ code, stdout, table }) => ({ code, stdout, table }))).toEqual(
		Array.from({ length: 3 }, () => ({ code: 0, stdout: ["0001_init.sql"], table: true })),
	);
	// CLI-TLS-20.2
	expect({
		warning: outcomes[0].stderr.includes(warning),
		posts: outcomes[0].stderr.includes("posts"),
		notes: outcomes[0].stderr.includes("notes"),
		manual: outcomes[0].stderr.includes("운영 SQL 마이그레이션"),
		generate: outcomes[0].stderr.includes("monti migrate generate"),
	}).toEqual({ warning: true, posts: true, notes: true, manual: true, generate: false });
	// CLI-TLS-20.3
	expect(outcomes.slice(1).map(({ stderr }) => stderr.includes(warning))).toEqual([false, false]);
}, 90000);

it("CLI-TLS-5 `migrate up --dry-run`은 시험 실행 결과를 JSON으로 출력하되 빈 DB에도 변경을 남기지 않는다", async () => {
	const { url, db } = await database();
	await writeProject(cwd, { "monti.config.ts": productionConfig });
	await writeSql("0001_init.sql", initWithFolderSql);
	const { io, stdout } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["migrate", "up", "--dry-run"], io);

	// CLI-TLS-5.1
	expect(code).toBe(0);
	// CLI-TLS-5.2
	expect(parseOutput(stdout())).toEqual(["0001_init.sql"]);
	const tables = { posts: await tableExists(db, "posts"), migrations: await tableExists(db, "migrations") };
	// CLI-TLS-5.3
	expect(tables).toEqual({ posts: false, migrations: false });
});

it("CLI-TLS-6 `migrate status`는 `migrations` 테이블을 만들지 않고 파일별 적용 여부를 JSON으로 출력한다", async () => {
	const { url, db } = await database();
	await writeProject(cwd);
	await writeSql("0001_init.sql", initSql);
	const { io, stdout } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["migrate", "status"], io);

	// CLI-TLS-6.1
	expect(code).toBe(0);
	// CLI-TLS-6.2
	expect(parseOutput(stdout())).toEqual([{ name: "0001_init.sql", applied: false }]);
	// CLI-TLS-6.3
	expect(await tableExists(db, "migrations")).toBe(false);
});

it("CLI-TLS-7 `migrate --help`는 전체 도움말을 `stdout`에 출력한다", async () => {
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["migrate", "--help"], io);

	// CLI-TLS-7.1
	expect(code).toBe(0);
	// CLI-TLS-7.2
	expect(stdout()).toBe(`${formatGlobalHelp()}\n`);
	// CLI-TLS-7.3
	expect(stderr()).toBe("");
});

it("CLI-TLS-8 개발 서버 설정으로 `migrate up`을 실행하면 DB를 건드리지 않고 거절한다", async () => {
	const { url, db } = await database();
	await writeProject(cwd, { "monti.config.ts": devConfig });
	await writeSql("0001_init.sql", initSql);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["migrate", "up"], io);

	const tables = { migrations: await tableExists(db, "migrations"), posts: await tableExists(db, "posts") };
	// CLI-TLS-8.1
	expect(code).toBe(1);
	// CLI-TLS-8.2
	expect(stderr()).toMatch(/\S/);
	// CLI-TLS-8.3
	expect(stdout()).toBe("");
	// CLI-TLS-8.4
	expect(tables).toEqual({ migrations: false, posts: false });
});

it("CLI-TLS-9 `migrate up` 중 일반 SQL 오류가 나면 코어 코드 접두 없이 `stderr`에 출력하고 실행 오류로 끝난다", async () => {
	const { url, db } = await database();
	const dbError = await sql
		.raw(badSql)
		.execute(db)
		.then(
			() => "",
			(error: Error) => error.message,
		);
	await writeProject(cwd, { "monti.config.ts": productionConfig });
	await writeSql("0001_bad.sql", badSql);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["migrate", "up"], io);

	// CLI-TLS-9.1
	expect(code).toBe(1);
	// CLI-TLS-9.2
	expect(stderr().split("\n")).toContain(dbError);
	// CLI-TLS-9.3
	expect(stdout()).toBe("");
});

it("CLI-TLS-21 DB에 연결하지 못하면 명령 실행 전에 무엇을 확인할지 알려 준다", async () => {
	const { url } = await database();
	const missing = withCredentials(url);
	missing.pathname += "_missing";
	const unavailable = await countingServer();
	await unavailable.close();
	const refused = withCredentials(unavailable.url);
	const secret = "setup-test-secret-never-print";
	await writeProject(cwd, { "monti.config.ts": storageConfig });
	const commands = [
		["migrate", "up"],
		["migrate", "status"],
		["entries", "list", "--collection", "posts"],
		["clean-files"],
	];
	const results = [];
	for (const command of commands) {
		for (const connection of [missing, refused]) {
			const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: connection.href, MONTI_SECRET: secret } });
			const code = await runCli(command, io);
			results.push({ code, stdout: stdout(), stderr: stderr(), password: connection.password });
		}
	}
	// CLI-TLS-21.1
	expect(results.map(({ code, stdout }) => ({ code, stdout }))).toEqual(Array(8).fill({ code: 1, stdout: "" }));
	// CLI-TLS-21.2
	expect(results.map(({ stderr }) => stderr)).toEqual(
		commands.flatMap(() => [
			"DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다.\n",
			"DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다.\n",
		]),
	);
	// CLI-TLS-21.3
	expect(
		results.some(
			({ stderr, password }) => stderr.includes(password) || stderr.includes(secret) || /\n.*at |createdb/.test(stderr),
		),
	).toBe(false);
});

it("CLI-TLS-10 `clean-files`는 만료된 임시 파일을 저장소와 DB에서 제거하고 `stdout`에 `null`을 출력한다", async () => {
	const { url, db } = await database();
	await migrate(db, "@monti-cms/core", coreMigrations);
	await db
		.insertInto("loose_files")
		.values({ key: "uploads/expired.png", remove_after: new Date(Date.now() - 60_000) })
		.execute();
	await writeProject(cwd, { "monti.config.ts": storageConfig });
	const { io, stdout } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["clean-files"], io);

	const { removedKeys } = await projectModule(cwd, "monti.config.ts");
	const rows = await db.selectFrom("loose_files").select("key").execute();
	// CLI-TLS-10.1
	expect(code).toBe(0);
	// CLI-TLS-10.2
	expect(parseOutput(stdout())).toBeNull();
	// CLI-TLS-10.3
	expect({ removedKeys, rows }).toEqual({ removedKeys: ["uploads/expired.png"], rows: [] });
});

/** 저장소 어댑터의 `remove`가 `uploads/denied.png`에서만 `AccessDenied` 오류를 던지는 `monti.config.ts`. */
const failingStorageConfig = `async function remove(key: string): Promise<void> {
	if (key === "uploads/denied.png") throw new Error("AccessDenied");
}

export default { name: "테스트 사이트", storage: { remove } };
`;

it("CLI-TLS-16 `clean-files` 중 일부 임시 파일 삭제가 실패하면 지울 수 있었던 파일은 정리하고 오류 종료한다", async () => {
	const { url, db } = await database();
	await migrate(db, "@monti-cms/core", coreMigrations);
	const remove_after = new Date(Date.now() - 60_000);
	await db
		.insertInto("loose_files")
		.values([
			{ key: "uploads/denied.png", remove_after },
			{ key: "uploads/expired.png", remove_after },
		])
		.execute();
	await writeProject(cwd, { "monti.config.ts": failingStorageConfig });
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["clean-files"], io);

	const rows = await db.selectFrom("loose_files").select("key").execute();
	// CLI-TLS-16.1
	expect({
		code,
		failing: stderr().includes("uploads/denied.png"),
		reason: stderr().includes("AccessDenied"),
		stdout: stdout(),
	}).toEqual({ code: 1, failing: true, reason: true, stdout: "" });
	// CLI-TLS-16.2
	expect(rows).toEqual([{ key: "uploads/denied.png" }]);
});

it("CLI-TLS-11 `storage`가 설정되지 않았으면 `clean-files`를 거절한다", async () => {
	const { url, db } = await database();
	// 코어 마이그레이션까지 적용한 운영 DB: 거절할 까닭이 저장소 설정 하나뿐이다.
	await migrate(db, "@monti-cms/core", coreMigrations);
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url } });

	const code = await runCli(["clean-files"], io);

	// CLI-TLS-11.1
	expect(code).toBe(1);
	// CLI-TLS-11.2
	expect(stderr()).toMatch(/\S/);
	// CLI-TLS-11.3
	expect(stdout()).toBe("");
});

it("CLI-TLS-12 `--dry-run`을 지원하지 않는 `clean-files`에 `--dry-run`을 붙이면 DB를 열지 않고 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const { io, stdout, stderr } = testIo(cwd);

	const code = await runCli(["clean-files", "--dry-run"], io);

	// CLI-TLS-12.1
	expect(code).toBe(2);
	// CLI-TLS-12.2
	expect(stderr()).toMatch(/\S/);
	// CLI-TLS-12.3
	expect(stdout()).toBe("");
});

it("CLI-TLS-13 `bin.mjs`는 표준 입력(`--input -`)으로 전달된 JSON을 읽어 명령을 실행하고 결과를 `stdout`에 출력한다", async () => {
	const { url, db } = await database();
	await migrateMonti({ db, schema: postsSchema, config: { name: "파이프 사이트", dev: true } });
	await writeProject(cwd, {
		"shared.ts": 'export const siteName = "파이프 사이트";\n',
		"monti.config.ts": 'import { siteName } from "./shared";\n\nexport default { name: siteName };\n',
		"monti.schema.ts": `import { siteName } from "./shared";

export default {
	locales: ["ko"],
	collections: { posts: { label: siteName + " 글", fields: { title: { type: "text" } } } },
};
`,
	});

	const child = spawnSync(process.execPath, [binFile, "folders", "create", "--input", "-"], {
		cwd,
		env: childEnv(url),
		input: '{"scope":"posts","name":"파이프"}',
		encoding: "utf8",
	});

	// CLI-TLS-13.1
	expect(child.status).toBe(0);
	// CLI-TLS-13.2
	expect(parseOutput(child.stdout)).toMatchObject({ name: "파이프" });
	// CLI-TLS-13.3
	expect(child.stderr).toBe("");
}, 30_000);

it("CLI-TLS-14 `bin.mjs`는 작업 디렉터리의 `.env` 값을 `process.env`에 채워 설정 파일에서도 읽히게 한다", async () => {
	const { url, db } = await database();
	await migrateCore(db);
	await writeProject(cwd, {
		".env": 'SITE_NAME="env-blog"\n',
		"monti.config.ts": 'export default { name: process.env.SITE_NAME ?? "fallback" };\n',
	});

	const child = spawnSync(process.execPath, [binFile, "config", "get"], { cwd, env: childEnv(url), encoding: "utf8" });

	// CLI-TLS-14.1
	expect(child.status).toBe(0);
	// CLI-TLS-14.2
	expect(parseOutput(child.stdout)).toMatchObject({ name: "env-blog" });
}, 30_000);

it("CLI-TLS-15 `migrate`·`clean-files`에 오타 옵션·남는 인자나 `migrate status --dry-run`을 주면 DB를 열지 않고 사용법 오류로 거절한다", async () => {
	await writeProject(cwd);
	const runs = [
		["migrate", "up", "--dry-rnu"],
		["migrate", "status", "--dry-run"],
		["clean-files", "extra"],
	].map((argv) => ({ argv, run: testIo(cwd) }));

	const codes: number[] = [];
	for (const { argv, run } of runs) codes.push(await runCli(argv, run.io));

	// CLI-TLS-15.1
	expect(codes).toEqual([2, 2, 2]);
	// CLI-TLS-15.2
	expect(runs.map(({ run }) => ({ stderr: /\S/.test(run.stderr()), stdout: run.stdout() }))).toEqual([
		{ stderr: true, stdout: "" },
		{ stderr: true, stdout: "" },
		{ stderr: true, stdout: "" },
	]);
});

it("CLI-TLS-17 명령이 실패해도 DB 비밀번호와 서비스 비밀값이 표준 오류에 나오지 않는다", async () => {
	const password = ["super", "secret", "pw"].join("-");
	const secret = ["monti", "raw", "secret", "value"].join("-");
	// 연결 문자열 꼴의 글은 비밀값 검사(secretlint)가 잡으므로 조각을 이어 만든다.
	const url = new URL(["postgres", "//127.0.0.1:5432/monti"].join(":"));
	url.username = "admin";
	url.password = password;
	const leaked = `연결 진단 실패: ${url.href} / 비밀값 ${secret}`;
	await writeProject(cwd, { "monti.config.ts": `throw new Error(${JSON.stringify(leaked)});\n` });
	const { io, stdout, stderr } = testIo(cwd, { env: { DATABASE_URL: url.href, MONTI_SECRET: secret } });

	const code = await runCli(["migrate", "up"], io);

	// CLI-TLS-17.1
	expect(code).toBe(1);
	// CLI-TLS-17.2
	expect({ stdout: stdout(), diagnostic: stderr().includes("연결 진단 실패") }).toEqual({
		stdout: "",
		diagnostic: true,
	});
	// CLI-TLS-17.3
	expect(stderr()).not.toContain(password);
	// CLI-TLS-17.4
	expect(stderr()).not.toContain(secret);
});

/** 생성 파일에 적힌 기본 스타일. */
const baseCss = "@monti-cms/admin/base.css";

/** `cwd`의 `node_modules`에 플러그인 패키지를 설치한다. `hasScreen`이 아니면 서버 전용이다. */
async function installPlugin(name: string, hasScreen: boolean): Promise<void> {
	const root = path.join(cwd, "node_modules", name);
	await mkdir(root, { recursive: true });
	const screen = hasScreen ? { "./admin": "./admin.js", "./admin.css": "./admin.css" } : {};
	const files = {
		"package.json": JSON.stringify({ name, type: "module", exports: { ".": "./index.js", ...screen } }),
		"index.js": "export default {};\n",
		"admin.js": "export default {};\n",
		"admin.css": "",
	};
	for (const [file, text] of Object.entries(files)) await writeFile(path.join(root, file), text);
}

/** `names`를 플러그인으로 등록한 `monti.config.ts`. */
function pluginConfig(names: readonly string[]): string {
	return defaultModule({ name: "테스트 사이트", plugins: names.map((name) => ({ name })) });
}

/** 폴더 `out`에 생성된 두 파일이 가져오는 것. 타입만 가져오는 줄은 뺀다. */
async function preparedImports(out: string): Promise<{ js: string[]; css: string[] }> {
	const read = (name: string) => readFile(path.join(cwd, out, name), "utf8").catch(() => "");
	const js = (await read("admin-plugins.ts")).matchAll(/^import (?!type\b)\w+ from "([^"]*)";$/gm);
	const css = (await read("admin.css")).matchAll(/^@import "([^"]*)";$/gm);
	return { js: [...js].map(([, name]) => name), css: [...css].map(([, name]) => name) };
}

/** 이미 만들어 둔 생성 파일의 글. */
const oldFiles = { "admin-plugins.ts": "// 옛 플러그인\n", "admin.css": "/* 옛 스타일 */\n" };

/** `cwd`의 `.monti`에 `oldFiles`를 쓴다. */
async function writeOldFiles(): Promise<void> {
	await mkdir(path.join(cwd, ".monti"), { recursive: true });
	for (const [name, text] of Object.entries(oldFiles)) await writeFile(path.join(cwd, ".monti", name), text);
}

/** `.monti` 폴더의 파일마다 그 글. */
async function filesInMonti(): Promise<Record<string, string>> {
	const out = path.join(cwd, ".monti");
	const names = existsSync(out) ? await readdir(out) : [];
	const texts = await Promise.all(names.map((name) => readFile(path.join(out, name), "utf8")));
	return Object.fromEntries(names.map((name, index) => [name, texts[index]]));
}

/** 받은 연결의 수를 세고 바로 끊는 서버. 답하지 않으므로 DB로 쓸 수 없다. */
async function countingServer(): Promise<{ url: string; connections: () => number; close: () => Promise<void> }> {
	let connections = 0;
	const server = createServer((socket) => {
		connections += 1;
		socket.destroy();
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port = typeof address === "object" ? address?.port : undefined;
	return {
		url: ["postgres", `//127.0.0.1:${port}/none`].join(":"),
		connections: () => connections,
		close: () => new Promise((resolve) => server.close(() => resolve())),
	};
}

/**
 * 자식 프로세스에 먼저 넣어, 끝날 때까지 읽은 코드 파일을 `MODULE_LOG`에 한 줄씩 적는 모듈. jiti는 Node의 모듈 로더를 거치지 않고
 * 파일을 직접 읽으므로, 로더의 훅과 파일 읽기를 함께 지켜본다.
 */
const moduleWatcher = `
import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
const seen = new Set();
const real = (file) => { try { return fs.realpathSync(file); } catch { return file; } };
const note = (file) => {
	const name = file instanceof URL || String(file).startsWith("file:") ? fileURLToPath(file) : String(file);
	if (/\\.(?:[cm]?[jt]s|[jt]sx)$/.test(name)) seen.add(real(name));
};
registerHooks({ load(url, context, next) { if (url.startsWith("file:")) note(url); return next(url, context); } });
for (const name of ["readFileSync", "readFile"]) {
	const original = fs[name];
	fs[name] = (file, ...rest) => { if (typeof file === "string" || file instanceof URL) note(file); return original(file, ...rest); };
}
const readAsync = fs.promises.readFile;
fs.promises.readFile = (file, ...rest) => { if (typeof file === "string" || file instanceof URL) note(file); return readAsync(file, ...rest); };
syncBuiltinESMExports();
const write = fs.writeFileSync;
process.on("exit", () => write(process.env.MODULE_LOG, [...seen].join("\\n")));
`;

it("CLI-TLS-18 `monti prepare`는 `DATABASE_URL`이 설정되어 있고 스키마 파일이 없어도 DB를 열지 않고 `monti.config.ts`의 플러그인에서 `.monti/admin-plugins.ts`와 `.monti/admin.css`를 생성해 결과를 JSON으로 출력하며, `next`·React·관리자 화면 모듈을 로드하지 않는다", async () => {
	await writeProject(cwd, { "monti.config.ts": pluginConfig(["with-screen", "server-only"]) });
	await rm(path.join(cwd, "monti.schema.ts"));
	await installPlugin("with-screen", true);
	await installPlugin("server-only", false);
	const watcher = path.join(cwd, "watcher.mjs");
	const log = path.join(cwd, "modules.log");
	await writeFile(watcher, moduleWatcher);
	const unreachable = await countingServer();
	const env = { DATABASE_URL: unreachable.url };
	const basic = testIo(cwd, { env });
	const custom = testIo(cwd, { env });

	const codes = [await runCli(["prepare"], basic.io), await runCli(["prepare", "--out", ".custom-monti"], custom.io)];
	const prepared = { files: Object.keys(await filesInMonti()).sort(), imports: await preparedImports(".monti") };
	const connections = unreachable.connections();
	await unreachable.close();
	const child = spawnSync(process.execPath, ["--import", watcher, binFile, "prepare"], {
		cwd,
		env: { ...childEnv(unreachable.url), MODULE_LOG: log },
		encoding: "utf8",
	});
	const loaded = existsSync(log) ? (await readFile(log, "utf8")).split("\n") : [];

	const imports = { js: ["with-screen/admin"], css: [baseCss, "with-screen/admin.css"] };
	// CLI-TLS-18.1
	expect({ codes, stderr: [basic.stderr(), custom.stderr()], connections }).toEqual({
		codes: [0, 0],
		stderr: ["", ""],
		connections: 0,
	});
	// CLI-TLS-18.2
	expect(prepared).toEqual({ files: ["admin-plugins.ts", "admin.css"], imports });
	// CLI-TLS-18.2
	expect(parseOutput(basic.stdout())).toEqual({
		outDir: path.join(cwd, ".monti"),
		plugins: ["with-screen"],
		css: ["with-screen"],
	});
	// CLI-TLS-18.3
	expect(await preparedImports(".custom-monti")).toEqual(imports);
	// CLI-TLS-18.4
	expect({ status: child.status, stderr: child.stderr }).toEqual({ status: 0, stderr: "" });
	// CLI-TLS-18.4
	expect(loaded).toContain(path.resolve(path.dirname(binFile), "../../admin/src/next/prepare.mjs"));
	// CLI-TLS-18.4
	expect(
		loaded.filter((file) =>
			/\/node_modules\/(?:next|react|react-dom)\/|\/packages\/admin\/src\/(?!next\/[\w-]+\.mjs$)/.test(file),
		),
	).toEqual([]);
}, 30_000);

it("CLI-TLS-19 `monti prepare`는 잘못된 인자를 설정 로드 전에 거절하고, 프로젝트 밖 `--out`·설정 로드 예외에서는 기존 생성 파일을 보존하며 비밀값을 노출하지 않고, 안전하지 않은 `plugin.name`을 생성 파일에 넣지 않는다", async () => {
	const password = ["super", "secret", "pw"].join("-");
	const secret = ["monti", "raw", "secret", "value"].join("-");
	const url = new URL(["postgres", "//127.0.0.1:5432/monti"].join(":"));
	url.username = "admin";
	url.password = password;
	const env = { DATABASE_URL: url.href, MONTI_SECRET: secret };
	await writeProject(cwd, { "monti.config.ts": pluginConfig(["../evil", 'foo"; exit//', "safe-plugin"]) });
	await installPlugin("safe-plugin", true);
	// 이름을 그대로 경로에 붙이면 실제로 찾아지는 자리다.
	await installPlugin("../evil", true);
	await writeOldFiles();
	const outside = await mkdtemp(path.join(tmpdir(), "monti-cli-outside-"));
	await symlink(outside, path.join(cwd, "link-out"), "dir");
	const empty = path.join(cwd, "empty");
	await mkdir(empty);
	const sibling = path.join(path.dirname(cwd), "outside");

	let loads = 0;
	const misused = [["--dry-run"], ["--out"], ["--unknown", "x"], ["extra"]].map((args) => ({
		args,
		run: testIo(cwd, { env }),
	}));
	const misusedCodes: number[] = [];
	for (const { args, run } of misused) {
		const loader = async () => {
			loads += 1;
			return { default: {} };
		};
		misusedCodes.push(await runCli(["prepare", ...args], { ...run.io, loader }));
	}
	// CLI-TLS-19.1
	expect({ codes: misusedCodes, loads, stdout: misused.map(({ run }) => run.stdout()) }).toEqual({
		codes: [2, 2, 2, 2],
		loads: 0,
		stdout: ["", "", "", ""],
	});
	// CLI-TLS-19.1
	expect(await filesInMonti()).toEqual(oldFiles);

	const failing = async () => {
		throw new Error(`연결 진단 실패: ${url.href} / 비밀값 ${secret}`);
	};
	const base = testIo(cwd).io;
	const failures = [
		{ args: ["--out", "../outside"], loader: base.loader },
		{ args: ["--out", path.join(outside, "abs")], loader: base.loader },
		{ args: ["--out", "link-out"], loader: base.loader },
		{ args: [], loader: base.loader, dir: empty },
		{ args: [], loader: failing },
	].map((run) => ({ ...run, out: testIo(run.dir ?? cwd, { env }) }));
	const failureCodes: number[] = [];
	for (const { args, loader, out } of failures) {
		failureCodes.push(await runCli(["prepare", ...args], { ...out.io, loader }));
	}
	const written = { sibling: existsSync(sibling), outside: await readdir(outside), empty: await readdir(empty) };
	await rm(outside, { recursive: true, force: true });
	const errors = failures.map(({ out }) => out.stderr());
	// CLI-TLS-19.2
	expect({ codes: failureCodes, stdout: failures.map(({ out }) => out.stdout()), written }).toEqual({
		codes: [1, 1, 1, 1, 1],
		stdout: ["", "", "", "", ""],
		written: { sibling: false, outside: [], empty: [] },
	});
	// CLI-TLS-19.2
	expect(await filesInMonti()).toEqual(oldFiles);
	// CLI-TLS-19.2
	expect(errors).toEqual([
		expect.stringContaining("outDir"),
		expect.stringContaining("outDir"),
		expect.stringContaining("심볼릭 링크"),
		expect.stringContaining("설정 파일이 없다"),
		expect.stringContaining("연결 진단 실패"),
	]);
	// CLI-TLS-19.2
	expect(errors.filter((text) => text.includes(password) || text.includes(secret))).toEqual([]);

	await runCli(["prepare"], testIo(cwd, { env }).io);
	// CLI-TLS-19.3
	expect(await preparedImports(".monti")).toEqual({
		js: ["safe-plugin/admin"],
		css: [baseCss, "safe-plugin/admin.css"],
	});
	// CLI-TLS-19.3
	expect(Object.values(await filesInMonti()).join("\n")).not.toMatch(/evil|exit\/\//);
});
