import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../__test__/database";
import { gate, waitForLockWaits } from "../../__test__/race";
import { migrate } from "../../db/migrate";
import { initial } from "../../db/migrations/0001-initial";
import type { Database } from "../../db/types";
import { createMonti } from "../../engine/engine";
import type { MontiConfig, PreviewEntry } from "../../engine/types";
import { config } from "./config";

let testDb: TestDatabase;
let db: Kysely<Database>;
let dir: string;
let schemaFile: string;
let configFile: string;

/** 이름 말고도 주석, 다른 설정, 사이트 이름 뒤의 플러그인 이름이 든 설정 파일. */
const originalText = `// 사이트 설정.
export default {
	name: "Monti Blog", dev: true,
	plugins: [{ name: "monti-plugin-search" }],
};
`;

const newName = "Monti Journal";

function montiOf(dev: boolean, preview?: MontiConfig["preview"]) {
	return createMonti(db, { config }, [], {
		schema: { locales: ["ko"], collections: {} },
		config: { name: "Monti Blog", dev, ...(preview && { preview }) },
		schemaFile,
		configFile,
	});
}

/** 앱이 가져오는 방식대로 읽은 설정 파일의 사이트 이름. 테스트마다 행동 뒤에 한 번만 가져온다. */
async function nameInFile(): Promise<string> {
	const module: { default: MontiConfig } = await import(configFile);
	return module.default.name;
}

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", [initial]);
	db = testDb.db as Kysely<Database>;
	dir = await mkdtemp(path.join(tmpdir(), "monti-config-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(schemaFile, `export default { locales: ["ko"], collections: {} };\n`);
	await writeFile(configFile, originalText);
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true });
});

it("CFG-GET-1 현재 사이트 설정을 돌려준다", async () => {
	const monti = montiOf(false);

	// CFG-GET-1.1
	expect(await monti.config.get({})).toEqual({ name: "Monti Blog", dev: false });
});

it("CFG-GET-2 조회해서 받은 설정을 고쳐도 운영 서버가 개발 모드로 바뀌지 않는다", async () => {
	const monti = montiOf(false);
	const received = await monti.config.get({});
	received.dev = true;

	const update = monti.config.update({ name: newName });

	// CFG-GET-2.1
	await expect(update).rejects.toMatchObject({ code: "FORBIDDEN" });
	// CFG-GET-2.2
	expect((await monti.config.get({})).dev).toBe(false);
});

it("CFG-GET-3 preview가 설정된 사이트에서는 config.get이 preview 사본과 previewCollections를 함께 돌려주고, JSON 직렬화 결과에서는 preview를 제외해 콜백을 실행하지 않으며, 미설정 사이트에서는 두 키를 생략한다", async () => {
	const memo = (entry: PreviewEntry) => `/notes/${entry.slug}`;
	const toJSON = vi.fn(() => "/json");
	const preview = { post: "/posts/:slug", memo, toJSON, ignored: undefined };
	const monti = montiOf(false, preview);
	const received = await monti.config.get({});
	const json = JSON.parse(JSON.stringify(received));
	const original = { preview: { ...received.preview }, previewCollections: [...(received.previewCollections ?? [])] };
	Object.assign(received.preview ?? {}, { post: "/changed" });
	received.previewCollections?.push("changed");
	const again = await monti.config.get({});
	const plain = await montiOf(false).config.get({});

	// CFG-GET-3.1
	expect(original).toEqual({ preview, previewCollections: ["post", "memo", "toJSON"] });
	// CFG-GET-3.2
	expect({ preview: again.preview, previewCollections: again.previewCollections }).toEqual(original);
	// CFG-GET-3.3
	expect(["preview" in plain, "previewCollections" in plain]).toEqual([false, false]);
	// CFG-GET-3.4
	expect(toJSON).not.toHaveBeenCalled();
	// CFG-GET-3.4
	expect(json).toEqual({ name: "Monti Blog", dev: false, previewCollections: ["post", "memo", "toJSON"] });
});

it("CFG-UPD-1 개발 서버에서 사이트 이름을 바꾸고 설정 파일에 기록한다", async () => {
	const monti = montiOf(true);

	const output = await monti.config.update({ name: newName });

	// CFG-UPD-1.1
	expect(output.name).toBe(newName);
	// CFG-UPD-1.2
	expect(await monti.config.get({})).toEqual({ name: newName, dev: true });
	// CFG-UPD-1.3
	expect(await nameInFile()).toBe(newName);
	// CFG-UPD-1.4
	expect(await readFile(configFile, "utf8")).toBe(originalText.replace('"Monti Blog"', JSON.stringify(newName)));
});

it("CFG-UPD-2 개발 서버가 아니면 사이트 설정을 수정할 수 없다", async () => {
	const monti = montiOf(false);

	// CFG-UPD-2.1
	await expect(monti.config.update({ name: newName })).rejects.toMatchObject({ code: "FORBIDDEN" });
	// CFG-UPD-2.2
	expect(await monti.config.get({})).toEqual({ name: "Monti Blog", dev: false });
	// CFG-UPD-2.3
	expect(await readFile(configFile, "utf8")).toBe(originalText);
});

it("CFG-UPD-3 트랜잭션이 실패해 롤백되면 설정과 설정 파일은 바뀌지 않는다", async () => {
	const monti = montiOf(true);

	const rollback = new Error("롤백");
	await monti
		.transaction(async (tx) => {
			await tx.config.update({ name: newName });
			throw rollback;
		})
		.catch((error: unknown) => {
			if (error !== rollback) throw error;
		});

	// CFG-UPD-3.1
	expect(await monti.config.get({})).toEqual({ name: "Monti Blog", dev: true });
	// CFG-UPD-3.2
	expect(await readFile(configFile, "utf8")).toBe(originalText);
});

it("CFG-UPD-4 드라이런으로 실행하면 설정과 설정 파일은 바뀌지 않는다", async () => {
	const monti = montiOf(true);

	await monti.dryRun(async (tx) => {
		await tx.config.update({ name: newName });
	});

	// CFG-UPD-4.1
	expect(await monti.config.get({})).toEqual({ name: "Monti Blog", dev: true });
	// CFG-UPD-4.2
	expect(await readFile(configFile, "utf8")).toBe(originalText);
});

it("CFG-UPD-5 큰따옴표가 들어간 사이트 이름으로 바꾼 뒤 다시 이름을 바꿔도 설정 파일이 깨지지 않는다", async () => {
	const monti = montiOf(true);

	await monti.config.update({ name: 'Monti "Quoted" Blog' });
	await monti.config.update({ name: newName });

	// CFG-UPD-5.1
	expect(await readFile(configFile, "utf8")).toBe(originalText.replace('"Monti Blog"', JSON.stringify(newName)));
});

it("CFG-UPD-6 사이트 이름을 빈 문자열로 바꿀 수 없다", async () => {
	const monti = montiOf(true);

	// CFG-UPD-6.1
	await expect(monti.config.update({ name: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// CFG-UPD-6.2
	expect(await monti.config.get({})).toEqual({ name: "Monti Blog", dev: true });
});

it("CFG-UPD-7 사이트 이름을 바꿔도 플러그인 이름은 그대로다", async () => {
	await writeFile(
		configFile,
		`const defineConfig = (config: object) => {
	return config;
};

export default defineConfig({
	plugins: [{ name: "monti-plugin-search" }],
	dev: true, // 개발 서버
	/* 사이트 이름 */ name: 'Monti Blog'
});
`,
	);
	const monti = montiOf(true);

	await monti.config.update({ name: newName });
	const module: { default: MontiConfig & { plugins: { name: string }[] } } = await import(configFile);

	// CFG-UPD-7.1
	expect(module.default.plugins[0]?.name).toBe("monti-plugin-search");
	// CFG-UPD-7.2
	expect(module.default.name).toBe(newName);
});

it("CFG-UPD-8 개발 서버에서 사이트 이름을 동시에 두 번 바꿔도 설정 파일이 깨지지 않고 조회 결과와 일치한다", async () => {
	const monti = montiOf(true);
	const held = gate();

	// 첫 변경을 커밋 직전에 멈춰 두고 두 번째 변경을 시작한다. 두 번째는 첫 변경이 끝나기를 기다려야 한다.
	const first = monti.transaction(async (tx) => {
		await tx.config.update({ name: "가 사이트" });
		await held.pass();
	});
	await held.reached;
	const second = monti.config.update({ name: "나 사이트" });
	try {
		await waitForLockWaits(db, 1);
	} finally {
		held.open();
	}
	const runs = await Promise.allSettled([first, second]);
	const { name } = await monti.config.get({});

	// CFG-UPD-8.1
	expect(runs.map((run) => run.status)).toEqual(["fulfilled", "fulfilled"]);
	// CFG-UPD-8.2
	expect(["가 사이트", "나 사이트"]).toContain(name);
	// CFG-UPD-8.3
	expect(await readFile(configFile, "utf8")).toBe(originalText.replace('"Monti Blog"', JSON.stringify(name)));
});

it("CFG-UPD-9 설정 파일에 사이트 이름이 글자 그대로 적혀 있지 않으면 이름을 바꿀 수 없다", async () => {
	const variable = `const siteName = "Monti Blog";
export default { name: siteName, dev: true };
`;
	const reference = `const site = { name: "Monti Blog", dev: true };
export default site;
export const plugin = { name: "다른 이름" };
`;
	const sources = [variable, reference];
	const results = [];
	for (const source of sources) {
		await writeFile(configFile, source);
		const monti = montiOf(true);
		const [update] = await Promise.allSettled([monti.config.update({ name: newName })]);
		results.push({ update, config: await monti.config.get({}), file: await readFile(configFile, "utf8") });
	}

	// CFG-UPD-9.1
	expect(results.map(({ update }) => update)).toMatchObject(
		sources.map(() => ({ status: "rejected", reason: { code: "BAD_REQUEST" } })),
	);
	// CFG-UPD-9.2
	expect(results.map(({ config }) => config)).toEqual(sources.map(() => ({ name: "Monti Blog", dev: true })));
	// CFG-UPD-9.3
	expect(results.map(({ file }) => file)).toEqual(sources);
});
