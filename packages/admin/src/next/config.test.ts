import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { configText, importsOf, installPlugin, makeProject, textOf, writeFiles } from "./__test__/plugin-project.ts";
import { prepareAdminPlugins, withMonti } from "./config.mjs";

const BASE_CSS = "@monti-cms/admin/base.css";
const BOTH = { "./admin": "./admin.js", "./admin.css": "./admin.css" };

let cwd: string;
let outside: string;

beforeEach(() => {
	cwd = makeProject();
	outside = makeProject();
});

afterEach(() => {
	for (const dir of [cwd, outside]) rmSync(dir, { recursive: true, force: true });
});

/** `body`를 돌리는 별도 Node 프로세스의 종료 코드. `prepareAdminPlugins`를 미리 가져와 둔다. */
function exitCodeOf(body: string): Promise<number | null> {
	const entry = new URL("./config.mjs", import.meta.url).href;
	const script = `import { prepareAdminPlugins } from ${JSON.stringify(entry)};\n${body}`;
	const child = spawn(process.execPath, ["--input-type=module", "--eval", script], { cwd, stdio: "inherit" });
	return new Promise((resolve, reject) => {
		child.once("error", reject);
		child.once("exit", resolve);
	});
}

describe("플러그인 자동 연결 핵심 요구사항", () => {
	it("ADM-NXT-73 prepareAdminPlugins는 monti.config.ts의 plugins에서 실제로 해석되는 ./admin·./admin.css만 등록 순서대로 찾아 .monti/admin-plugins.ts와 .monti/admin.css를 생성하고, 플러그인이 제거되면 생성 파일에서도 제거한다", async () => {
		installPlugin(cwd, "@site/full", BOTH);
		installPlugin(cwd, "esm-only", { ".": "./index.js", "./admin": { import: "./admin.js" } });
		installPlugin(cwd, "server-only", { ".": "./index.js" });
		installPlugin(cwd, "blocked", { ".": "./index.js", "./admin": null });
		installPlugin(cwd, "blocked-condition", {
			"./admin": { import: null, default: "./admin.js" },
			"./admin.css": { style: null, default: "./admin.css" },
		});
		installPlugin(cwd, "require-only", {
			"./admin": { require: "./admin.js" },
			"./admin.css": { require: "./admin.css" },
		});
		installPlugin(cwd, "conditional", { "./admin": { import: "./admin.js" }, "./admin.css": { style: "./admin.css" } });
		const rest = ["esm-only", "server-only", "blocked", "blocked-condition", "require-only"];
		const outDir = path.join(cwd, ".monti");

		writeFiles(cwd, { "monti.config.ts": configText(["@site/full", ...rest, "@site/full", "conditional"]) });
		await prepareAdminPlugins({ cwd });
		const first = importsOf(outDir);
		const file = path.join(outDir, "admin-plugins.ts");
		const generated = existsSync(file) ? await import(file) : {};
		writeFiles(cwd, { "monti.config.ts": configText(rest) });
		await prepareAdminPlugins({ cwd });
		const second = importsOf(outDir);

		const mounted = [{ name: "@site/full" }, { name: "esm-only" }, { name: "conditional" }];
		// ADM-NXT-73.1
		expect({ js: first.js, named: generated.adminPlugins, fallback: generated.default }).toEqual({
			js: ["@site/full/admin", "esm-only/admin", "conditional/admin"],
			named: mounted,
			fallback: mounted,
		});
		// ADM-NXT-73.2
		expect(first.css).toEqual([BASE_CSS, "@site/full/admin.css", "conditional/admin.css"]);
		// ADM-NXT-73.3
		expect(second).toEqual({ js: ["esm-only/admin"], css: [BASE_CSS] });
	});

	it("ADM-NXT-74 withMonti는 객체·동기 함수·비동기 함수 NextConfig를 보존한 채 .monti 파일을 준비하고 예약 별칭·webpack alias·transpilePackages(serverExternalPackages 제외)를 병합한다", async () => {
		installPlugin(cwd, "pkg-a", BOTH);
		installPlugin(cwd, "pkg-b", BOTH);
		writeFiles(cwd, { "monti.config.ts": configText(["pkg-a", "pkg-b"]) });
		const outDir = path.join(cwd, ".monti");
		const order: string[] = [];
		const full: NextConfig = {
			turbopack: { resolveAlias: { "user-alias": "./user.ts", "@monti-cms/admin/plugins": "./mine.ts" } },
			transpilePackages: ["user-package", "pkg-b"],
			serverExternalPackages: ["pkg-a"],
			webpack: (config) => {
				order.push(...Object.keys(config.resolve.alias));
				config.resolve.alias["from-hook"] = "/from-hook.ts";
				return config;
			},
		};
		const forms = [
			{ poweredByHeader: false },
			(phase: string): NextConfig => ({ env: { phase } }),
			async (phase: string): Promise<NextConfig> => ({ ...full, env: { phase } }),
		];

		const phase = "phase-development-server";
		const results: { config: NextConfig; made: string[] }[] = [];
		for (const form of forms) {
			rmSync(outDir, { recursive: true, force: true });
			const config = await withMonti(form, { cwd })(phase, { defaultConfig: {} });
			results.push({ config, made: existsSync(outDir) ? readdirSync(outDir).sort() : [] });
		}
		const { config } = results[2];
		const webpackConfig = { resolve: { alias: { existing: "/existing.ts" } } };
		const hooked = config.webpack?.(webpackConfig, {} as Parameters<NonNullable<NextConfig["webpack"]>>[1]);

		const made = ["admin-plugins.ts", "admin.css"];
		// ADM-NXT-74.1
		expect(results).toEqual([
			{ config: expect.objectContaining({ poweredByHeader: false }), made },
			{ config: expect.objectContaining({ env: { phase } }), made },
			{ config: expect.objectContaining({ env: { phase } }), made },
		]);
		// ADM-NXT-74.2
		expect(config.turbopack?.resolveAlias).toEqual({
			"user-alias": "./user.ts",
			"@monti-cms/admin/plugins": "./.monti/admin-plugins.ts",
			"@monti-cms/admin/styles.css": "./.monti/admin.css",
		});
		// ADM-NXT-74.3
		expect({ order, alias: hooked.resolve.alias }).toEqual({
			order: ["existing"],
			alias: {
				existing: "/existing.ts",
				"from-hook": "/from-hook.ts",
				"@monti-cms/admin/plugins": path.join(outDir, "admin-plugins.ts"),
				"@monti-cms/admin/styles.css": path.join(outDir, "admin.css"),
			},
		});
		const packages = config.transpilePackages ?? [];
		// ADM-NXT-74.4
		expect({
			packages,
			repeated: packages.filter((name, index) => packages.indexOf(name) !== index),
			external: packages.includes("pkg-a"),
		}).toEqual({
			packages: expect.arrayContaining(["user-package", "@monti-cms/admin", "@monti-cms/ui", "pkg-b"]),
			repeated: [],
			external: false,
		});
	});
});

describe("플러그인 자동 연결 경계 · 방어 검증", () => {
	it("ADM-NXT-75 prepareAdminPlugins는 안전하지 않은 plugin.name 코드 인젝션을 차단하고, 프로젝트 밖·심볼릭 링크 outDir/출력 파일을 거절하며, 무변경 재쓰기 생략과 별도 프로세스 동시 실행 시 JS·CSS 쌍 일관성을 보장한다", async () => {
		for (const name of ["plugin-a", "plugin-b"]) installPlugin(cwd, name, BOTH);
		// 이름을 그대로 경로에 붙이면 실제로 찾아지는 자리에 두어, 이름 검사가 막는지 본다.
		installPlugin(cwd, "../evil", BOTH);
		const unsafe = ["../evil", 'foo"; process.exit(1);//', "pkg\n@import 'x'", "inline-local-hook"];
		writeFiles(cwd, {
			"monti.config.ts": configText([...unsafe, "plugin-a"]),
			"a.config.ts": configText(["plugin-a"]),
			"b.config.ts": configText(["plugin-b"]),
		});
		const outDir = path.join(cwd, ".monti");
		const files = ["admin-plugins.ts", "admin.css"].map((name) => path.join(outDir, name));

		await prepareAdminPlugins({ cwd });
		// ADM-NXT-75.1
		expect(importsOf(outDir)).toEqual({ js: ["plugin-a/admin"], css: [BASE_CSS, "plugin-a/admin.css"] });
		// ADM-NXT-75.1
		expect(files.map(textOf).join("\n")).not.toMatch(/evil|process\.exit|'x'|inline-local-hook/);

		const past = new Date("2020-01-01T00:00:00Z");
		for (const file of files) if (existsSync(file)) utimesSync(file, past, past);
		await prepareAdminPlugins({ cwd });
		// ADM-NXT-75.2
		expect(files.map((file) => statSync(file, { throwIfNoEntry: false })?.mtime)).toEqual([past, past]);

		const target = path.join(outside, "target.ts");
		writeFiles(outside, { "target.ts": "그대로" });
		symlinkSync(outside, path.join(cwd, "link-out"), "dir");
		mkdirSync(path.join(cwd, "linked-file"));
		symlinkSync(target, path.join(cwd, "linked-file", "admin-plugins.ts"));
		const sibling = path.join(path.dirname(cwd), "outside");
		for (const bad of ["../outside", path.join(outside, "abs"), "link-out", "link-out/nested", "linked-file"]) {
			// ADM-NXT-75.3
			await expect(prepareAdminPlugins({ cwd, outDir: bad }), bad).rejects.toThrow(/outDir|심볼릭 링크/);
		}
		// ADM-NXT-75.3
		expect({ sibling: existsSync(sibling), outside: readdirSync(outside), text: textOf(target) }).toEqual({
			sibling: false,
			outside: ["target.ts"],
			text: "그대로",
		});

		// 설정 A의 프로세스는 두 파일 가운데 첫째를 쓴 직후 멈춰 있고, 그 파일이 보이면 설정 B의 프로세스가 같은 폴더에 쓴다.
		const shared = path.join(cwd, ".shared");
		const outputs = JSON.stringify(["admin-plugins.ts", "admin.css"].map((name) => path.join(shared, name)));
		const codes = await Promise.all([
			exitCodeOf(`
				import fs from "node:fs";
				import { syncBuiltinESMExports } from "node:module";
				const rename = fs.renameSync;
				let paused = false;
				fs.renameSync = (from, to) => {
					rename(from, to);
					if (paused || !${outputs}.includes(to)) return;
					paused = true;
					Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_000);
				};
				syncBuiltinESMExports();
				await prepareAdminPlugins({ outDir: ".shared", configFile: "a.config.ts" });
				if (!paused) process.exit(3);`),
			exitCodeOf(`
				import { existsSync } from "node:fs";
				const deadline = Date.now() + 20_000;
				while (!${outputs}.some((file) => existsSync(file))) if (Date.now() > deadline) process.exit(3);
				await prepareAdminPlugins({ outDir: ".shared", configFile: "b.config.ts" });`),
		]);
		const pairOf = (name: string) => ({ js: [`${name}/admin`], css: [BASE_CSS, `${name}/admin.css`] });
		// ADM-NXT-75.4
		expect(codes).toEqual([0, 0]);
		// ADM-NXT-75.4
		expect([pairOf("plugin-a"), pairOf("plugin-b")]).toContainEqual(importsOf(shared));
	}, 60_000);
});
