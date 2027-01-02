import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type Browser, chromium, type Locator, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startNextDev } from "./__test__/next-server.ts";
import { configText, writeFiles } from "./__test__/plugin-project.ts";

// 별칭과 스타일은 묶음 도구가 잇고 브라우저가 계산하므로, 설치된 Next.js로 작은 사이트를 띄워 실제 브라우저로 본다.

const packageRoot = fileURLToPath(new URL("../..", import.meta.url));
const blocksRoot = path.join(packageRoot, "../blocks");

/** 플러그인만 쓰는 스타일. Tailwind가 이 파일이나 앱에서 찾아내지 못하게, 완성된 클래스 이름은 어디에도 적지 않는다. */
const COLOR = [12, 34, 56];
const utility = `bg-[rgb(${COLOR.join(",")})]`;

/** 사이트의 파일. */
const SITE = {
	"package.json": `{ "private": true, "type": "module" }`,
	"next.config.mjs": `import { withMonti } from "@monti-cms/admin/next/config";
export default withMonti();`,
	"postcss.config.mjs": `export default { plugins: { "@tailwindcss/postcss": {} } };`,
	"monti.config.ts": configText(["side-plugin"]),
	"app/admin/layout.js": `import "@monti-cms/admin/styles.css";
export default ({ children }) => <html lang="ko" suppressHydrationWarning><body>{children}</body></html>;`,
	"app/admin/[[...path]]/page.js": `import { AdminPage } from "@monti-cms/admin/next";
export default () => <AdminPage />;`,
	"app/api/[...path]/route.js": `const answers = {
	session: { admin: { id: "admin-1", email: "admin@example.com" } },
	schema: { locales: ["ko"], collections: { posts: { label: "글", fields: { title: { type: "text" } } } } },
	config: { name: "시험 사이트" },
	entries: { items: [], total: 0 },
};
export async function GET(_request, { params }) {
	const { path } = await params;
	return Response.json(answers[path[0]] ?? []);
}`,
};

/** 설치된 플러그인: 배포된 Monti 패키지처럼 TypeScript 소스 그대로다. */
const PLUGIN = {
	"package.json": JSON.stringify({
		name: "side-plugin",
		type: "module",
		exports: { "./admin": "./admin.tsx", "./admin.css": "./admin.css" },
	}),
	"admin.css": `@source ".";`,
	"admin.tsx": `import type { AdminPlugin } from "@monti-cms/admin";
const Page = () => <p className="${utility}">플러그인이 그린 문장</p>;
const plugin: AdminPlugin = { name: "side", pages: [{ id: "home", label: "곁 화면", Component: Page }] };
export default plugin;`,
};

const POST_ID = "00000001-0000-4000-8000-000000000001";
/** 표기를 풀지 않은 코드. 툴팁은 다음 줄의 `name`에 걸린다. */
const FENCE = '// @char tooltip {6-10} text="설명"\nconst name = 1;';
/** 맞춤 블록 · 마크와 코드가 든 글 하나. `linked`는 첫 문단에 든 글자들이다. */
const postWith = (linked: readonly object[]) => ({
	id: POST_ID,
	collection: "posts",
	locale: "ko",
	source_locale: "ko",
	folder_id: null,
	slug: "custom",
	published_at: null,
	published_updated_at: null,
	version: "v1:1:1",
	published_version: null,
	created_at: "2026-12-01T00:00:00.000Z",
	updated_at: "2026-12-01T00:00:00.000Z",
	locales: { ko: "draft" },
	fields: { title: "맞춤 글" },
	body: {
		blocks: [
			{ id: "p-2", type: "paragraph", content: [{ type: "text", text: "이을 " }, ...linked] },
			{
				id: "callout-1",
				type: "callout",
				children: [
					{
						id: "p-1",
						type: "paragraph",
						content: [{ type: "text", text: "알림 글", marks: [{ type: "color", color: "red" }] }],
					},
				],
			},
			{ id: "code-1", type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: FENCE }] },
		],
	},
});

/** `@monti-cms/blocks`를 이은 사이트에 `post`를 두는 파일. 저장하면 진짜 서버의 검증을 거친다. */
const siteOf = (post: object) => ({
	"monti.config.ts": `import { blocks, marks } from "@monti-cms/blocks";
export default { name: "시험 사이트", blocks, marks };`,
	"monti.blocks.tsx": `import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";`,
	"app/api/schema/route.js": `const posts = { label: "글", body: true, fields: { title: { type: "text" } } };
export const GET = () => Response.json({ locales: ["ko"], collections: { posts } });`,
	"app/api/entries/[id]/route.js": `import { validateDoc } from "@monti-cms/core";
import config from "../../../../monti.config";
let post = ${JSON.stringify(post)};
export const GET = () => Response.json(post);
export async function PATCH(request) {
	const { body } = await request.json();
	const issues = validateDoc(body, config);
	if (issues.length > 0) return Response.json({ issues }, { status: 422 });
	post = { ...post, body, updated_at: new Date().toISOString() };
	return Response.json(post);
}`,
});

/** 두 줄만 이은 기본 구성. 글에는 끊긴 코드 연결이 있다. */
const BASIC_SITE = siteOf(
	postWith([{ type: "text", text: "끊긴 글", marks: [{ type: "codeRef", block: "none", anchor: "c1" }] }]),
);

/** 코드 마크를 뺀 마크만 두 파일에 등록한 구성. */
const PARTIAL_SITE = {
	...siteOf(postWith([])),
	"monti.config.ts": `import { blocks, color, tooltip } from "@monti-cms/blocks";
export default { name: "시험 사이트", blocks, marks: [tooltip, color] };`,
	"monti.blocks.tsx": `import "@monti-cms/blocks/styles.css";
import { color, tooltip } from "@monti-cms/blocks";
export * from "@monti-cms/blocks/admin";
export const marks = [tooltip, color];`,
};

let parent: string;
let modules: string;
let browser: Browser;

/** 시험과 데모가 아닌 파일인지. */
const isShipped = (source: string) => !/\.(?:test|stories)\.tsx?$|__test__$/.test(source);

/** 새 사이트의 폴더. */
function makeSite(name: string): string {
	const dir = path.join(parent, name);
	writeFiles(dir, SITE);
	return dir;
}

/** 사이트를 띄워 글을 열고 `edit`으로 코드 블록을 고친 뒤 저장한다. 고치기 전의 본문 화면과, 서버의 답과 저장된 코드 블록을 돌려준다. */
async function editCode(dir: string, edit: (page: Page, code: Locator) => Promise<void>) {
	const server = await startNextDev(dir);
	try {
		const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
		page.setDefaultTimeout(90_000);
		await page.goto(`${server.origin}/admin/c/posts/${POST_ID}`);
		const body = page.getByRole("textbox", { name: "본문", exact: true });
		const code = body.locator('[data-block-id="code-1"]');
		await code.locator("[data-token]").first().waitFor();
		page.setDefaultTimeout(15_000);
		const drawn = {
			callout: await body.locator('[data-block-id="callout-1"]').getByRole("button", { name: "경고" }).count(),
			color: await body.locator('.monti-block-color[data-color="red"]').textContent(),
			code: await code.locator('[data-slot="code-editor-frame"]').count(),
		};
		await edit(page, code);
		const answer = page.waitForResponse((response) => response.request().method() === "PATCH");
		await page.getByRole("button", { name: "저장", exact: true }).click();
		const response = await answer;
		const { body: saved } = await response.json();
		return { drawn, status: response.status(), saved: saved?.blocks.find(({ id }: { id: string }) => id === "code-1") };
	} finally {
		await server.stop();
	}
}

/** 사이트를 띄우고 관리자에서 플러그인 화면을 열어, 만들어진 파일과 화면에 보이는 것을 모은다. */
async function openPlugin(dir: string, flags: readonly string[]) {
	const server = await startNextDev(dir, flags);
	try {
		const page = await browser.newPage();
		// 첫 요청에서 관리자 전체를 묶으므로 느린 기계에서는 기본값(30초)을 넘길 수 있다.
		page.setDefaultTimeout(90_000);
		await page.goto(`${server.origin}/admin`);
		await page.getByRole("button", { name: "곁 화면" }).click();
		const text = page.getByText("플러그인이 그린 문장");
		await text.waitFor();
		const color = await text.evaluate((element) => getComputedStyle(element).backgroundColor);
		const made = ["admin-plugins.ts", "admin.css"].filter((name) => existsSync(path.join(dir, ".monti", name)));
		return { made, path: new URL(page.url()).pathname, color };
	} finally {
		await server.stop();
	}
}

beforeAll(async () => {
	const root = path.join(packageRoot, ".vitest");
	mkdirSync(root, { recursive: true });
	parent = mkdtempSync(path.join(root, "plugin-app-"));
	// 사이트의 윗폴더에 설치한다. Tailwind는 사이트의 폴더를 스스로 훑으므로, 그 안에 두면 `./admin.css`를 잇지 않아도 플러그인의 클래스를 찾아낸다.
	modules = path.join(parent, "node_modules");
	writeFiles(path.join(modules, "side-plugin"), PLUGIN);
	// 링크가 아니라, 시험과 데모를 뺀 이 패키지의 복사본이다.
	const copy = path.join(modules, "@monti-cms/admin");
	mkdirSync(copy, { recursive: true });
	cpSync(path.join(packageRoot, "package.json"), path.join(copy, "package.json"));
	cpSync(path.join(packageRoot, "src"), path.join(copy, "src"), {
		recursive: true,
		filter: isShipped,
	});
	const blocks = path.join(modules, "@monti-cms/blocks");
	mkdirSync(blocks);
	cpSync(path.join(blocksRoot, "package.json"), path.join(blocks, "package.json"));
	cpSync(path.join(blocksRoot, "src"), path.join(blocks, "src"), { recursive: true, filter: isShipped });
	for (const name of ["katex", "mermaid", "shiki"])
		symlinkSync(path.join(blocksRoot, "node_modules", name), path.join(modules, name));
	browser = await chromium.launch();
}, 60_000);

afterAll(async () => {
	try {
		await browser?.close();
	} finally {
		rmSync(parent, { recursive: true, force: true });
	}
}, 30_000);

describe("맞춤 블록 자동 연결: 실제 Next.js 사이트", () => {
	it("ADM-NXT-78 실제 Next.js 앱에서 monti.blocks.tsx와 <AdminPage />만 두면 기본 2줄 연결로 코드 블록 편집기·코드 마크·코드 링크 진단이 모두 동작하고, 코드 마크를 제외한 부분 구성에서도 원시 펜스 저장이 안전하게 통과한다", async () => {
		const basic = makeSite("blocks");
		writeFiles(basic, BASIC_SITE);
		const seen: (string | null)[] = [];
		const bold = await editCode(basic, async (page, code) => {
			await page.getByRole("button", { name: /^확인할 일/ }).click();
			seen.push(await page.getByRole("region", { name: "확인할 일" }).getByText("끊긴 코드 연결").textContent());
			await page
				.locator('[data-block-id="p-2"]')
				.getByText("이을")
				.dblclick({ position: { x: 8, y: 8 } });
			await page.getByRole("button", { name: "코드 연결", exact: true }).click();
			seen.push(await page.locator('[data-slot="mode-bar"] [role="status"]').textContent());
			await page.locator('[data-slot="mode-bar"]').getByRole("button", { name: /^취소/ }).click();
			await code.getByText("const", { exact: true }).dblclick();
			await page.getByRole("button", { name: "굵게", exact: true }).click();
		});
		// ADM-NXT-78.1
		expect(seen).toEqual(["끊긴 코드 연결", "연결할 코드 줄을 선택하세요"]);
		// ADM-NXT-78.1
		expect(bold).toEqual({
			drawn: { callout: 1, color: "알림 글", code: 1 },
			status: 200,
			saved: {
				id: "code-1",
				type: "codeBlock",
				attrs: { language: "ts" },
				content: [
					{ type: "text", text: "const", marks: [{ type: "bold" }] },
					{ type: "text", text: " " },
					{ type: "text", text: "name", marks: [{ type: "codeTip", text: "설명" }] },
					{ type: "text", text: " = 1;" },
				],
			},
		});

		const partial = makeSite("partial-marks");
		writeFiles(partial, PARTIAL_SITE);
		const highlighted = await editCode(partial, async (page, code) => {
			await code.getByText("const", { exact: true }).click();
			await page.getByRole("button", { name: "줄 효과", exact: true }).click();
			await page.getByRole("checkbox", { name: "강조" }).click();
		});
		// ADM-NXT-78.2
		expect(highlighted).toEqual({
			drawn: { callout: 1, color: "알림 글", code: 1 },
			status: 200,
			saved: {
				id: "code-1",
				type: "codeBlock",
				attrs: { language: "ts", lines: [{ name: "highlight", start: 0, end: 1 }] },
				content: [{ type: "text", text: "const name = 1;" }],
			},
		});
	}, 240_000);
});

describe("플러그인 자동 연결: 실제 Next.js 사이트", () => {
	it("ADM-NXT-76 실제 Next.js App Router 앱에서 @monti-cms/admin/next/config의 withMonti와 <AdminPage />만 연결하면 Turbopack과 --webpack 모두에서 수동 래퍼·수동 CSS·수동 transpilePackages 없이 플러그인 UI와 스타일이 렌더링되고, 배포 node_modules에서도 Node가 설정 진입점을 직접 로드한다", async () => {
		const shown = {
			made: ["admin-plugins.ts", "admin.css"],
			path: "/admin/p/side/home",
			color: `rgb(${COLOR.join(", ")})`,
		};
		// ADM-NXT-76.1
		expect(await openPlugin(makeSite("turbopack"), [])).toEqual(shown);
		// ADM-NXT-76.2
		expect(await openPlugin(makeSite("webpack"), ["--webpack"])).toEqual(shown);

		const dir = makeSite("published");
		const log = path.join(dir, "modules.log");
		writeFiles(dir, {
			"watcher.mjs": `import { appendFileSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({ load(url, context, next) { appendFileSync(${JSON.stringify(log)}, url + "\\n"); return next(url, context); } });`,
			"entry.mjs": `const entry = await import("@monti-cms/admin/next/config");
console.log(JSON.stringify([typeof entry.withMonti, typeof entry.prepareAdminPlugins]));`,
		});
		const child = spawnSync(process.execPath, ["--import", "./watcher.mjs", "entry.mjs"], {
			cwd: dir,
			encoding: "utf8",
		});
		const loaded = readFileSync(log, "utf8").split("\n");
		const source = pathToFileURL(path.join(modules, "@monti-cms/admin/src/")).href;
		// ADM-NXT-76.3
		expect({ status: child.status, stdout: child.stdout, stderr: child.stderr }).toEqual({
			status: 0,
			stdout: '["function","function"]\n',
			stderr: "",
		});
		// ADM-NXT-76.3
		expect(loaded).toContain(`${source}next/config.mjs`);
		// ADM-NXT-76.3
		expect(
			loaded.filter(
				(url) =>
					/\/node_modules\/(?:next|react|react-dom)\//.test(url) ||
					(url.startsWith(source) && !/^next\/[\w-]+\.mjs$/.test(url.slice(source.length))),
			),
		).toEqual([]);
	}, 240_000);
});
