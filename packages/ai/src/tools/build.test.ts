import { tmpdir } from "node:os";
import path from "node:path";
import {
	type Database,
	defineEffect,
	defineRead,
	defineWrite,
	type Plugin,
	type Schema,
	startMonti,
} from "@monti-cms/core";
import { asSchema, type ToolSet } from "ai";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { z } from "zod";
import { createTestDatabase, type TestDatabase } from "../__test__/database";
import { buildTools } from "./build";

const schema: Schema = { locales: ["ko"], collections: { posts: { fields: {} } } };

let testDb: TestDatabase;

beforeAll(async () => {
	testDb = await createTestDatabase();
});

afterAll(async () => {
	await testDb.drop();
});

/** 테스트 DB 위에 `plugins`를 더해 조립한 `monti`. 명세와 플러그인 작업만 쓰므로 마이그레이션하지 않는다. */
function start(plugins: Plugin[] = []) {
	const dir = tmpdir();
	return startMonti({
		db: testDb.db as Kysely<Database>,
		schema,
		config: { name: "테스트 사이트", plugins },
		schemaFile: path.join(dir, "monti.schema.ts"),
		configFile: path.join(dir, "monti.config.ts"),
	});
}

/** 읽기·쓰기·외부 효과 작업과 민감한 읽기 작업을 가진 `notes` 리소스. */
const notesPlugin: Plugin = {
	name: "notes-plugin",
	operations: {
		notes: {
			list: defineRead({ input: z.object({}), run: async () => [] }),
			create: defineWrite({ input: z.object({ title: z.string() }), run: async (input) => input }),
			send: defineEffect({ input: z.object({ id: z.string() }), run: async (input) => input }),
			secret: defineRead({ input: z.object({}), sensitive: true, run: async () => "비밀" }),
		},
	},
};

/** 일반 값과 함수, 자기 자신을 가리키는 순환 참조가 섞인 객체를 돌려주는 읽기 작업. */
const snapshotPlugin: Plugin = {
	name: "snapshot-plugin",
	operations: {
		snapshots: {
			get: defineRead({
				input: z.object({}),
				run: async () => {
					const value: Record<string, unknown> = { title: "첫 메모", count: 2, tags: ["a", "b"], nested: { ok: true } };
					value.format = () => "형식";
					value.self = value;
					return value;
				},
			}),
		},
	},
};

/** 변환하면 둘 다 `foo_bar_baz`가 되는 두 작업. */
const collidingPlugin: Plugin = {
	name: "colliding-plugin",
	operations: {
		foo_bar: { baz: defineRead({ input: z.object({}), run: async () => null }) },
		foo: { bar_baz: defineRead({ input: z.object({}), run: async () => null }) },
	},
};

/** `run`이 던진 오류의 `code`, 던지지 않으면 null. */
function thrownCode(run: () => unknown): string | null {
	try {
		run();
		return null;
	} catch (error) {
		return (error as { code: string }).code;
	}
}

/** 도구마다 입력 JSON Schema. */
async function inputSchemas(tools: ToolSet): Promise<Record<string, Record<string, unknown>>> {
	const pairs = await Promise.all(
		Object.entries(tools).map(async ([name, tool]) => [name, await asSchema(tool.inputSchema).jsonSchema] as const),
	);
	return Object.fromEntries(pairs);
}

it("AI-TL-1 민감하지 않은 코어·플러그인 작업을 AI 도구로 만들고 종류별 승인 정책을 붙인다", () => {
	const monti = start([notesPlugin]);
	const nameOf = (operation: { name: string }) => operation.name.replace(".", "_");
	const visible = monti.spec().filter((operation) => operation.sensitive !== true);
	const sensitive = monti
		.spec()
		.filter((operation) => operation.sensitive === true)
		.map(nameOf);

	const { tools, toolApproval } = buildTools(monti);

	const names = Object.keys(tools);
	const reads = visible.filter((operation) => operation.kind === "read").map(nameOf);
	const changes = visible.filter((operation) => operation.kind !== "read").map(nameOf);
	// AI-TL-1.1
	expect(names).toEqual(
		expect.arrayContaining(["entries_get", "trash_delete", "notes_list", "notes_create", "notes_send"]),
	);
	// AI-TL-1.1
	expect([...names].sort()).toEqual(visible.map(nameOf).sort());
	// AI-TL-1.2
	expect({
		sensitive,
		built: [...names, ...Object.keys(toolApproval)].filter((name) => sensitive.includes(name)),
	}).toEqual({
		sensitive: expect.arrayContaining(["notes_secret", "keys_create", "keys_services", "session_get"]),
		built: [],
	});
	// AI-TL-1.3
	expect(reads.map((name) => toolApproval[name])).toEqual(reads.map(() => "not-applicable"));
	// AI-TL-1.4
	expect(changes.map((name) => toolApproval[name])).toEqual(changes.map(() => "user-approval"));
});

it("AI-TL-2 exclude에 적은 개별 작업과 리소스 전체는 도구 목록에서 빠진다", () => {
	const monti = start();

	const { tools, toolApproval } = buildTools(monti, { exclude: ["trash.delete", "templates.*"] });

	const names = [...Object.keys(tools), ...Object.keys(toolApproval)];
	// AI-TL-2.1
	expect({
		deleted: names.includes("trash_delete"),
		listed: "trash_list" in tools && "trash_list" in toolApproval,
	}).toEqual({ deleted: false, listed: true });
	// AI-TL-2.2
	expect(names.filter((name) => name.startsWith("templates_"))).toEqual([]);
});

it("AI-TL-3 최상위가 anyOf·oneOf인 스키마도 모든 공급자가 받는 객체 스키마로 변환한다", async () => {
	const monti = start();

	const { tools, toolApproval } = buildTools(monti);

	const schemas = await inputSchemas(tools);
	const invalid = Object.entries(schemas)
		.filter(([, input]) => input.type !== "object" || "anyOf" in input || "oneOf" in input)
		.map(([name]) => name);
	// AI-TL-3.1
	expect({ hasEntriesGet: "entries_get" in schemas, invalid }).toEqual({ hasEntriesGet: true, invalid: [] });
	// AI-TL-3.2
	expect(Object.keys(schemas.entries_get?.properties ?? {})).toEqual(
		expect.arrayContaining(["collection", "id", "locale", "slug"]),
	);
	const names = ["entries_publish", "entries_unpublish"] as const;
	// AI-TL-3.3
	expect(names.map((name) => schemas[name].required)).toEqual(
		names.map(() => expect.arrayContaining(["id", "locale", "expected_version", "expected_published_version"])),
	);
	const versionProps = (properties: unknown) => {
		const input = Object(properties);
		return { version: input.expected_version, published: input.expected_published_version };
	};
	// AI-TL-3.4
	expect(names.map((name) => versionProps(schemas[name].properties))).toEqual(
		names.map((name) =>
			versionProps(monti.spec().find((spec) => spec.name === name.replace("_", "."))?.input.properties),
		),
	);
	// AI-TL-3.5
	expect(names.map((name) => toolApproval[name])).toEqual(["user-approval", "user-approval"]);
});

it("AI-TL-4 도구 실행 결과에 함수나 순환 참조가 섞여 있어도 안전하게 직렬화해 돌려준다", async () => {
	const monti = start([snapshotPlugin]);
	const { tools } = buildTools(monti);

	const result = await tools.snapshots_get?.execute?.({}, { toolCallId: "call-1", messages: [], context: {} });

	// AI-TL-4.1
	expect(() => JSON.stringify(result)).not.toThrow();
	// AI-TL-4.2
	expect(result).toStrictEqual({ title: "첫 메모", count: 2, tags: ["a", "b"], nested: { ok: true } });
});

it("AI-TL-5 exclude에 명세에 없는 작업 이름이나 잘못된 와일드카드를 적으면 거절한다", () => {
	const monti = start();

	const missingAction = thrownCode(() => buildTools(monti, { exclude: ["entries.nonexistent"] }));
	const missingResource = thrownCode(() => buildTools(monti, { exclude: ["unknown.*"] }));
	const invalidWildcard = thrownCode(() => buildTools(monti, { exclude: ["entries.*.typo"] }));

	// AI-TL-5.1
	expect(missingAction).toBe("BAD_REQUEST");
	// AI-TL-5.2
	expect(missingResource).toBe("BAD_REQUEST");
	// AI-TL-5.3
	expect(invalidWildcard).toBe("BAD_REQUEST");
});

it("AI-TL-6 서로 다른 두 작업의 변환된 도구 이름이 겹치면 거절한다", () => {
	const monti = start([collidingPlugin]);

	const code = thrownCode(() => buildTools(monti));

	// AI-TL-6.1
	expect(code).toBe("BAD_REQUEST");
});
