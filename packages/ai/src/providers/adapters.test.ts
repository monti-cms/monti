import { generateText } from "ai";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { exposes, type FakeLlm, secretOf, sentOf, startFakeLlm } from "../__test__/fake-llm";
import { createAiKeyServices, createModel } from "./adapters";

let fake: FakeLlm;

beforeEach(async () => {
	fake = await startFakeLlm();
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await fake.close();
});

const OFFICIAL = {
	openai: "https://api.openai.com/v1",
	anthropic: "https://api.anthropic.com/v1",
	google: "https://generativelanguage.googleapis.com/v1beta",
	openrouter: "https://openrouter.ai/api/v1",
} as const;

const SERVICES = ["openai", "anthropic", "google", "openrouter"] as const;

/** 공식 주소가 있는 공급자마다 `keyServices`의 `check`를 `secret`으로 실행하고, 던진 오류(없으면 null)를 공급자 이름별로 모은다. */
async function checkAll(secret: string): Promise<Record<string, unknown>> {
	const errors: Record<string, unknown> = {};
	const official = createAiKeyServices(fake.fetch).filter(({ baseUrl }) => baseUrl !== true);
	for (const definition of official) {
		errors[definition.service] = await definition.check(secret).then(
			() => null,
			(error: unknown) => error,
		);
	}
	return errors;
}

it("AI-PRV-1 공식 주소가 있는 공급자 4종의 keyServices가 각 공급자 공식 경로와 인증 헤더로 키 연결을 확인한다", async () => {
	const errors = await checkAll("sk-check-secret");

	// AI-PRV-1.1
	expect(errors).toEqual({ openai: null, anthropic: null, google: null, openrouter: null });
	// AI-PRV-1.2
	expect(fake.requests.map(sentOf)).toEqual([
		{
			url: "https://api.openai.com/v1/models",
			method: "GET",
			authorization: "Bearer sk-check-secret",
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": null,
		},
		{
			url: "https://api.anthropic.com/v1/models",
			method: "GET",
			authorization: null,
			"x-api-key": "sk-check-secret",
			"anthropic-version": "2023-06-01",
			"x-goog-api-key": null,
		},
		{
			url: "https://generativelanguage.googleapis.com/v1beta/models",
			method: "GET",
			authorization: null,
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": "sk-check-secret",
		},
		{
			url: "https://openrouter.ai/api/v1/key",
			method: "GET",
			authorization: "Bearer sk-check-secret",
			"x-api-key": null,
			"anthropic-version": null,
			"x-goog-api-key": null,
		},
	]);
});

it("AI-PRV-2 환경 변수에 다른 API 주소나 키가 설정돼 있어도 4종 어댑터가 공식 API 주소와 전달한 키로 요청한다", async () => {
	vi.stubEnv("OPENAI_BASE_URL", "https://openai.attacker.example/v1");
	vi.stubEnv("ANTHROPIC_BASE_URL", "https://anthropic.attacker.example/v1");
	vi.stubEnv("OPENAI_API_KEY", "env-openai-key");
	vi.stubEnv("ANTHROPIC_API_KEY", "env-anthropic-key");
	vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "env-google-key");
	vi.stubEnv("OPENROUTER_API_KEY", "env-openrouter-key");
	for (const service of SERVICES) {
		const model = createModel({ service, apiKey: `passed-${service}-key`, model: "test-model", fetch: fake.fetch });
		await generateText({ model, prompt: "안녕", maxRetries: 0 });
	}
	const sent = fake.requests.map((request, index) => ({ service: SERVICES[index], request }));

	// AI-PRV-2.1
	expect(sent.map(({ service, request }) => request.url.startsWith(`${OFFICIAL[service]}/`))).toEqual([
		true,
		true,
		true,
		true,
	]);
	// AI-PRV-2.2
	expect(
		sent.map(({ service, request }) => secretOf(Object.fromEntries(request.headers)) === `passed-${service}-key`),
	).toEqual([true, true, true, true]);
});

it("AI-PRV-3 공급자가 오류 응답을 돌려주면 키 연결 확인이 실패하고 오류에 키 원문이 노출되지 않는다", async () => {
	fake.reply((request) => ({ status: 401, body: { error: { message: `잘못된 키: ${secretOf(request.headers)}` } } }));

	const errors = await checkAll("sk-must-not-leak");

	// AI-PRV-3.1
	expect(Object.values(errors).map((error) => error instanceof Error)).toEqual([true, true, true, true]);
	// AI-PRV-3.2
	expect(Object.values(errors).map((error) => exposes(error, "sk-must-not-leak"))).toEqual([
		false,
		false,
		false,
		false,
	]);
});

it("AI-PRV-4 키 연결 확인 요청이 3xx 리다이렉트를 받으면 따라가지 않고 거절한다", async () => {
	fake.reply((request) =>
		request.url.pathname === "/elsewhere" ? { status: 200 } : { status: 302, location: "/elsewhere" },
	);

	const errors = await checkAll("sk-redirect-secret");

	// AI-PRV-4.1
	expect(Object.values(errors).map((error) => error instanceof Error)).toEqual([true, true, true, true]);
	// AI-PRV-4.2
	expect(fake.hits.filter((hit) => hit === "/elsewhere")).toEqual([]);
});

it("AI-PRV-5 내장 공급자 5종의 키 서비스에 화면에 보여 줄 공급자 이름이 들어 있다", () => {
	const labels = createAiKeyServices().map(({ service, label }) => [service, label]);

	// AI-PRV-5.1
	expect(labels).toEqual([
		["openai", "OpenAI"],
		["anthropic", "Anthropic"],
		["google", "Google"],
		["openrouter", "OpenRouter"],
		["openai-compatible", "OpenAI 호환"],
	]);
});
