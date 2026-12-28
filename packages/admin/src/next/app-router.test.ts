import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { screenModeScript } from "../screen-mode.ts";

// 라우트 우선순위는 Next.js가 정하므로 흉내 내지 않고, 설치된 Next.js의 개발 서버에 작은 앱을 띄워 직접 요청한다.

const packageRoot = fileURLToPath(new URL("../..", import.meta.url));
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

const FILES = {
	"package.json": `{ "private": true, "type": "module" }`,
	"next.config.mjs": `export default {
	transpilePackages: ["@monti-cms/admin", "@monti-cms/core", "@monti-cms/http", "@monti-cms/render", "@monti-cms/ui"],
	turbopack: { root: ${JSON.stringify(path.resolve(packageRoot, "../.."))} },
};`,
	"app/admin/layout.js": `export default ({ children }) => <html lang="ko"><body>{children}</body></html>;`,
	"app/admin/[[...path]]/page.js": `import { AdminPage } from "@monti-cms/admin/next";
export default () => <AdminPage baseUrl="/admin/api" basePath="/admin" />;`,
	"app/admin/api/[...path]/route.js": `import { adminRoute } from "@monti-cms/admin/next";
const monti = {
	session: { get: async () => ({ admin: null }) },
	spec: () => [{ name: "session.get", kind: "read", sensitive: true, input: { type: "object", properties: {} } }],
};
export const { GET, POST, PATCH, DELETE } = adminRoute(monti, { basePath: "/admin/api" });`,
};

let dir: string | undefined;
let server: ChildProcess | undefined;
let origin: string;

/** 개발 서버가 뜨며 적는 주소. 뜨지 못하고 끝나면 그때까지의 출력을 싣고 실패한다. */
function originOf(child: ChildProcess): Promise<string> {
	return new Promise((resolve, reject) => {
		let output = "";
		const read = (chunk: Buffer) => {
			output += chunk;
			const [address] = output.match(/http:\/\/127\.0\.0\.1:\d+/) ?? [];
			if (address !== undefined && output.includes("Ready")) resolve(address);
		};
		child.stdout?.on("data", read);
		child.stderr?.on("data", read);
		child.once("error", reject);
		child.once("exit", () => reject(new Error(`Next.js가 뜨지 못했다: ${output}`)));
	});
}

/** 서버를 끝낸다. 스스로 끝나지 않으면 강제로 끝내고, 그래도 끝났다는 소식이 없으면 더 기다리지 않는다. */
async function stop(child: ChildProcess): Promise<void> {
	// 시작하지 못했거나 이미 끝났다.
	if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
	const exited = new Promise((resolve) => child.once("exit", resolve));
	for (const signal of ["SIGTERM", "SIGKILL"] as const) {
		child.kill(signal);
		if (await Promise.race([exited.then(() => true), sleep(5_000, false)])) return;
	}
}

beforeAll(async () => {
	const parent = path.join(packageRoot, ".vitest");
	mkdirSync(parent, { recursive: true });
	dir = mkdtempSync(path.join(parent, "app-router-"));
	for (const [name, content] of Object.entries(FILES)) {
		mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
		writeFileSync(path.join(dir, name), content);
	}
	server = spawn(process.execPath, [nextBin, "dev", dir, "--hostname", "127.0.0.1", "--port", "0"], {
		env: { ...process.env, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1" },
		stdio: ["ignore", "pipe", "pipe"],
	});
	origin = await originOf(server);
}, 60_000);

afterAll(async () => {
	try {
		if (server !== undefined) await stop(server);
	} finally {
		if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
	}
}, 15_000);

describe("관리자 페이지와 API의 라우트 매칭", () => {
	it("ADM-NXT-72 Next.js App Router에서 app/admin/[[...path]]/page.tsx와 app/admin/api/[...path]/route.ts를 함께 두면 화면 URL 직접 요청은 관리자 페이지로, /admin/api/session은 API 핸들러로 매칭된다", async () => {
		for (const address of ["/admin", "/admin/media"]) {
			const response = await fetch(`${origin}${address}`, { redirect: "manual" });
			const html = await response.text();
			// ADM-NXT-72.1
			expect({
				status: response.status,
				type: response.headers.get("content-type"),
				robots: html.includes('<meta name="robots" content="noindex, nofollow"/>'),
				script: html.includes(`<script>${screenModeScript()}</script>`),
			}).toEqual({ status: 200, type: expect.stringContaining("text/html"), robots: true, script: true });
		}
		const session = await fetch(`${origin}/admin/api/session`);
		// ADM-NXT-72.2
		expect([session.status, session.headers.get("content-type"), await session.json()]).toEqual([
			200,
			expect.stringContaining("application/json"),
			{ admin: null },
		]);
	}, 60_000);
});
