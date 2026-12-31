import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	symlinkSync,
	utimesSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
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

/** `body`를 돌리는 별도 Node 프로세스의 종료 코드. `prepareAdminPlugins`를 미리 가져와 둔다. `timeout`(ms)을 넘기면 죽이고 `null`이다. */
function exitCodeOf(body: string, timeout?: number): Promise<number | null> {
	const entry = new URL("./config.mjs", import.meta.url).href;
	const script = `import { prepareAdminPlugins } from ${JSON.stringify(entry)};\n${body}`;
	const child = spawn(process.execPath, ["--input-type=module", "--eval", script], { cwd, stdio: "inherit", timeout });
	return new Promise((resolve, reject) => {
		child.once("error", reject);
		child.once("exit", resolve);
	});
}

/** 생성 파일 가운데 첫째를 쓴 직후 `then`을 한 번 돌리게 하는, `exitCodeOf`에 넣을 글. `fs`를 쓸 수 있다. */
function afterFirstWrite(outDir: string, then: string): string {
	const outputs = ["admin-plugins.ts", "admin.css"].map((name) => path.join(outDir, name));
	return `
		import fs from "node:fs";
		import { syncBuiltinESMExports } from "node:module";
		const rename = fs.renameSync;
		let isFirst = true;
		fs.renameSync = (from, to) => {
			rename(from, to);
			if (!isFirst || !${JSON.stringify(outputs)}.includes(to)) return;
			isFirst = false;
			${then}
		};
		syncBuiltinESMExports();`;
}

/** 자식 프로세스를 통째로 `ms` 동안 멈추는 글. */
const pause = (ms: number) => `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms});`;

/** 생성 파일 가운데 하나가 `outDir`에 보일 때까지 기다리는, `exitCodeOf`에 넣을 글. */
function untilFirstWrite(outDir: string): string {
	return `
		import { existsSync } from "node:fs";
		const outputs = ${JSON.stringify(["admin-plugins.ts", "admin.css"].map((name) => path.join(outDir, name)))};
		const deadline = Date.now() + 20_000;
		while (!outputs.some((file) => existsSync(file))) if (Date.now() > deadline) process.exit(3);`;
}

/** 플러그인 `name` 하나만 등록한 설정이 만드는 한 벌. */
const pairOf = (name: string) => ({ js: [`${name}/admin`], css: [BASE_CSS, `${name}/admin.css`] });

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
				"@monti-cms/admin/plugins$": path.join(outDir, "admin-plugins.ts"),
				"@monti-cms/admin/styles.css$": path.join(outDir, "admin.css"),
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
		const codes = await Promise.all([
			exitCodeOf(`${afterFirstWrite(shared, pause(1_000))}
				await prepareAdminPlugins({ outDir: ".shared", configFile: "a.config.ts" });
				if (isFirst) process.exit(3);`),
			exitCodeOf(`${untilFirstWrite(shared)}
				await prepareAdminPlugins({ outDir: ".shared", configFile: "b.config.ts" });`),
		]);
		// ADM-NXT-75.4
		expect(codes).toEqual([0, 0]);
		// ADM-NXT-75.4
		expect([pairOf("plugin-a"), pairOf("plugin-b")]).toContainEqual(importsOf(shared));
	}, 60_000);
});

/** 맞춤 블록 파일이 내보내는 항목을 하나씩 담은 글. 어디서 왔는지 `from`으로 가린다. */
const siteParts = (from: string) => ({
	blocks: `[{ type: "${from}-block", holds: "blocks" }]`,
	marks: `[{ type: "${from}-mark" }]`,
	components: `{ "${from}-block": "view" }`,
	editorComponents: `{ "${from}-block": "editor" }`,
	editorMarks: `{ "${from}-mark": { label: "${from}" } }`,
	codeEditor: `{ Editor: "${from}-code" }`,
});

/** 모든 항목을 이름 붙여 내보내는 `monti.blocks.*`. */
const namedParts = (from: string) =>
	Object.entries(siteParts(from))
		.map(([name, value]) => `export const ${name} = ${value};\n`)
		.join("");

/** 모든 항목을 담은 객체를 기본으로 내보내는 `monti.blocks.*`. */
const defaultParts = (from: string) =>
	`export default { ${Object.entries(siteParts(from))
		.map(([name, value]) => `${name}: ${value}`)
		.join(", ")} };\n`;

const partsOf = (from: string) => ({
	blocks: [{ type: `${from}-block`, holds: "blocks" }],
	marks: [{ type: `${from}-mark` }],
	components: { [`${from}-block`]: "view" },
	editorComponents: { [`${from}-block`]: "editor" },
	editorMarks: { [`${from}-mark`]: { label: from } },
	codeEditor: { Editor: `${from}-code` },
});

describe("맞춤 블록 자동 연결", () => {
	const BLOCKS = "@monti-cms/admin/blocks";

	it("ADM-NXT-77 프로젝트 루트에 monti.blocks.tsx 또는 monti.blocks.ts가 있으면 prepareAdminPlugins와 withMonti가 .monti/admin-blocks.ts와 @monti-cms/admin/blocks 별칭을 자동 연결하고, 소스 삭제 시 이전 생성물을 정리하며 심볼릭 링크를 거절한다", async () => {
		const project = (name: string, files: Record<string, string>) => {
			const dir = path.join(cwd, name);
			writeFiles(dir, { "monti.config.ts": configText([]), ...files });
			return dir;
		};
		const made = (dir: string) => path.join(dir, ".monti", "admin-blocks.ts");
		const defaultOf = async (dir: string) => (existsSync(made(dir)) ? (await import(made(dir))).default : undefined);
		const configured = async (dir: string) => {
			const config = await withMonti({}, { cwd: dir })("phase-development-server", { defaultConfig: {} });
			const hooked = config.webpack?.({ resolve: {} }, {} as Parameters<NonNullable<NextConfig["webpack"]>>[1]);
			return {
				turbopack: config.turbopack?.resolveAlias?.[BLOCKS],
				webpack: hooked.resolve.alias[`${BLOCKS}$`],
				transpiled: config.transpilePackages?.includes("@monti-cms/blocks"),
			};
		};
		const both = project("both", {
			"monti.blocks.tsx": `${namedParts("tsx")}export default { codeEditor: { Editor: "default-code" } };\n`,
			"monti.blocks.ts": namedParts("ts"),
		});
		const fallback = project("fallback", { "monti.blocks.ts": defaultParts("default") });
		const none = project("none", {});
		const linkedInput = project("linked-input", {});
		const linkedOutput = project("linked-output", { "monti.blocks.ts": defaultParts("default"), ".monti/.keep": "" });
		writeFiles(outside, { "blocks.tsx": namedParts("outside"), "target.ts": "그대로" });
		symlinkSync(path.join(outside, "blocks.tsx"), path.join(linkedInput, "monti.blocks.tsx"));
		symlinkSync(path.join(outside, "target.ts"), made(linkedOutput));

		const first = await prepareAdminPlugins({ cwd: both });
		const past = new Date("2020-01-01T00:00:00Z");
		if (existsSync(made(both))) utimesSync(made(both), past, past);
		await prepareAdminPlugins({ cwd: both });
		// ADM-NXT-77.1
		expect({
			blocks: first.blocks,
			parts: await defaultOf(both),
			mtime: statSync(made(both), { throwIfNoEntry: false })?.mtime,
		}).toEqual({ blocks: "monti.blocks.tsx", parts: partsOf("tsx"), mtime: past });

		const second = await prepareAdminPlugins({ cwd: fallback });
		const aliased = (dir: string) => ({ turbopack: "./.monti/admin-blocks.ts", webpack: made(dir), transpiled: true });
		// ADM-NXT-77.2
		expect({
			blocks: second.blocks,
			parts: await defaultOf(fallback),
			configs: [await configured(both), await configured(fallback)],
		}).toEqual({
			blocks: "monti.blocks.ts",
			parts: partsOf("default"),
			configs: [aliased(both), aliased(fallback)],
		});

		const bare = await prepareAdminPlugins({ cwd: none });
		const bareConfig = await configured(none);
		for (const name of ["monti.blocks.tsx", "monti.blocks.ts"]) rmSync(path.join(both, name));
		const emptied = await prepareAdminPlugins({ cwd: both });
		const files = ["admin-plugins.ts", "admin.css"];
		// ADM-NXT-77.3
		expect({
			keys: [bare, emptied].map((prepared) => Object.keys(prepared).sort()),
			config: bareConfig,
			files: [none, both].map((dir) => readdirSync(path.join(dir, ".monti")).sort()),
		}).toEqual({
			keys: [
				["css", "outDir", "plugins"],
				["css", "outDir", "plugins"],
			],
			config: { turbopack: undefined, webpack: undefined, transpiled: false },
			files: [files, files],
		});

		for (const dir of [linkedInput, linkedOutput]) {
			// ADM-NXT-77.4
			await expect(prepareAdminPlugins({ cwd: dir }), dir).rejects.toThrow("심볼릭 링크");
			// ADM-NXT-77.4
			await expect(configured(dir), dir).rejects.toThrow("심볼릭 링크");
		}
		// ADM-NXT-77.4
		expect(textOf(path.join(outside, "target.ts"))).toBe("그대로");
	});

	it("회귀: monti.blocks의 editorMarks도 이름 붙인 내보내기와 기본 내보내기에서 읽고, 이름 붙인 것이 앞선다", async () => {
		const fromDefault = `export default { editorMarks: { color: { label: "기본" } } };\n`;
		const labelOf = async (name: string, source: string) => {
			const dir = path.join(cwd, name);
			writeFiles(dir, { "monti.config.ts": configText([]), "monti.blocks.ts": source });
			await prepareAdminPlugins({ cwd: dir });
			return (await import(path.join(dir, ".monti", "admin-blocks.ts"))).default.editorMarks?.color.label;
		};
		expect([
			await labelOf("marks-default", fromDefault),
			await labelOf("marks-named", `${fromDefault}export const editorMarks = { color: { label: "이름" } };\n`),
		]).toEqual(["기본", "이름"]);
	});
});

const LOCK = ".admin-plugins.lock";

describe("플러그인 자동 연결 회귀: 잠금과 심볼릭 링크", () => {
	beforeEach(() => {
		for (const name of ["plugin-a", "plugin-b"]) installPlugin(cwd, name, BOTH);
		writeFiles(cwd, {
			"monti.config.ts": configText(["plugin-a"]),
			"a.config.ts": configText(["plugin-a"]),
			"b.config.ts": configText(["plugin-b"]),
		});
	});

	/** 프로젝트 밖에, 오래전 끝난 프로세스의 잠금처럼 보이는 폴더 `name`을 만든다. */
	async function abandonedLockOutside(name: string): Promise<string> {
		const child = spawn(process.execPath, ["--eval", ""]);
		await new Promise((resolve) => child.once("exit", resolve));
		const holder = path.join(outside, name, `${child.pid}-${randomUUID()}`);
		writeFiles(outside, { [path.relative(outside, holder)]: "밖의 파일" });
		const past = new Date("2020-01-01T00:00:00Z");
		utimesSync(holder, past, past);
		return holder;
	}

	/** 프로젝트 밖 폴더에 있는 파일들의 글. */
	const writtenOutside = () =>
		readdirSync(outside)
			.map((name) => textOf(path.join(outside, name)))
			.join("");

	/** 거절한 오류의 메시지. 성공하면 빈 글이다. */
	const messageOf = (run: Promise<unknown>) =>
		run.then(
			() => "",
			(error: Error) => error.message,
		);

	it("잠금 자리에 프로젝트 밖을 가리키는 심볼릭 링크가 있으면 따라가지 않고 거절해 밖의 파일이 남는다", async () => {
		const holder = await abandonedLockOutside("target");
		mkdirSync(path.join(cwd, ".monti"));
		symlinkSync(path.dirname(holder), path.join(cwd, ".monti", LOCK), "dir");

		const message = await messageOf(prepareAdminPlugins({ cwd }));

		expect(textOf(holder)).toBe("밖의 파일");
		expect(message).toContain("심볼릭 링크");
		expect(readdirSync(path.join(cwd, ".monti"))).toEqual([LOCK]);
	});

	it("잠금을 기다리는 사이 출력 폴더가 프로젝트 밖을 가리키는 심볼릭 링크로 바뀌면 밖을 건드리지 않고 거절한다", async () => {
		const holder = await abandonedLockOutside(LOCK);
		const outDir = path.join(cwd, ".monti");
		// 이 프로세스가 쥔 잠금이라 기다린다.
		writeFiles(path.join(outDir, LOCK), { [`${process.pid}-${randomUUID()}`]: "" });

		const waiting = messageOf(prepareAdminPlugins({ cwd }));
		await sleep(200);
		renameSync(outDir, path.join(cwd, "moved"));
		symlinkSync(outside, outDir, "dir");

		const message = await waiting;

		expect(textOf(holder)).toBe("밖의 파일");
		expect(message).toContain("심볼릭 링크");
		expect(readdirSync(outside)).toEqual([LOCK]);
	});

	it("첫 파일을 쓴 뒤 출력 폴더가 프로젝트 밖을 가리키는 심볼릭 링크로 바뀌면 나머지를 밖에 쓰지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");
		const swap = `rename(${JSON.stringify(outDir)}, ${JSON.stringify(path.join(cwd, "moved"))});
			fs.symlinkSync(${JSON.stringify(outside)}, ${JSON.stringify(outDir)}, "dir");`;

		const code = await exitCodeOf(`${afterFirstWrite(outDir, swap)}
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message.includes("심볼릭 링크") ? 5 : 6));`);

		expect({ code, outside: readdirSync(outside) }).toEqual({ code: 5, outside: [] });
	});

	it("임시 파일 자리에 프로젝트 밖을 가리키는 심볼릭 링크가 미리 있어도 따라가 쓰지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");
		const id = "00000000-0000-4000-8000-000000000000";
		writeFiles(outside, { "target.ts": "밖의 파일" });
		mkdirSync(outDir);
		for (const name of ["admin-plugins.ts", "admin.css"]) {
			symlinkSync(path.join(outside, "target.ts"), path.join(outDir, `${name}.${id}.tmp`));
		}

		// 이름을 미리 알 수 있게 UUID를 고정한다.
		const code = await exitCodeOf(`
			import crypto from "node:crypto";
			import { syncBuiltinESMExports } from "node:module";
			crypto.randomUUID = () => "${id}";
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), () => process.exit(5));`);

		expect({ code, text: textOf(path.join(outside, "target.ts")) }).toEqual({ code: 5, text: "밖의 파일" });
	});

	it("검사를 마치고 임시 파일을 여는 순간 출력 폴더가 프로젝트 밖을 가리키는 심볼릭 링크로 바뀌어도 밖에 글을 쓰지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");

		const code = await exitCodeOf(`
			import fs from "node:fs";
			import { syncBuiltinESMExports } from "node:module";
			let isSwapped = false;
			for (const name of ["openSync", "writeFileSync"]) {
				const original = fs[name];
				fs[name] = (file, ...rest) => {
					if (!isSwapped && String(file).endsWith(".tmp")) {
						isSwapped = true;
						fs.renameSync(${JSON.stringify(outDir)}, ${JSON.stringify(path.join(cwd, "moved"))});
						fs.symlinkSync(${JSON.stringify(outside)}, ${JSON.stringify(outDir)}, "dir");
					}
					return original(file, ...rest);
				};
			}
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), () => process.exit(isSwapped ? 5 : 6));`);

		expect({ code, text: writtenOutside() }).toEqual({ code: 5, text: "" });
	});

	it("임시 파일을 연 뒤 출력 폴더가 바뀌었으면 바뀐 폴더의 같은 이름 파일을 지우지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");

		const code = await exitCodeOf(`
			import fs from "node:fs";
			import path from "node:path";
			import { syncBuiltinESMExports } from "node:module";
			const open = fs.openSync;
			let isSwapped = false;
			fs.openSync = (file, ...rest) => {
				const fd = open(file, ...rest);
				if (isSwapped || !String(file).endsWith(".tmp")) return fd;
				isSwapped = true;
				fs.renameSync(${JSON.stringify(outDir)}, ${JSON.stringify(path.join(cwd, "moved"))});
				fs.writeFileSync(path.join(${JSON.stringify(outside)}, path.basename(file)), "밖의 파일");
				fs.symlinkSync(${JSON.stringify(outside)}, ${JSON.stringify(outDir)}, "dir");
				return fd;
			};
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message.includes("심볼릭 링크") ? 5 : 6));`);

		expect({ code, text: writtenOutside() }).toEqual({ code: 5, text: "밖의 파일" });
	});

	it("출력 파일 자리에 이름 있는 파이프가 있으면 읽다가 멈추지 않고 새 파일로 바꾼다", async () => {
		const outDir = path.join(cwd, ".monti");
		mkdirSync(outDir);
		for (const name of ["admin-plugins.ts", "admin.css"]) execFileSync("mkfifo", [path.join(outDir, name)]);

		// 파이프를 읽으면 프로세스가 통째로 멈추므로 별도 프로세스로 돌린다.
		const code = await exitCodeOf("await prepareAdminPlugins();", 15_000);

		const areFiles = ["admin-plugins.ts", "admin.css"].map((name) => statSync(path.join(outDir, name)).isFile());
		expect({ code, areFiles }).toEqual({ code: 0, areFiles: [true, true] });
	}, 20_000);

	it("임시 파일을 쓴 뒤 이름을 바꾸지 못하면 그 임시 파일을 지우고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");

		const code = await exitCodeOf(`
			import fs from "node:fs";
			import { syncBuiltinESMExports } from "node:module";
			const rename = fs.renameSync;
			fs.renameSync = (from, to) => {
				if (String(from).endsWith(".tmp")) throw new Error("이름을 바꾸지 못했다");
				rename(from, to);
			};
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message === "이름을 바꾸지 못했다" ? 5 : 6));`);

		expect({ code, left: readdirSync(outDir) }).toEqual({ code: 5, left: [] });
	});

	it("임시 파일을 쓴 뒤 출력 폴더가 바뀌어 실패하면 바뀐 폴더의 같은 이름 파일을 지우지 않는다", async () => {
		const outDir = path.join(cwd, ".monti");

		const code = await exitCodeOf(`
			import fs from "node:fs";
			import path from "node:path";
			import { syncBuiltinESMExports } from "node:module";
			const rename = fs.renameSync;
			fs.renameSync = (from, to) => {
				if (!String(from).endsWith(".tmp")) return rename(from, to);
				rename(${JSON.stringify(outDir)}, ${JSON.stringify(path.join(cwd, "moved"))});
				fs.writeFileSync(path.join(${JSON.stringify(outside)}, path.basename(from)), "밖의 파일");
				fs.symlinkSync(${JSON.stringify(outside)}, ${JSON.stringify(outDir)}, "dir");
				throw new Error("이름을 바꾸지 못했다");
			};
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message === "이름을 바꾸지 못했다" ? 5 : 6));`);

		expect({ code, text: writtenOutside() }).toEqual({ code: 5, text: "밖의 파일" });
	});

	it("임시 파일을 여는 순간에만 출력 폴더가 프로젝트 밖을 가리켰다가 돌아와도 밖에 글을 쓰지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");

		const code = await exitCodeOf(`
			import fs from "node:fs";
			import { syncBuiltinESMExports } from "node:module";
			const open = fs.openSync;
			let isSwapped = false;
			fs.openSync = (file, ...rest) => {
				if (isSwapped || !String(file).endsWith(".tmp")) return open(file, ...rest);
				isSwapped = true;
				fs.renameSync(${JSON.stringify(outDir)}, ${JSON.stringify(path.join(cwd, "moved"))});
				fs.symlinkSync(${JSON.stringify(outside)}, ${JSON.stringify(outDir)}, "dir");
				const fd = open(file, ...rest);
				fs.unlinkSync(${JSON.stringify(outDir)});
				fs.renameSync(${JSON.stringify(path.join(cwd, "moved"))}, ${JSON.stringify(outDir)});
				return fd;
			};
			syncBuiltinESMExports();
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message.includes("심볼릭 링크") ? 5 : 6));`);

		expect({ code, text: writtenOutside() }).toEqual({ code: 5, text: "" });
	});

	it("정리할 때 내 이름표만 지우고 잠금 폴더들에 든 다른 파일은 남긴다", async () => {
		const outDir = path.join(cwd, ".monti");
		const lock = path.join(outDir, LOCK);
		// 잠금 폴더와, 잠금을 쥐기 전에 쓰던 내 폴더 자리에 남의 파일이 생긴다.
		const add = `
			const lock = ${JSON.stringify(lock)};
			const mine = lock + "." + fs.readdirSync(lock)[0];
			fs.mkdirSync(mine);
			for (const dir of [lock, mine]) fs.writeFileSync(dir + "/other", "남의 파일");`;

		const code = await exitCodeOf(`${afterFirstWrite(outDir, add)}
			await prepareAdminPlugins();`);

		const folders = readdirSync(outDir).filter((name) => name.startsWith(LOCK));
		expect({ code, left: folders.map((name) => readdirSync(path.join(outDir, name))) }).toEqual({
			code: 0,
			left: [["other"], ["other"]],
		});
	});

	it("살아 있는 프로세스가 첫 파일을 쓴 뒤 오래 멈춰 있어도 잠금을 빼앗지 않아 두 파일이 한 설정의 것이다", async () => {
		const outDir = path.join(cwd, ".monti");

		const codes = await Promise.all([
			exitCodeOf(`${afterFirstWrite(outDir, pause(7_000))}
				await prepareAdminPlugins({ configFile: "a.config.ts" });
				if (isFirst) process.exit(3);`),
			exitCodeOf(`${untilFirstWrite(outDir)}
				await prepareAdminPlugins({ configFile: "b.config.ts" });`),
		]);

		expect({ codes, made: importsOf(outDir), left: readdirSync(outDir).sort() }).toEqual({
			codes: [0, 0],
			made: pairOf("plugin-b"),
			left: ["admin-plugins.ts", "admin.css"],
		});
	}, 40_000);

	it("잠금을 쥔 프로세스가 첫 파일만 쓰고 죽었으면 다음 실행이 그 잠금을 바로 정리하고 두 파일을 쓴다", async () => {
		const outDir = path.join(cwd, ".monti");
		await exitCodeOf(`${afterFirstWrite(outDir, `process.kill(process.pid, "SIGKILL"); ${pause(10_000)}`)}
			await prepareAdminPlugins({ configFile: "a.config.ts" });`);
		const isHalfWritten = importsOf(outDir).css.length === 0;

		const started = Date.now();
		await prepareAdminPlugins({ cwd, configFile: "b.config.ts" });

		expect({ isHalfWritten, isPrompt: Date.now() - started < 3_000, made: importsOf(outDir) }).toEqual({
			isHalfWritten: true,
			isPrompt: true,
			made: pairOf("plugin-b"),
		});
		expect(existsSync(path.join(outDir, LOCK))).toBe(false);
	});

	it("쓰는 도중 잠금을 잃으면 다른 프로세스가 쓴 것을 덮지 않고 거절한다", async () => {
		const outDir = path.join(cwd, ".monti");
		const lose = `fs.rmSync(${JSON.stringify(path.join(outDir, LOCK))}, { recursive: true });`;

		const code = await exitCodeOf(`${afterFirstWrite(outDir, lose)}
			await prepareAdminPlugins().then(() => process.exit(4), (error) => process.exit(error.message.includes("잠금") ? 5 : 6));`);

		expect({ code, css: importsOf(outDir).css }).toEqual({ code: 5, css: [] });
	});
});

describe("플러그인 자동 연결 회귀: exports와 별칭", () => {
	/** 이 대상을 `subpath`로 내보내는 패키지 하나를 등록했을 때 그 서브패스를 찾았는지. */
	async function isFound(subpath: "./admin" | "./admin.css", target: unknown): Promise<boolean> {
		installPlugin(cwd, "one", { [subpath]: target });
		writeFiles(path.join(cwd, "node_modules/one"), {
			"sub/index.js": "",
			"node_modules/dep/admin.js": "",
		});
		writeFiles(cwd, { "monti.config.ts": configText(["one"]) });
		const { plugins, css } = await prepareAdminPlugins({ cwd });
		return (subpath === "./admin" ? plugins : css).length > 0;
	}

	it("exports의 배열 대상은 Node처럼 쓸 수 있는 첫 경로를 고른다", async () => {
		const found = [
			["./admin.js"],
			[null, "./admin.js"],
			["../admin.js", "./admin.js"],
			[{ require: "./none.js" }, { import: "./admin.js" }],
			{ import: ["./admin.js"] },
		];
		for (const target of found) expect(await isFound("./admin", target), JSON.stringify(target)).toBe(true);
		const missed = [[], [null], ["./none.js", "./admin.js"], { import: [], default: "./admin.js" }];
		for (const target of missed) expect(await isFound("./admin", target), JSON.stringify(target)).toBe(false);
	});

	it("exports의 경로에 `.` · `..` · `node_modules` 칸이 있으면 파일이 있어도 Node처럼 거절한다", async () => {
		const targets = [
			"./sub/../admin.js",
			"././admin.js",
			"./sub/./index.js",
			"./node_modules/dep/admin.js",
			"./sub\\..\\admin.js",
			"admin.js",
			{ import: "./sub/../admin.js", default: "./admin.js" },
		];
		for (const target of targets) expect(await isFound("./admin", target), JSON.stringify(target)).toBe(false);
	});

	it("./admin.css는 설치된 Tailwind가 찾는 것만 찾는다", async () => {
		const requireFromVite = createRequire(createRequire(import.meta.url).resolve("@tailwindcss/vite"));
		const { compile } = requireFromVite("@tailwindcss/node");
		const targets = [
			"./admin.css",
			"./admin",
			"./styles",
			"./styles/",
			"./none",
			"admin.css",
			"./sub/../admin.css",
			"./%2e/admin.css",
			"./admin.css?raw",
			"./admin.css#top",
			null,
			false,
			[],
			["./admin"],
			[null, "./admin.css"],
			["./admin.css", null],
			[false, "./admin.css"],
			["../admin.css", "./admin.css"],
			["./none.css", "./admin.css"],
			[["./admin.css"]],
			[[], "./admin.css"],
			[{ style: null }, "./admin.css"],
			[{ style: [null, "./admin.css"] }, "./admin.css"],
			{ style: "./admin" },
			{ import: "./admin.css" },
			{ import: "./none.css", default: "./admin.css" },
			{ style: null, default: "./admin.css" },
			{ style: [null, "./admin.css"] },
			{ style: [], default: "./admin.css" },
			{ style: [{ import: "./none.css" }], default: "./admin.css" },
			{ style: { import: "./none.css" }, default: "./admin.css" },
			{ style: { default: "./admin" } },
			{ style: "../admin.css", default: "./admin.css" },
			"./main",
			"./bare",
			"./fallback",
			"./lost",
			"./up",
			"./nested",
			"./self",
			"./loop",
			"./ping",
			"./pong",
			"./again",
			"./same",
			"./broken",
			"./broken/real.css",
			"./empty",
			"./looped",
			"./looped/real.css",
			"./looped/loop.css",
			"./locked",
			"./locked/real.css",
			"./admin.css/none",
		];
		const patterns = [
			{ "./*.css": "./src/*.css" },
			{ "./*.css": "./src/*" },
			{ "./*.css": "./src/*/*.css" },
			{ "./*.css": "./src/*/" },
			{ "./*.css": "./none/*.css" },
			{ "./*.css": "./sub/../*.css" },
			{ "./*.css": { style: "./src/*.css" } },
			{ "./*.css": { import: "./src/*.css" } },
			{ "./*.css": [null, "./src/*.css"] },
			{ "./*.css": null },
			{ "./*": "./src/*" },
			{ "./*": "./src/*.css" },
			{ "./*.js": "./src/*.css" },
			{ "./a*.c*": "./admin.css" },
			{ "./admin.css*": "./admin.css" },
			{ "./*.css": "./src/*.css", "./admin.css": null },
			{ "./*": "./src/*", "./admin*": null },
			{ "./*": null, "./*.css": "./src/*.css" },
			{ "./*.css": null, "./*": "./src/*" },
			{ "./": "./src/" },
			{ "./": "./src" },
			{ "./": null, "./*": "./src/*" },
			{ "./admin.css": "./admin.css", import: "./index.js" },
		];
		const files = {
			"styles/index.css": "",
			"sub/index.css": "",
			"src/admin.css": "",
			"src/admin/admin.css": "",
			"main/package.json": '{ "style": "./real" }',
			"main/real.css": "",
			"bare/package.json": '{ "style": "real.css" }',
			"bare/real.css": "",
			"fallback/package.json": '{ "style": "./none.css" }',
			"fallback/index.css": "",
			"lost/package.json": '{ "style": "./none.css" }',
			"up/package.json": '{ "style": "../admin.css" }',
			"nested/package.json": '{ "style": "../main/" }',
			"self/package.json": '{ "style": "." }',
			"loop/package.json": '{ "style": "../loop" }',
			"ping/package.json": '{ "style": "../pong" }',
			"pong/package.json": '{ "style": "../ping" }',
			"pong/index.css": "",
			"again/package.json": '{ "style": "../again" }',
			"again/index.css": "",
			"same/package.json": '{ "style": "././" }',
			"same/index.css": "",
			"broken/package.json": '{ "style": ',
			"broken/index.css": "",
			"broken/real.css": "",
			"empty/package.json": "null",
			"empty/index.css": "",
			"looped/index.css": "",
			"looped/real.css": "",
			"locked/package.json": '{ "style": "./none.css" }',
			"locked/index.css": "",
			"locked/real.css": "",
		};
		// 해석기가 `package.json`을 기억하므로 대상마다 다른 패키지로 둔다.
		const all: Record<string, unknown>[] = [...targets.map((target) => ({ "./admin.css": target })), ...patterns];
		const cases = all.map((exported, index) => ({ name: `styled-${index}`, exported }));
		for (const { name, exported } of cases) {
			installPlugin(cwd, name, exported);
			const dir = path.join(cwd, "node_modules", name);
			writeFiles(dir, files);
			// 읽으면 `ELOOP`(저 자신을 가리키는 링크)와 `EACCES`(읽을 수 없는 파일)가 난다.
			for (const file of ["package.json", "loop.css"]) symlinkSync(file, path.join(dir, "looped", file));
			chmodSync(path.join(dir, "locked/package.json"), 0o000);
		}
		writeFiles(cwd, { "monti.config.ts": configText(cases.map(({ name }) => name)) });

		const { css } = await prepareAdminPlugins({ cwd });
		const accepted = [];
		for (const { name, exported } of cases) {
			const isAccepted = await compile(`@import "${name}/admin.css";`, { base: cwd, onDependency: () => {} }).then(
				() => true,
				() => false,
			);
			accepted.push([JSON.stringify(exported), isAccepted]);
		}

		expect(cases.map(({ name, exported }) => [JSON.stringify(exported), css.includes(name)])).toEqual(accepted);
		// 견줄 기준인 Tailwind가 실제로 이렇게 답하는지.
		expect(Object.fromEntries(accepted)).toMatchObject({
			'{"./admin.css":[null,"./admin.css"]}': false,
			'{"./admin.css":{"style":"./admin"}}': true,
			'{"./admin.css":"./main"}': true,
			'{"./admin.css":"./same"}': true,
			'{"./admin.css":"./broken"}': false,
			'{"./admin.css":"./looped/real.css"}': true,
			'{"./admin.css":"./locked/real.css"}': true,
			'{"./*.css":"./src/*.css"}': true,
		});
	});

	it("스타일 폴더의 package.json이 이름 있는 파이프면 읽다가 멈추지 않고 그 스타일만 뺀다", async () => {
		installPlugin(cwd, "piped", { "./admin.css": "./styles/admin.css" });
		installPlugin(cwd, "plain", BOTH);
		const dir = path.join(cwd, "node_modules/piped/styles");
		writeFiles(dir, { "admin.css": "" });
		execFileSync("mkfifo", [path.join(dir, "package.json")]);
		writeFiles(cwd, { "monti.config.ts": configText(["piped", "plain"]) });

		// Tailwind도 이 파이프를 읽다가 멈추므로 스타일을 적으면 안 된다. 읽으면 프로세스가 통째로 멈추므로 별도 프로세스로 돌린다.
		const code = await exitCodeOf("await prepareAdminPlugins();", 15_000);

		expect({ code, css: importsOf(path.join(cwd, ".monti")).css }).toEqual({
			code: 0,
			css: [BASE_CSS, "plain/admin.css"],
		});
	}, 20_000);

	it("스타일 폴더의 package.json이 확인한 뒤 읽기 직전에 이름 있는 파이프로 바뀌어도 멈추지 않고 그 스타일만 뺀다", async () => {
		installPlugin(cwd, "piped", { "./admin.css": "./styles/admin.css" });
		installPlugin(cwd, "plain", BOTH);
		const manifest = path.join(cwd, "node_modules/piped/styles/package.json");
		writeFiles(path.dirname(manifest), { "admin.css": "", "package.json": "{}" });
		writeFiles(cwd, { "monti.config.ts": configText(["piped", "plain"]) });

		// 상태를 본 직후나 열기 직전 가운데 먼저 오는 때에 바꾼다.
		const code = await exitCodeOf(
			`import { execFileSync } from "node:child_process";
			import fs from "node:fs";
			import { syncBuiltinESMExports } from "node:module";
			const manifest = ${JSON.stringify(manifest)};
			const { openSync, statSync } = fs;
			let isSwapped = false;
			const swap = (file) => {
				if (isSwapped || file !== manifest) return;
				isSwapped = true;
				fs.unlinkSync(manifest);
				execFileSync("mkfifo", [manifest]);
			};
			fs.statSync = (file, ...rest) => {
				const found = statSync(file, ...rest);
				swap(file);
				return found;
			};
			fs.openSync = (file, ...rest) => {
				swap(file);
				return openSync(file, ...rest);
			};
			syncBuiltinESMExports();
			await prepareAdminPlugins();
			if (!isSwapped) process.exit(3);`,
			15_000,
		);

		expect({ code, css: importsOf(path.join(cwd, ".monti")).css }).toEqual({
			code: 0,
			css: [BASE_CSS, "plain/admin.css"],
		});
	}, 20_000);

	it("스타일 폴더의 package.json이 소켓이면 그 스타일만 뺀다", async () => {
		installPlugin(cwd, "socket", { "./admin.css": "./styles/admin.css" });
		installPlugin(cwd, "plain", BOTH);
		const dir = path.join(cwd, "node_modules/socket/styles");
		writeFiles(dir, { "admin.css": "" });
		writeFiles(cwd, { "monti.config.ts": configText(["socket", "plain"]) });

		// 소켓의 경로는 길이가 제한되어 그 폴더에서 이름만으로 만든다.
		const code = await exitCodeOf(
			`import { once } from "node:events";
			import { createServer } from "node:net";
			process.chdir(${JSON.stringify(dir)});
			await once(createServer().listen("package.json"), "listening");
			await prepareAdminPlugins({ cwd: ${JSON.stringify(cwd)} });
			process.exit(0);`,
			15_000,
		);

		expect({ code, css: importsOf(path.join(cwd, ".monti")).css }).toEqual({
			code: 0,
			css: [BASE_CSS, "plain/admin.css"],
		});
	}, 20_000);

	/** 사용자의 webpack 훅이 `alias`를 두었을 때 `withMonti`가 돌려주는 별칭과, Next.js에 든 webpack이 그 별칭으로 `names`를 푼 결과. */
	async function resolveWith(alias: unknown, names: readonly string[]) {
		const userHook = (current: { resolve: { alias: unknown } }) => {
			current.resolve.alias = alias;
			return current;
		};
		const config = await withMonti({ webpack: userHook }, { cwd })("phase-development-server", { defaultConfig: {} });
		const context = {} as Parameters<NonNullable<NextConfig["webpack"]>>[1];
		const resolve = config.webpack?.({ resolve: { alias: {} } }, context).resolve;
		const { webpack } = createRequire(import.meta.url)("next/dist/compiled/webpack/webpack");
		// 설정의 모양이 틀리면 여기서 던진다.
		const compiler = webpack({ context: cwd, entry: "./mine.ts", resolve, optimization: { minimize: false } });
		const resolver = compiler.resolverFactory.get("normal", resolve);
		const files = names.map(
			(name) =>
				new Promise((done, reject) =>
					resolver.resolve({}, cwd, name, {}, (error: Error | null, file: string) =>
						error ? reject(error) : done(path.relative(cwd, file)),
					),
				),
		);
		return { alias: resolve.alias, files: await Promise.all(files) };
	}

	const RESERVED = ["@monti-cms/admin/plugins", "@monti-cms/admin/styles.css"];
	const MADE = [".monti/admin-plugins.ts", ".monti/admin.css"];

	it("webpack 별칭이 객체면 사용자의 `$` · 같은 이름 · 패키지 전체 별칭보다 두 예약 이름이 앞서고, 그 아래 경로의 별칭은 가리지 않는다", async () => {
		writeFiles(cwd, { "monti.config.ts": configText([]), "mine.ts": "", "extra.ts": "", "mine/index.ts": "" });
		const mine = path.join(cwd, "mine.ts");
		const alias = {
			"@monti-cms/admin": path.join(cwd, "mine"),
			...Object.fromEntries(RESERVED.map((name) => [`${name}$`, mine])),
			"@monti-cms/admin/plugins/extra": path.join(cwd, "extra.ts"),
			"user-alias$": mine,
		};
		// `@monti-cms/admin`이 먼저 적혀 있으면 그 아래 경로를 모두 가리므로, 하위 경로는 그것 없이 본다.
		const { "@monti-cms/admin": _whole, ...narrow } = alias;
		const plain = Object.fromEntries(RESERVED.map((name) => [name, mine]));

		expect((await resolveWith(alias, [...RESERVED, "user-alias"])).files).toEqual([...MADE, "mine.ts"]);
		expect((await resolveWith(plain, RESERVED)).files).toEqual(MADE);
		expect((await resolveWith(narrow, [...RESERVED, "@monti-cms/admin/plugins/extra"])).files).toEqual([
			...MADE,
			"extra.ts",
		]);
	});

	it("webpack 별칭이 배열이면 배열 그대로 두고 두 예약 이름을 맨 앞에 더한다", async () => {
		writeFiles(cwd, { "monti.config.ts": configText([]), "mine.ts": "", "extra.ts": "" });
		const mine = path.join(cwd, "mine.ts");
		const alias = [
			...RESERVED.map((name) => ({ name, alias: mine, onlyModule: true })),
			{ name: "@monti-cms/admin/plugins/extra", alias: path.join(cwd, "extra.ts") },
			{ name: "user-alias", alias: mine, onlyModule: true },
		];

		const resolved = await resolveWith(alias, [...RESERVED, "@monti-cms/admin/plugins/extra", "user-alias"]);

		expect(resolved.files).toEqual([...MADE, "extra.ts", "mine.ts"]);
		expect(resolved.alias).toEqual([
			...RESERVED.map((name, index) => ({ name, alias: path.join(cwd, MADE[index]), onlyModule: true })),
			...alias,
		]);
	});
});
