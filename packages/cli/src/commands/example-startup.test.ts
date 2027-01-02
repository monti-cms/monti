import { spawn } from "node:child_process";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { userInfo } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "kysely";
import { expect, it } from "vitest";
import { createTestDatabase } from "../__test__/database";

const example = fileURLToPath(new URL("../../../../examples/blog/", import.meta.url));

/** 실제 예제를 복사해 생성되는 .next와 .monti 파일이 원본이나 개발 서버에 영향을 주지 않게 한다. */
async function copyExample(dir: string): Promise<void> {
	const omitted = new Set(["node_modules", ".next", ".monti", "next-env.d.ts"]);
	await cp(example, dir, {
		recursive: true,
		filter: (file) => {
			const name = path.basename(file);
			return !omitted.has(name) && !name.startsWith(".env") && !name.endsWith(".tsbuildinfo");
		},
	});
	await symlink(path.join(example, "node_modules"), path.join(dir, "node_modules"), "junction");
}

/** pnpm dev가 실행하는 실제 Next 진입점. 타임아웃 때도 자식 워커를 함께 정리한다. */
async function failedDev(dir: string, databaseUrl: string, secret: string) {
	const next = createRequire(path.join(example, "package.json")).resolve("next/dist/bin/next");
	const child = spawn(process.execPath, [next, "dev", "--hostname", "127.0.0.1", "--port", "0"], {
		cwd: dir,
		env: {
			...process.env,
			NODE_ENV: "development",
			NEXT_TELEMETRY_DISABLED: "1",
			DATABASE_URL: databaseUrl,
			MONTI_SECRET: secret,
		},
		stdio: ["ignore", "pipe", "pipe"],
		detached: process.platform !== "win32",
	});
	let stderr = "";
	let stdout = "";
	child.stderr.on("data", (part: Buffer) => {
		stderr += part;
	});
	child.stdout.on("data", (part: Buffer) => {
		stdout += part;
	});
	let timedOut = false;
	function killGroup() {
		if (child.pid === undefined) return;
		try {
			if (process.platform === "win32") child.kill("SIGKILL");
			else process.kill(-child.pid, "SIGKILL");
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
		}
	}
	const timer = setTimeout(() => {
		timedOut = true;
		killGroup();
	}, 60_000);
	try {
		const code = await new Promise<number | null>((resolve, reject) => {
			child.once("error", reject);
			child.once("close", resolve);
		});
		// 타임아웃과 시그널 종료는 진짜 DB 진단을 통한 실패 종료가 아니다.
		return { code, stderr, stdout, timedOut };
	} finally {
		clearTimeout(timer);
		if (child.exitCode === null && child.signalCode === null) killGroup();
	}
}

/** OS가 준 실제 비어 있는 포트. 서버를 닫으므로 접속 시 ECONNREFUSED가 된다. */
async function closedPort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	if (address === null || typeof address === "string") throw new Error("테스트 포트를 열지 못했다");
	await new Promise<void>((resolve) => server.close(() => resolve()));
	return address.port;
}

it("CLI-EX-1 개발 DB를 준비하지 못하면 실행 방법을 알려 주고 시작하지 않는다", async () => {
	const testDb = await createTestDatabase();
	const dir = await mkdtemp(path.join(path.dirname(example), ".startup-test-"));
	try {
		await copyExample(dir);
		const base = new URL(testDb.url);
		base.hostname ||= "localhost";
		base.username ||= userInfo().username;
		base.password ||= "fake-example-password";
		const existing = await sql<{ datname: string }>`select datname from pg_database`.execute(testDb.db);
		const knownName = ["monti_blog_dev", "monti_blog"].find(
			(name) => !existing.rows.some(({ datname }) => datname === name),
		);
		if (!knownName) throw new Error("테스트용 PostgreSQL에 예제 기본 DB가 하나 이상 없어야 한다");
		const known = new URL(base);
		known.pathname = `/${knownName}`;
		const unknown = new URL(base);
		unknown.pathname += "_missing";
		const refused = new URL(base);
		refused.hostname = "127.0.0.1";
		refused.port = String(await closedPort());
		const secret = "test-monti-secret-not-for-display";
		const results = [];
		for (const url of [known, unknown, refused]) results.push(await failedDev(dir, url.href, secret));
		const diagnostics = results.map(({ stderr }) => stderr.split("\n").filter((line) => line.startsWith("Monti: ")));
		// CLI-EX-1.1
		expect(results.map(({ code, timedOut }) => ({ code, timedOut }))).toEqual(
			Array(3).fill({ code: 1, timedOut: false }),
		);
		// CLI-EX-1.2
		expect(diagnostics).toEqual([
			[
				`Monti: DB가 없다. createdb -h ${known.hostname}${known.port ? ` -p ${known.port}` : ""} ${knownName} 또는 DATABASE_URL을 확인한다.`,
			],
			["Monti: DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다."],
			["Monti: DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다."],
		]);
		// CLI-EX-1.3
		expect(
			results.some(({ stderr, stdout }) =>
				[stderr, stdout].some(
					(text) =>
						text.includes(base.password) ||
						text.includes(secret) ||
						/An error occurred while loading instrumentation hook|\n\s+at /.test(text),
				),
			),
		).toBe(false);
	} finally {
		await rm(dir, { recursive: true, force: true });
		await testDb.drop();
	}
}, 200_000);
