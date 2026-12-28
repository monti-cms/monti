import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { screenModeScript } from "../screen-mode.ts";
import { type NextServer, startNextDev } from "./__test__/next-server.ts";
import { writeFiles } from "./__test__/plugin-project.ts";

// 라우트 우선순위는 Next.js가 정하므로 흉내 내지 않고, 설치된 Next.js의 개발 서버에 작은 앱을 띄워 직접 요청한다.

const packageRoot = fileURLToPath(new URL("../..", import.meta.url));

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
let server: NextServer | undefined;

beforeAll(async () => {
	const parent = path.join(packageRoot, ".vitest");
	mkdirSync(parent, { recursive: true });
	dir = mkdtempSync(path.join(parent, "app-router-"));
	writeFiles(dir, FILES);
	server = await startNextDev(dir);
}, 60_000);

afterAll(async () => {
	try {
		await server?.stop();
	} finally {
		if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
	}
}, 15_000);

describe("관리자 페이지와 API의 라우트 매칭", () => {
	it("ADM-NXT-72 Next.js App Router에서 app/admin/[[...path]]/page.tsx와 app/admin/api/[...path]/route.ts를 함께 두면 화면 URL 직접 요청은 관리자 페이지로, /admin/api/session은 API 핸들러로 매칭된다", async () => {
		for (const address of ["/admin", "/admin/media"]) {
			const response = await fetch(`${server?.origin}${address}`, { redirect: "manual" });
			const html = await response.text();
			// ADM-NXT-72.1
			expect({
				status: response.status,
				type: response.headers.get("content-type"),
				robots: html.includes('<meta name="robots" content="noindex, nofollow"/>'),
				script: html.includes(`<script>${screenModeScript()}</script>`),
			}).toEqual({ status: 200, type: expect.stringContaining("text/html"), robots: true, script: true });
		}
		const session = await fetch(`${server?.origin}/admin/api/session`);
		// ADM-NXT-72.2
		expect([session.status, session.headers.get("content-type"), await session.json()]).toEqual([
			200,
			expect.stringContaining("application/json"),
			{ admin: null },
		]);
	}, 60_000);
});
