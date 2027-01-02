import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer, type Socket } from "node:net";
import { tmpdir, userInfo } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "kysely";
import { expect, it, vi } from "vitest";
import { localFiles } from "../../../../examples/blog/lib/files/storage";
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

/** 테스트 DB의 인증 설정과 무관하게 실제 PostgreSQL 연결에 비밀번호 인증 오류를 돌려준다. */
async function withPasswordRejection<T>(url: URL, run: (url: string) => Promise<T>): Promise<T> {
	const sockets = new Set<Socket>();
	// PostgreSQL v3 AuthenticationCleartextPassword와 ErrorResponse 메시지.
	const challenge = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 3]);
	const fields = Buffer.from("SFATAL\0VFATAL\0C28P01\0Mpassword authentication failed\0\0");
	const rejection = Buffer.alloc(5 + fields.length);
	rejection[0] = 0x45;
	rejection.writeInt32BE(4 + fields.length, 1);
	fields.copy(rejection, 5);
	const server = createServer((socket) => {
		sockets.add(socket);
		socket.once("close", () => sockets.delete(socket));
		socket.on("error", () => socket.destroy());
		let buffered = Buffer.alloc(0);
		let startup = true;
		socket.on("data", (part) => {
			buffered = Buffer.concat([buffered, part]);
			const offset = startup ? 0 : 1;
			if (buffered.length < offset + 4) return;
			const length = buffered.readInt32BE(offset);
			if (length < (startup ? 8 : 5) || length > 10_000) return socket.destroy();
			if (buffered.length < offset + length) return;
			if (startup && buffered.readInt32BE(4) === 196608) {
				startup = false;
				buffered = buffered.subarray(length);
				socket.write(challenge);
			} else if (!startup && buffered[0] === 0x70) {
				buffered.fill(0);
				buffered = Buffer.alloc(0);
				socket.end(rejection);
			} else {
				socket.destroy();
			}
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	try {
		const address = server.address();
		if (address === null || typeof address === "string") throw new Error("인증 테스트 포트를 열지 못했다");
		url.hostname = "127.0.0.1";
		url.port = String(address.port);
		url.searchParams.set("sslmode", "disable");
		return await run(url.href);
	} finally {
		for (const socket of sockets) socket.destroy();
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
}

it("CLI-EX-1 개발 DB를 준비하지 못하면 실행 방법을 알려 주고 시작하지 않는다", async () => {
	const testDb = await createTestDatabase();
	const dir = await mkdtemp(path.join(path.dirname(example), ".startup-test-"));
	const rolePrefix = `monti_example_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
	const safeRole = `${rolePrefix}_login`;
	const unsafeRole = `${rolePrefix};echo injected`;
	const deniedRole = `${rolePrefix}_denied`;
	const roles: string[] = [];
	const password = `fixture-${randomUUID()}`;
	const wrongPassword = `wrong-${randomUUID()}`;
	try {
		await copyExample(dir);
		const base = new URL(testDb.url);
		base.hostname ||= "localhost";
		base.username ||= userInfo().username;
		base.search = "";
		if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
			throw new Error("CLI-EX-1에는 로컬 테스트 PostgreSQL이 필요하다");
		const existing = await sql<{ datname: string }>`select datname from pg_database`.execute(testDb.db);
		const knownName = ["monti_blog_dev", "monti_blog"].find(
			(name) => !existing.rows.some(({ datname }) => datname === name),
		);
		if (!knownName) throw new Error("테스트용 PostgreSQL에 예제 기본 DB가 하나 이상 없어야 한다");
		for (const name of [safeRole, unsafeRole]) {
			await sql`create role ${sql.id(name)} login password ${sql.lit(password)}`.execute(testDb.db);
			roles.push(name);
		}
		await sql`create role ${sql.id(deniedRole)} nologin password ${sql.lit(password)}`.execute(testDb.db);
		roles.push(deniedRole);
		function address(user = safeRole, dbName = testDb.name) {
			const url = new URL(base);
			url.username = user;
			url.password = password;
			url.pathname = `/${dbName}`;
			return url;
		}
		const known = address(safeRole, knownName);
		const unsafe = address(unsafeRole, knownName);
		const unknown = address(safeRole, `${testDb.name}_missing`);
		const refused = address();
		refused.hostname = "127.0.0.1";
		refused.port = String(await closedPort());
		const denied = address(deniedRole);
		const wrong = address();
		wrong.password = wrongPassword;
		const secret = "test-monti-secret-not-for-display";
		const results = [];
		for (const url of [known.href, unsafe.href, unknown.href, refused.href, denied.href]) {
			results.push(await failedDev(dir, url, secret));
		}
		results.push(await withPasswordRejection(wrong, (url) => failedDev(dir, url, secret)));
		results.push(await failedDev(dir, "", secret));
		const diagnostics = results.map(({ stderr }) => stderr.split("\n").filter((line) => line.startsWith("Monti: ")));
		const host = known.hostname === "[::1]" ? "::1" : known.hostname;
		// CLI-EX-1.1
		expect(results.map(({ code, timedOut }) => ({ code, timedOut }))).toEqual(
			Array(7).fill({ code: 1, timedOut: false }),
		);
		// CLI-EX-1.2
		expect(diagnostics).toEqual([
			[
				`Monti: DB가 없다. createdb -h ${host}${known.port ? ` -p ${known.port}` : ""} -U ${safeRole} ${knownName} 또는 DATABASE_URL을 확인한다.`,
			],
			["Monti: DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다."],
			["Monti: DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다."],
			["Monti: DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다."],
			["Monti: PostgreSQL에 로그인할 수 없다. 역할과 DATABASE_URL을 확인한다."],
			["Monti: PostgreSQL 인증에 실패했다. 사용자·비밀번호와 DATABASE_URL을 확인한다."],
			["Monti: DATABASE_URL이 없다. .env.local에 PostgreSQL 주소를 적는다."],
		]);
		// CLI-EX-1.3
		expect(
			results.some(({ stderr, stdout }) =>
				[stderr, stdout].some(
					(text) =>
						[password, wrongPassword, secret, unsafeRole, unsafe.username].some((value) => text.includes(value)) ||
						/An error occurred while loading instrumentation hook|\n\s+at /.test(text),
				),
			),
		).toBe(false);
	} finally {
		try {
			for (const role of roles.reverse()) await sql`drop role ${sql.id(role)}`.execute(testDb.db);
		} finally {
			await rm(dir, { recursive: true, force: true });
			await testDb.drop();
		}
	}
}, 450_000);

it("CLI-EX-2 예제 저장소는 지원하지 않는 파일의 거절 이유와 크기 범위를 돌려준다", async () => {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-example-upload-"));
	vi.stubEnv("MONTI_FILES", dir);
	vi.stubEnv("MONTI_SECRET", "synthetic-example-upload-secret-32-bytes");
	try {
		const invalid = [
			{ mime: "image/heic", size: 1 },
			{ mime: "image/svg+xml", size: 1 },
			{ mime: "image/png", size: 0 },
			{ mime: "image/png", size: 10 * 1024 * 1024 + 1 },
		];
		const failures = await Promise.all(
			invalid.map((info) =>
				localFiles.ticket(randomUUID(), info).then(
					() => null,
					(error: { code?: string; details?: unknown }) => ({ code: error.code, details: error.details }),
				),
			),
		);
		// CLI-EX-2.1
		expect([failures, await readdir(dir)]).toEqual([
			[
				...Array(2).fill({ code: "BAD_REQUEST", details: { reason: "upload_mime_not_allowed" } }),
				...Array(2).fill({
					code: "BAD_REQUEST",
					details: { reason: "upload_size_out_of_range", min_bytes: 1, max_bytes: 10485760 },
				}),
			],
			[],
		]);
		const key = randomUUID();
		const ticket = await localFiles.ticket(key, { mime: "image/png", size: 10 * 1024 * 1024 });
		// CLI-EX-2.2
		expect([ticket.url.startsWith(`/media/${key}?`), ticket.headers, (await readdir(dir)).sort()]).toEqual([
			true,
			{ "content-type": "image/png" },
			[`${key}.ticket`, `${key}.type`],
		]);
	} finally {
		vi.unstubAllEnvs();
		await rm(dir, { recursive: true, force: true });
	}
});
