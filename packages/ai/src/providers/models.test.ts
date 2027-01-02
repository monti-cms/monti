import { Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { coreMigrations, type Database, migrate, startMonti } from "@monti-cms/core";
import { generateText } from "ai";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { keyServicesPlugin } from "../__test__/ai";
import { codeOf, createTestDatabase, type TestDatabase } from "../__test__/database";
import { deferred, exposes, type FakeLlm, modelListBody, secretOf, sentOf, startFakeLlm } from "../__test__/fake-llm";
import { openTlsWeb } from "../__test__/tls-web";
import { createAiKeyServices } from "./adapters";
import { listModels, storedModel } from "./models";

let testDb: TestDatabase;
let db: Kysely<Database>;
let monti: ReturnType<typeof startMonti>;
let fake: FakeLlm;

beforeEach(async () => {
	testDb = await createTestDatabase();
	db = testDb.db as Kysely<Database>;
	await migrate(testDb.db, "@monti-cms/core", coreMigrations);
	const dir = tmpdir();
	monti = startMonti({
		db,
		schema: { locales: ["ko"], collections: {} },
		config: { name: "테스트 사이트", plugins: [keyServicesPlugin] },
		schemaFile: path.join(dir, "monti.schema.ts"),
		configFile: path.join(dir, "monti.config.ts"),
		secret: "테스트 암호화 비밀값",
	});
	fake = await startFakeLlm();
});

afterEach(async () => {
	await fake.close();
	await testDb.drop();
});

/** `service` 서비스의 키를 비밀값 `secret`으로 저장하고 그 `id`를 돌려준다. */
async function createKey(service: string, secret = `sk-${service}-stored`): Promise<string> {
	const key = await monti.keys.create({ service, name: `${service} 키`, secret });
	return key.id;
}

/** `keyId`의 모델 목록을 대역 서버를 거쳐 조회한다. */
function list(keyId: string, signal?: AbortSignal) {
	return listModels({ db, monti, keyId, signal, fetch: fake.fetch });
}

it("AI-MDL-1 저장된 키 ID로 해당 공급자 API에서 모델 목록을 매 호출마다 직접 조회한다", async () => {
	let models: { id: string; name?: string }[] = [
		{ id: "model-a", name: "모델 A" },
		{ id: "model-b", name: "모델 B" },
	];
	fake.reply((request) => ({
		status: 200,
		body: modelListBody(
			request.url.host,
			request.url.host === "generativelanguage.googleapis.com"
				? [{ id: "model-a", name: "모델 A" }, { id: "model-b" }]
				: models,
		),
	}));
	const keyIds = {
		openai: await createKey("openai"),
		anthropic: await createKey("anthropic"),
		google: await createKey("google"),
		openrouter: await createKey("openrouter"),
	};
	const lists = {
		openai: await list(keyIds.openai),
		anthropic: await list(keyIds.anthropic),
		google: await list(keyIds.google),
		openrouter: await list(keyIds.openrouter),
	};
	const firstRequests = fake.requests.map(sentOf);
	models = [{ id: "model-c", name: "모델 C" }];
	const again = await list(keyIds.anthropic);

	// AI-MDL-1.1
	expect(lists).toEqual({
		openai: [{ id: "model-a" }, { id: "model-b" }],
		anthropic: [
			{ id: "model-a", name: "모델 A" },
			{ id: "model-b", name: "모델 B" },
		],
		google: [{ id: "model-a", name: "모델 A" }, { id: "model-b" }],
		openrouter: [
			{ id: "model-a", name: "모델 A" },
			{ id: "model-b", name: "모델 B" },
		],
	});
	// AI-MDL-1.2
	expect(firstRequests).toEqual([
		{
			url: "https://api.openai.com/v1/models",
			method: "GET",
			authorization: "Bearer sk-openai-stored",
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": null,
		},
		{
			url: "https://api.anthropic.com/v1/models",
			method: "GET",
			authorization: null,
			"x-api-key": "sk-anthropic-stored",
			"anthropic-version": "2023-06-01",
			"x-goog-api-key": null,
		},
		{
			url: "https://generativelanguage.googleapis.com/v1beta/models",
			method: "GET",
			authorization: null,
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": "sk-google-stored",
		},
		{
			url: "https://openrouter.ai/api/v1/models",
			method: "GET",
			authorization: "Bearer sk-openrouter-stored",
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": null,
		},
	]);
	// AI-MDL-1.3
	expect(again).toEqual([{ id: "model-c", name: "모델 C" }]);
});

it("AI-MDL-2 존재하지 않는 키 ID로는 모델 목록을 조회할 수 없다", async () => {
	// AI-MDL-2.1
	expect(await codeOf(list("없는-키"))).toBe("NOT_FOUND");
});

it("AI-MDL-3 내장 AI 공급자가 아닌 서비스의 키로는 모델 목록을 조회할 수 없다", async () => {
	const keyId = await createKey("mail");

	// AI-MDL-3.1
	expect(await codeOf(list(keyId))).toBe("BAD_REQUEST");
});

it("AI-MDL-4 모델 목록 조회 요청이 3xx 리다이렉트를 받으면 따라가지 않고 거절한다", async () => {
	const keyId = await createKey("openai");
	fake.reply((request) =>
		request.url.pathname === "/elsewhere" ? { status: 200 } : { status: 302, location: "/elsewhere" },
	);

	const error = await list(keyId).then(
		() => null,
		(thrown: unknown) => thrown,
	);

	// AI-MDL-4.1
	expect(error).toBeInstanceOf(Error);
	// AI-MDL-4.2
	expect(fake.hits.filter((hit) => hit === "/elsewhere")).toEqual([]);
});

it("AI-MDL-5 공급자가 오류 응답을 돌려주면 모델 목록 조회가 실패하고 오류에 키 원문이 노출되지 않는다", async () => {
	const keyId = await createKey("openai", "sk-stored-must-not-leak");
	const errors: unknown[] = [];
	for (const status of [500, 200]) {
		fake.reply((request) => ({ status, body: { error: `받은 키: ${secretOf(request.headers)}` } }));
		const error = await list(keyId).then(
			() => null,
			(thrown: unknown) => thrown,
		);
		errors.push(error);
	}

	// AI-MDL-5.1
	expect(errors.map((error) => error instanceof Error)).toEqual([true, true]);
	// AI-MDL-5.2
	expect(errors.map((error) => exposes(error, "sk-stored-must-not-leak"))).toEqual([false, false]);
});

it("AI-MDL-6 signal이 취소되면 모델 목록 조회 요청을 중단한다", async () => {
	const keyId = await createKey("openai");
	const controller = new AbortController();
	controller.abort();

	const error = await list(keyId, controller.signal).then(
		() => null,
		(thrown: unknown) => thrown,
	);

	// AI-MDL-6.1
	expect({ name: Reflect.get(Object(error), "name"), hits: fake.hits }).toEqual({ name: "AbortError", hits: [] });
});

it("AI-MDL-7 OpenAI 호환 키는 저장된 API 주소에서 모델 목록을 조회하고 답변을 받는다", async () => {
	const base_url = "https://api.moonshot.ai/v1";
	const key = { service: "openai-compatible", name: "Kimi 작업용", secret: "sk-kimi", base_url };
	const { id: keyId } = await monti.keys.create(key);
	const network = { resolve: async () => ["93.184.216.34"], connect: () => new Socket() };
	const named = { data: [{ id: "kimi-k2", name: "Kimi K2" }, { id: "kimi-latest" }, { id: "kimi-old", name: null }] };
	fake.reply(() => ({ status: 200, body: named }));
	const models = await listModels({ db, monti, keyId, fetch: fake.fetch, network });
	const model = await storedModel({ db, monti, keyId, model: "kimi-k2", fetch: fake.fetch, network });
	await generateText({ model, prompt: "안녕", maxRetries: 0 }).catch(() => undefined);

	// AI-MDL-7.1
	expect(models).toEqual([{ id: "kimi-k2", name: "Kimi K2" }, { id: "kimi-latest" }, { id: "kimi-old" }]);
	// AI-MDL-7.2
	expect(fake.requests.map(({ url, headers }) => [url, headers.get("authorization")])).toEqual([
		["https://api.moonshot.ai/v1/models", "Bearer sk-kimi"],
		["https://api.moonshot.ai/v1/chat/completions", "Bearer sk-kimi"],
	]);
});

it("AI-PRV-13 공급자가 응답을 끝내지 않으면 연결 확인과 모델 목록 조회를 제한 시간 뒤에 그만둔다", async () => {
	const arrived = deferred<void>();
	const reading = deferred<void>();
	const closed: Promise<boolean>[] = [];
	const web = await openTlsWeb("llm.example.com", (request, response) => {
		closed.push(new Promise((done) => response.on("close", () => done(response.writableEnded))));
		if (secretOf(request.headers) === "sk-partial")
			response.writeHead(200, { "x-test-partial": "yes" }).write('{"data":[');
		if (closed.length === 4) arrived.resolve();
	});
	onTestFinished(web.close);
	web.trust();
	const base_url = "https://llm.example.com/v1";
	const services = createAiKeyServices(undefined, web.network, 200);
	const compatible = services.find(({ service }) => service === "openai-compatible");
	const keys: { secret: string; keyId: string }[] = [];
	for (const secret of ["sk-silent", "sk-partial"]) {
		const { id: keyId } = await monti.keys.create({ service: "openai-compatible", name: secret, secret, base_url });
		keys.push({ secret, keyId });
	}
	// 공급자의 제한 시간만 제어한다. 실제 DB 조회·DNS/TLS·응답 읽기는 그대로 실행한다.
	const nativeTimeout = AbortSignal.timeout.bind(AbortSignal);
	const clocks: AbortController[] = [];
	const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((milliseconds) => {
		if (milliseconds !== 200) return nativeTimeout(milliseconds);
		const clock = new AbortController();
		clocks.push(clock);
		return clock.signal;
	});
	const nativeJson = Response.prototype.json;
	let partialReads = 0;
	const json = vi.spyOn(Response.prototype, "json").mockImplementation(function (this: Response) {
		const result = nativeJson.call(this);
		if (this.headers.get("x-test-partial") === "yes" && ++partialReads === 2) reading.resolve();
		return result;
	});
	const settled = Promise.allSettled(
		keys.flatMap(({ secret, keyId }) => [
			compatible?.check(secret, { baseUrl: base_url }),
			listModels({ db, monti, keyId, network: web.network, timeoutMs: 200 }),
		]),
	);
	const guard = new AbortController();
	const stalled = delay(3500, undefined, { signal: guard.signal }).then(() => {
		throw new Error("네 요청의 준비 또는 연결 종료를 확인하지 못했습니다");
	});
	let results: Awaited<typeof settled>;
	let connections: boolean[];
	try {
		try {
			await Promise.race([
				Promise.all([arrived.promise, reading.promise]),
				settled.then(() => {
					throw new Error("네 요청이 준비되기 전에 실행이 끝났습니다");
				}),
				stalled,
			]);
		} finally {
			timeout.mockRestore();
			json.mockRestore();
			for (const clock of clocks) clock.abort(new DOMException("제한 시간 만료", "TimeoutError"));
		}
		results = await Promise.race([settled, stalled]);
		connections = await Promise.race([Promise.all(closed), stalled]);
	} finally {
		guard.abort();
	}

	// AI-PRV-13.1
	expect({
		clocks: clocks.length,
		errors: results.map((result) => result.status === "rejected" && String(result.reason)),
	}).toEqual({
		clocks: 4,
		errors: Array.from({ length: 4 }, () => expect.stringContaining("제한 시간 안에 답하지 않았습니다")),
	});
	// AI-PRV-13.2
	expect(connections).toEqual([false, false, false, false]);
});
