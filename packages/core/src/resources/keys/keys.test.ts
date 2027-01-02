import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../__test__/database";
import { codeOf, overlap } from "../../__test__/race";
import { between } from "../../__test__/time";
import { migrate } from "../../db/migrate";
import { initial } from "../../db/migrations/0001-initial";
import type { Database } from "../../db/types";
import { createMonti } from "../../engine/engine";
import { keyServicesOf } from "../../engine/plugins";
import type { KeyCheckContext, Plugin } from "../../engine/types";
import { createKeys } from "./keys";

let testDb: TestDatabase;
let db: Kysely<Database>;

const SECRET = "test monti secret";

/** `secret`을 암호화 비밀값으로 쓰는 엔진. `null`을 주면 암호화 비밀값이 없다. */
function montiOf(plugins: Plugin[], secret: string | null = SECRET) {
	return createMonti(db, { keys: createKeys(keyServicesOf(plugins), secret ?? undefined).resource }, plugins, {
		schema: { locales: ["ko"], collections: {} },
		config: { name: "Monti Blog", dev: false },
		schemaFile: "unused-schema-file",
		configFile: "unused-config-file",
	});
}

const passing = vi.fn<(secret: string) => Promise<void>>();
const rejecting = vi.fn<(secret: string) => Promise<void>>();
const otherService = vi.fn<(secret: string) => Promise<void>>();

const mailPlugin: Plugin = {
	name: "mail-plugin",
	keyServices: [
		{ service: "storage", check: otherService },
		{ service: "mail", check: passing },
	],
};
const refusingPlugin: Plugin = { name: "refusing-plugin", keyServices: [{ service: "mail", check: rejecting }] };
const servicelessPlugin: Plugin = { name: "serviceless-plugin" };

const mailKey = { service: "mail", name: "Mail", secret: "mail-secret-1234" };
const storageKey = { service: "storage", name: "Storage", secret: "storage-secret-5678" };

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", [initial]);
	db = testDb.db as Kysely<Database>;
	passing.mockReset().mockResolvedValue(undefined);
	rejecting.mockReset().mockRejectedValue(new Error("connection refused"));
});

afterEach(async () => {
	await testDb.drop();
});

async function keyRows() {
	return db.selectFrom("api_keys").selectAll().execute();
}

function byName(a: { name: string }, b: { name: string }): number {
	return a.name < b.name ? -1 : 1;
}

it("KEY-CRT-1 encrypts and stores a key and returns its last four characters", async () => {
	const monti = montiOf([mailPlugin]);

	const before = new Date();
	const output = await monti.keys.create(mailKey);
	const after = new Date();
	const rows = await keyRows();

	// KEY-CRT-1.1
	expect(output).toMatchObject({ id: expect.any(String), service: mailKey.service, name: mailKey.name });
	// KEY-CRT-1.2
	expect(output.last4).toBe("1234");
	// KEY-CRT-1.3
	expect(output).not.toHaveProperty("secret");
	// KEY-CRT-1.4
	expect(rows.map((row) => row.id)).toEqual([output.id]);
	// KEY-CRT-1.5
	expect(rows[0]?.secret).not.toBe(mailKey.secret);
	// KEY-CRT-1.6
	expect(output.created_at).toSatisfy(between(before, after));
});

it("KEY-CRT-2 rejects keys.create with CONFLICT for a name already taken", async () => {
	const monti = montiOf([mailPlugin]);
	await monti.keys.create(mailKey);

	// KEY-CRT-2.1
	await expect(monti.keys.create({ ...storageKey, name: mailKey.name })).rejects.toMatchObject({ code: "CONFLICT" });
	// KEY-CRT-2.2
	expect(await keyRows()).toHaveLength(1);
});

it("KEY-CRT-3 암호화 비밀값이 없으면 키를 저장할 수 없다", async () => {
	const monti = montiOf([mailPlugin], null);

	// KEY-CRT-3.1
	await expect(monti.keys.create(mailKey)).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-CRT-3.2
	expect(await keyRows()).toEqual([]);
});

it("KEY-CRT-4 서비스·이름·비밀값 중 하나라도 빈 문자열이면 키를 저장할 수 없다", async () => {
	const monti = montiOf([mailPlugin]);

	const codes = [
		await codeOf(monti.keys.create({ ...mailKey, service: "" })),
		await codeOf(monti.keys.create({ ...mailKey, name: "" })),
		await codeOf(monti.keys.create({ ...mailKey, secret: "" })),
	];

	// KEY-CRT-4.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST", "BAD_REQUEST"]);
	// KEY-CRT-4.2
	expect(await keyRows()).toEqual([]);
});

it("KEY-CRT-6 플러그인이 등록하지 않은 서비스의 키는 저장할 수 없다", async () => {
	const monti = montiOf([mailPlugin]);

	// KEY-CRT-6.1
	await expect(monti.keys.create({ ...mailKey, service: "telegram" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-CRT-6.2
	expect(await keyRows()).toEqual([]);
});

it("KEY-LST-1 저장된 키들의 원문 비밀값을 제외한 목록을 돌려준다", async () => {
	const monti = montiOf([mailPlugin]);
	const mail = await monti.keys.create(mailKey);
	const storage = await monti.keys.create(storageKey);

	const output = await monti.keys.list({});

	// KEY-LST-1.1
	expect([...output].sort(byName)).toEqual([
		{ id: mail.id, service: "mail", name: "Mail", last4: "1234", base_url: null, created_at: mail.created_at },
		{
			id: storage.id,
			service: "storage",
			name: "Storage",
			last4: "5678",
			base_url: null,
			created_at: storage.created_at,
		},
	]);
	// KEY-LST-1.2
	expect(output.filter((item) => "secret" in item)).toEqual([]);
});

it("KEY-LST-2 서비스를 등록한 플러그인을 빼도 저장된 키를 보고 이름을 바꾸고 지울 수 있다", async () => {
	const { id } = await montiOf([mailPlugin]).keys.create(mailKey);
	const monti = montiOf([]);

	const listed = await monti.keys.list({});
	const renamed = await monti.keys.update({ id, name: "Old mail" });
	await monti.keys.delete({ id });

	// KEY-LST-2.1
	expect(listed.map((key) => [key.id, key.service])).toEqual([[id, "mail"]]);
	// KEY-LST-2.2
	expect(renamed.name).toBe("Old mail");
	// KEY-LST-2.3
	expect(await keyRows()).toEqual([]);
});

it("KEY-UPD-1 changes both the name and the secret when keys.update gets a new secret", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);

	const output = await monti.keys.update({ id, name: "Mail renamed", secret: "new-secret-9999" });
	const rows = await keyRows();
	await monti.keys.check({ id });

	// KEY-UPD-1.1
	expect(output.name).toBe("Mail renamed");
	// KEY-UPD-1.2
	expect(output.last4).toBe("9999");
	// KEY-UPD-1.3
	expect(rows.map((row) => [row.name, row.last4])).toEqual([["Mail renamed", "9999"]]);
	// KEY-UPD-1.4
	expect(passing.mock.calls).toEqual([["new-secret-9999"]]);
});

it("KEY-UPD-2 changes only the name and keeps the secret when keys.update gets no secret", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);

	const output = await monti.keys.update({ id, name: "Mail renamed" });
	const rows = await keyRows();
	await monti.keys.check({ id });

	// KEY-UPD-2.1
	expect(output.name).toBe("Mail renamed");
	// KEY-UPD-2.2
	expect(output.last4).toBe("1234");
	// KEY-UPD-2.3
	expect(rows.map((row) => row.name)).toEqual(["Mail renamed"]);
	// KEY-UPD-2.4
	expect(passing.mock.calls).toEqual([[mailKey.secret]]);
});

it("KEY-UPD-3 rejects keys.update with CONFLICT for a name another key has", async () => {
	const monti = montiOf([mailPlugin]);
	await monti.keys.create(mailKey);
	const second = await monti.keys.create(storageKey);

	// KEY-UPD-3.1
	await expect(monti.keys.update({ id: second.id, name: mailKey.name })).rejects.toMatchObject({ code: "CONFLICT" });
	const rows = await db.selectFrom("api_keys").select("name").where("id", "=", second.id).execute();
	// KEY-UPD-3.2
	expect(rows.map((row) => row.name)).toEqual([storageKey.name]);
});

it("KEY-UPD-4 rejects keys.update with NOT_FOUND for an id that does not exist", async () => {
	const monti = montiOf([]);

	// KEY-UPD-4.1
	await expect(monti.keys.update({ id: "no-such-key", name: "Mail" })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

it("KEY-UPD-5 암호화 비밀값이 없으면 저장된 키의 비밀값을 바꿀 수 없다", async () => {
	const stored = await montiOf([mailPlugin]).keys.create(mailKey);
	const before = await keyRows();
	const monti = montiOf([mailPlugin], null);

	// KEY-UPD-5.1
	await expect(
		monti.keys.update({ id: stored.id, name: "Mail renamed", secret: "new-secret-9999" }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-UPD-5.2
	expect(await keyRows()).toEqual(before);
});

it("KEY-UPD-6 이름이나 비밀값을 빈 문자열로 바꿀 수 없다", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);
	const before = await keyRows();

	const codes = [
		await codeOf(monti.keys.update({ id, name: "" })),
		await codeOf(monti.keys.update({ id, name: mailKey.name, secret: "" })),
	];

	// KEY-UPD-6.1
	expect(codes).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// KEY-UPD-6.2
	expect(await keyRows()).toEqual(before);
});

it("KEY-DEL-1 deletes only the key of the given id", async () => {
	const monti = montiOf([mailPlugin]);
	const first = await monti.keys.create(mailKey);
	const second = await monti.keys.create(storageKey);

	await monti.keys.delete({ id: first.id });

	// KEY-DEL-1.1
	expect((await keyRows()).map((row) => row.id)).toEqual([second.id]);
});

it("KEY-DEL-2 rejects keys.delete with NOT_FOUND for an id that does not exist", async () => {
	const monti = montiOf([]);

	// KEY-DEL-2.1
	await expect(monti.keys.delete({ id: "no-such-key" })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

it("KEY-CHK-1 runs the plugin's check function with the given service and secret", async () => {
	const monti = montiOf([mailPlugin]);

	const output = await monti.keys.check({ service: "mail", secret: "typed-secret" });

	// KEY-CHK-1.1
	expect(passing.mock.calls).toEqual([["typed-secret"]]);
	// KEY-CHK-1.2
	expect(output).toEqual({ ok: true });
});

it("KEY-CHK-2 decrypts the stored secret and runs the check function for a stored key's id", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);

	const output = await monti.keys.check({ id });

	// KEY-CHK-2.1
	expect(passing.mock.calls).toEqual([[mailKey.secret]]);
	// KEY-CHK-2.2
	expect(output).toEqual({ ok: true });
});

it("KEY-CHK-3 rejects keys.check with BAD_REQUEST when the check function rejects", async () => {
	const monti = montiOf([refusingPlugin]);

	// KEY-CHK-3.1
	await expect(monti.keys.check({ service: "mail", secret: "typed-secret" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
});

it("KEY-CHK-4 rejects keys.check with NOT_FOUND for a service no plugin registers", async () => {
	const monti = montiOf([servicelessPlugin]);

	// KEY-CHK-4.1
	await expect(monti.keys.check({ service: "mail", secret: "typed-secret" })).rejects.toMatchObject({
		code: "NOT_FOUND",
	});
});

it("KEY-CHK-5 rejects keys.check with NOT_FOUND for an id that does not exist", async () => {
	const monti = montiOf([mailPlugin]);

	// KEY-CHK-5.1
	await expect(monti.keys.check({ id: "no-such-key" })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

it("KEY-CHK-6 암호화 비밀값이 없으면 저장된 키 ID로 연결을 확인할 수 없다", async () => {
	const stored = await montiOf([mailPlugin]).keys.create(mailKey);
	const monti = montiOf([mailPlugin], null);

	// KEY-CHK-6.1
	await expect(monti.keys.check({ id: stored.id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
});

it("KEY-CRT-5 같은 이름으로 키를 동시에 두 번 만들면 한 건만 성공하고 나머지는 거절된다", async () => {
	const monti = montiOf([mailPlugin]);

	// 첫 생성을 커밋 직전에 멈춰 두고 두 번째 생성을 시작한다.
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				const created = await tx.keys.create(mailKey);
				await hold();
				return created;
			}),
		() => monti.keys.create({ ...mailKey, secret: "other-secret-0000" }),
	);

	// KEY-CRT-5.1
	expect([first.code, second.code].sort()).toEqual(["CONFLICT", null]);
	// KEY-CRT-5.2
	expect((await keyRows()).filter((row) => row.name === mailKey.name)).toHaveLength(1);
});

it("KEY-CHK-7 저장할 때와 다른 암호화 비밀값으로는 저장된 키의 연결을 확인할 수 없다", async () => {
	const [firstSecret, secondSecret] = ["first monti secret", "second monti secret"];
	const stored = await montiOf([mailPlugin], firstSecret).keys.create(mailKey);
	const monti = montiOf([mailPlugin], secondSecret);

	const error = await monti.keys.check({ id: stored.id }).then(
		() => undefined,
		(thrown: { code?: string; message?: string; details?: unknown }) => thrown,
	);
	const shown = JSON.stringify({ message: error?.message, details: error?.details });

	// KEY-CHK-7.1
	expect(error?.code).toBe("BAD_REQUEST");
	// KEY-CHK-7.2
	expect(passing).not.toHaveBeenCalled();
	// KEY-CHK-7.3
	expect([mailKey.secret, firstSecret, secondSecret].filter((secret) => shown.includes(secret))).toEqual([]);
});

it("KEY-SRV-1 플러그인들이 등록한 키 서비스의 이름과 설명, 등록한 플러그인을 등록 순서대로 돌려준다", async () => {
	const aiPlugin: Plugin = {
		name: "ai-plugin",
		keyServices: [{ service: "openai", label: "OpenAI", description: "글쓰기에 쓴다", check: passing }],
	};
	const monti = montiOf([aiPlugin, servicelessPlugin, mailPlugin]);

	const output = await monti.keys.services({});

	// KEY-SRV-1.1
	expect(output).toEqual([
		{ service: "openai", label: "OpenAI", description: "글쓰기에 쓴다", plugin: "ai-plugin" },
		{ service: "storage", label: "storage", plugin: "mail-plugin" },
		{ service: "mail", label: "mail", plugin: "mail-plugin" },
	]);
	// KEY-SRV-1.2
	expect(output.filter((item) => "check" in item)).toEqual([]);
});

it("KEY-SRV-2 표시 이름과 설명이 공백뿐이면 서비스 식별자를 이름으로 쓰고 설명은 넣지 않는다", async () => {
	const blank: Plugin = {
		name: "blank-plugin",
		keyServices: [{ service: "mail", label: "  ", description: " ", check: passing }],
	};

	const output = await montiOf([blank]).keys.services({});

	// KEY-SRV-2.1
	expect(output).toStrictEqual([{ service: "mail", label: "mail", plugin: "blank-plugin" }]);
});

it("KEY-SRV-3 돌려받은 서비스 목록을 고쳐도 등록된 서비스는 바뀌지 않는다", async () => {
	const monti = montiOf([mailPlugin]);
	const before = await monti.keys.services({});
	const received = await monti.keys.services({});

	for (const item of received) item.service = "changed";
	received.pop();

	// KEY-SRV-3.1
	expect(await monti.keys.services({})).toEqual(before);
	// KEY-SRV-3.2
	expect(await monti.keys.check({ service: "mail", secret: "typed-secret" })).toEqual({ ok: true });
});

const compatible = vi.fn<(secret: string, context?: KeyCheckContext) => Promise<void>>();
const compatiblePlugin: Plugin = {
	name: "compatible-plugin",
	keyServices: [
		{ service: "compatible", label: "호환", baseUrl: true, check: compatible },
		{ service: "mail", check: passing },
	],
};
const BASE_URL = "https://api.moonshot.ai/v1";
const compatibleKey = { service: "compatible", name: "Kimi", secret: "kimi-secret-9f2A", base_url: BASE_URL };

/** 공개 `https:` API 주소가 아닌 값들. */
const UNSAFE_URLS = [
	...[
		"",
		"  ",
		"api.moonshot.ai/v1",
		"http://api.moonshot.ai/v1",
		"https://user@api.moonshot.ai/v1",
		"https://:pass@api.moonshot.ai/v1",
	],
	...["https://api.moonshot.ai/v1?a=1", "https://api.moonshot.ai/v1?", "https://api.moonshot.ai/v1#a"],
	// 마지막 주소는 적은 글자 수는 짧지만 정리하면 한글이 `%` 표기로 늘어나 2,048자를 넘는다.
	...["https://api.moonshot.ai:0/v1", `https://api.moonshot.ai/${"가".repeat(260)}`],
	...["127.0.0.1", "0x7f.1", "0.0.0.0", "10.0.0.1", "172.16.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1"]
		.concat(["224.0.0.1", "[::]", "[::1]", "[::ffff:127.0.0.1]", "[::ffff:8.8.8.8]", "[fd00::1]", "[fe80::1]"])
		.concat(["[ff02::1]", "localhost", "localhost.", "api.localhost", "printer.local"])
		.map((host) => `https://${host}/v1`),
];

/** `action`을 차례로 실행해 오류 코드들을 모은다. */
async function codesOf<T>(items: readonly T[], action: (item: T) => Promise<unknown>) {
	const codes: unknown[] = [];
	for (const item of items) codes.push(await codeOf(action(item)));
	return codes;
}

it("KEY-URL-1 키마다 API 주소를 받는 서비스의 키는 주소를 정리해 함께 저장하고 고친다", async () => {
	const monti = montiOf([compatiblePlugin]);

	const created = await monti.keys.create({ ...compatibleKey, base_url: " https://API.moonshot.ai/v1// " });
	const plain = await monti.keys.create(mailKey);
	const renamed = await monti.keys.update({ id: created.id, name: "Kimi 작업용" });
	const kept = await monti.keys.update({ id: created.id, name: "Kimi 작업용", base_url: ` ${BASE_URL}/ ` });
	const moved = await monti.keys.update({
		id: created.id,
		name: "Kimi 작업용",
		secret: "kimi-secret-8888",
		base_url: "https://8.8.8.8:8443/",
	});
	const listed = await monti.keys.list({});

	// KEY-URL-1.1
	expect([created.base_url, plain.base_url]).toEqual([BASE_URL, null]);
	// KEY-URL-1.2
	expect([renamed, kept]).toEqual(Array.from({ length: 2 }, () => ({ ...created, name: "Kimi 작업용" })));
	// KEY-URL-1.3
	expect(moved).toEqual({ ...renamed, last4: "8888", base_url: "https://8.8.8.8:8443" });
	// KEY-URL-1.4
	expect(listed.find(({ id }) => id === created.id)).toEqual(moved);
});

it("KEY-URL-2 연결 확인 함수가 새로 입력한 비밀 키는 입력한 주소와, 저장된 비밀 키는 저장된 주소와 함께 받는다", async () => {
	compatible.mockReset().mockResolvedValue(undefined);
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(compatibleKey);

	await monti.keys.check({ service: "compatible", secret: "typed-secret", base_url: `${BASE_URL}/` });
	await monti.keys.check({ id });

	// KEY-URL-2.1
	expect(compatible.mock.calls).toEqual([
		["typed-secret", { baseUrl: BASE_URL }],
		[compatibleKey.secret, { baseUrl: BASE_URL }],
	]);
});

it("KEY-URL-3 주소를 받는 서비스만 서비스 목록에서 그렇다고 알린다", async () => {
	// KEY-URL-3.1
	expect(await montiOf([compatiblePlugin]).keys.services({})).toStrictEqual([
		{ service: "compatible", label: "호환", baseUrl: true, plugin: "compatible-plugin" },
		{ service: "mail", label: "mail", plugin: "compatible-plugin" },
	]);
});

it("KEY-URL-4 주소를 받는 서비스의 키는 주소 없이 만들거나 확인할 수 없다", async () => {
	compatible.mockReset().mockResolvedValue(undefined);
	const monti = montiOf([compatiblePlugin]);
	const { base_url: _, ...withoutUrl } = compatibleKey;

	// KEY-URL-4.1
	expect([
		await codeOf(monti.keys.create(withoutUrl)),
		await codeOf(monti.keys.check({ service: "compatible", secret: "typed-secret" })),
	]).toEqual(["BAD_REQUEST", "BAD_REQUEST"]);
	// KEY-URL-4.2
	expect([await keyRows(), compatible.mock.calls]).toEqual([[], []]);
});

it("KEY-URL-5 공개 https 주소가 아니면 키를 만들거나 고치거나 확인할 수 없다", async () => {
	compatible.mockReset().mockResolvedValue(undefined);
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(compatibleKey);
	const before = await keyRows();

	const codes = {
		create: await codesOf(UNSAFE_URLS, (base_url) =>
			monti.keys.create({ ...compatibleKey, name: "다른 키", base_url }),
		),
		update: await codesOf(UNSAFE_URLS, (base_url) =>
			monti.keys.update({ id, name: "바꾼 이름", secret: "typed-secret", base_url }),
		),
		check: await codesOf(UNSAFE_URLS, (base_url) =>
			monti.keys.check({ service: "compatible", secret: "typed-secret", base_url }),
		),
		checkStored: await codesOf(UNSAFE_URLS, (base_url) => monti.keys.check({ id, base_url })),
	};
	const refused = UNSAFE_URLS.map(() => "BAD_REQUEST");

	// KEY-URL-5.1
	expect(codes).toEqual({ create: refused, update: refused, check: refused, checkStored: refused });
	// KEY-URL-5.2
	expect([await keyRows(), compatible.mock.calls]).toEqual([before, []]);
});

it("KEY-URL-6 주소를 받지 않는 서비스의 키에는 주소를 줄 수 없다", async () => {
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(mailKey);
	const orphaned = montiOf([]);
	const before = await keyRows();

	// KEY-URL-6.1
	expect([
		await codeOf(monti.keys.create({ ...mailKey, name: "다른 키", base_url: BASE_URL })),
		await codeOf(monti.keys.update({ id, name: "바꾼 이름", secret: "typed-secret", base_url: BASE_URL })),
		await codeOf(monti.keys.check({ service: "mail", secret: "typed-secret", base_url: BASE_URL })),
		await codeOf(monti.keys.check({ id, base_url: BASE_URL })),
		await codeOf(orphaned.keys.update({ id, name: "바꾼 이름", secret: "typed-secret", base_url: BASE_URL })),
	]).toEqual(Array.from({ length: 5 }, () => "BAD_REQUEST"));
	// KEY-URL-6.2
	expect([await keyRows(), passing.mock.calls]).toEqual([before, []]);
});

it("KEY-URL-7 비밀 키를 다시 입력하지 않으면 저장된 키의 API 주소를 바꿀 수 없다", async () => {
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(compatibleKey);
	const before = await keyRows();

	// KEY-URL-7.1
	await expect(
		monti.keys.update({ id, name: "바꾼 이름", base_url: "https://attacker.example/v1" }),
	).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// KEY-URL-7.2
	expect(await keyRows()).toEqual(before);
});

it("KEY-URL-8 저장된 키를 다른 API 주소로 확인할 수 없다", async () => {
	compatible.mockReset().mockResolvedValue(undefined);
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(compatibleKey);

	// KEY-URL-8.1
	await expect(monti.keys.check({ id, base_url: "https://attacker.example/v1" })).rejects.toMatchObject({
		code: "BAD_REQUEST",
	});
	// KEY-URL-8.2
	expect(compatible).not.toHaveBeenCalled();
});

it("KEY-URL-9 주소와 비밀 키를 함께 바꾸는 중에 옛 주소로 저장해도 새 비밀 키가 옛 주소와 짝지어지지 않는다", async () => {
	const monti = montiOf([compatiblePlugin]);
	const { id } = await monti.keys.create(compatibleKey);
	const moved = { name: "옮긴 키", base_url: "https://api.moonshot.cn/v1" };

	// 주소와 비밀 키를 바꾸는 수정을 커밋 직전에 멈춰 두고, 옛 주소를 그대로 보내는 수정을 시작한다.
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.keys.update({ id, ...moved, secret: "moved-secret-7777" });
				await hold();
			}),
		() => monti.keys.update({ id, name: "옛 화면", base_url: BASE_URL }),
	);

	// KEY-URL-9.1
	expect([first.code, second.code]).toEqual([null, "BAD_REQUEST"]);
	// KEY-URL-9.2
	expect(await keyRows()).toMatchObject([{ ...moved, last4: "7777" }]);
});

const OTHER_URL = "https://api.moonshot.cn/v1";
const storagePlugin: Plugin = { name: "storage-plugin", keyServices: [{ service: "storage", check: otherService }] };

it("KEY-UPD-8 새 비밀값과 함께 다른 서비스를 주면 키의 서비스를 바꾼다", async () => {
	compatible.mockReset().mockResolvedValue(undefined);
	const monti = montiOf([compatiblePlugin]);
	const { id, created_at } = await monti.keys.create(mailKey);

	const moved = { service: "compatible", name: "Kimi", base_url: BASE_URL };
	const addressed = await monti.keys.update({ id, ...moved, secret: "moved-secret-7777" });
	await monti.keys.check({ id });
	const returned = await monti.keys.update({ id, service: "mail", name: "Mail", secret: "mail-secret-8888" });
	await monti.keys.check({ id });

	// KEY-UPD-8.1
	expect(addressed).toEqual({ id, created_at, ...moved, last4: "7777" });
	// KEY-UPD-8.2
	expect(returned).toEqual({ id, created_at, service: "mail", name: "Mail", last4: "8888", base_url: null });
	// KEY-UPD-8.3
	expect([compatible.mock.calls, passing.mock.calls]).toEqual([
		[["moved-secret-7777", { baseUrl: BASE_URL }]],
		[["mail-secret-8888"]],
	]);
});

it("KEY-UPD-9 비밀값을 다시 입력하지 않으면 저장된 키의 서비스를 바꿀 수 없다", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);
	const before = await keyRows();

	const code = await codeOf(monti.keys.update({ id, service: "storage", name: "바꾼 이름" }));
	const refused = await keyRows();
	await monti.keys.update({ id, service: "mail", name: "새 이름" });

	// KEY-UPD-9.1
	expect(code).toBe("BAD_REQUEST");
	// KEY-UPD-9.2
	expect(refused).toEqual(before);
	// KEY-UPD-9.3
	expect(await keyRows()).toEqual(before.map((row) => ({ ...row, name: "새 이름" })));
});

it("KEY-UPD-10 등록되지 않은 서비스나 주소가 맞지 않는 서비스로는 바꿀 수 없다", async () => {
	const monti = montiOf([compatiblePlugin, storagePlugin]);
	const plain = await monti.keys.create(mailKey);
	const addressed = await monti.keys.create(compatibleKey);
	const before = await keyRows();
	const typed = { name: "바꾼 이름", secret: "typed-secret" };

	// KEY-UPD-10.1
	expect(
		await codesOf(
			[
				{ id: plain.id, service: "no-such-service" },
				{ id: plain.id, service: "" },
				{ id: plain.id, service: "compatible" },
				{ id: plain.id, service: "compatible", base_url: "https://localhost/v1" },
				{ id: plain.id, service: "storage", base_url: OTHER_URL },
				{ id: addressed.id, service: "mail", base_url: BASE_URL },
			],
			(input) => monti.keys.update({ ...typed, ...input }),
		),
	).toEqual(Array.from({ length: 6 }, () => "BAD_REQUEST"));
	// KEY-UPD-10.2
	expect(await keyRows()).toEqual(before);
});

it("KEY-UPD-11 서비스와 비밀 키를 함께 바꾸는 중에 옛 서비스로 저장해도 새 비밀 키가 옛 서비스와 짝지어지지 않는다", async () => {
	const monti = montiOf([mailPlugin]);
	const { id } = await monti.keys.create(mailKey);
	const moved = { service: "storage", name: "옮긴 키" };

	// 서비스와 비밀 키를 바꾸는 수정을 커밋 직전에 멈춰 두고, 옛 서비스를 그대로 보내는 수정을 시작한다.
	const [first, second] = await overlap(
		db,
		(hold) =>
			monti.transaction(async (tx) => {
				await tx.keys.update({ id, ...moved, secret: "moved-secret-7777" });
				await hold();
			}),
		() => monti.keys.update({ id, service: "mail", name: "옛 화면" }),
	);

	// KEY-UPD-11.1
	expect([first.code, second.code]).toEqual([null, "BAD_REQUEST"]);
	// KEY-UPD-11.2
	expect(await keyRows()).toMatchObject([{ ...moved, last4: "7777" }]);
});
