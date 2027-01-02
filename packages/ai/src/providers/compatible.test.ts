import type { RequestListener } from "node:http";
import { generateText, streamText } from "ai";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf } from "../__test__/database";
import { deferred, exposes, type FakeLlm, secretOf, sentOf, startFakeLlm } from "../__test__/fake-llm";
import { openTlsWeb, PUBLIC_IP, type TlsWeb } from "../__test__/tls-web";
import { createAiKeyServices, createModel } from "./adapters";
import type { Network } from "./public-fetch";

const BASE_URL = "https://llm.example.com/v1";

let fake: FakeLlm;
let web: TlsWeb | undefined;

beforeEach(async () => {
	fake = await startFakeLlm();
});

afterEach(async () => {
	await fake.close();
	await web?.close();
	web = undefined;
});

/** 이름을 `addresses`로 풀고 연결은 열지 않는 네트워크. */
function resolvingTo(...addresses: string[]): Network {
	return {
		resolve: async () => addresses,
		connect: () => {
			throw new Error("연결하지 않아야 합니다");
		},
	};
}

/** `openai-compatible` 키 서비스의 `check`를 실행하고, 던진 오류(없으면 null)를 돌려준다. */
async function checkError(secret: string, baseUrl: string | undefined, network: Network, send?: typeof fetch) {
	const service = createAiKeyServices(send, network).find((definition) => definition.service === "openai-compatible");
	return service?.check(secret, { baseUrl }).then(
		() => null,
		(error: unknown) => error,
	);
}

/** `openTlsWeb` 서버로 가는 `openai-compatible` 모델. */
function webModel(opened: TlsWeb) {
	const service = "openai-compatible";
	return createModel({ service, apiKey: "sk-web", baseUrl: BASE_URL, model: "kimi", network: opened.network });
}

/** Chat Completions 스트림의 조각 하나. */
function chunk(content: string): string {
	return `data: ${JSON.stringify({ id: "1", created: 0, model: "kimi", choices: [{ index: 0, delta: { content } }] })}\n\n`;
}

it("AI-PRV-12 OpenAI 호환 키는 함께 저장한 API 주소로 연결을 확인하고 Chat Completions로 답변을 받는다", async () => {
	const network = resolvingTo(PUBLIC_IP);
	const error = await checkError("sk-kimi", BASE_URL, network, fake.fetch);
	const model = createModel({
		service: "openai-compatible",
		apiKey: "sk-kimi",
		baseUrl: BASE_URL,
		model: "kimi",
		fetch: fake.fetch,
		network,
	});
	const { text } = await generateText({ model, prompt: "안녕", maxRetries: 0 });
	const headers = {
		authorization: "Bearer sk-kimi",
		"x-api-key": null,
		"anthropic-version": null,
		"x-goog-api-key": null,
	};

	// AI-PRV-12.1
	expect({ error, sent: sentOf(fake.requests[0]) }).toEqual({
		error: null,
		sent: { url: `${BASE_URL}/models`, method: "GET", ...headers },
	});
	// AI-PRV-12.2
	expect({ text, sent: sentOf(fake.requests[1]) }).toEqual({
		text: "안녕",
		sent: { url: `${BASE_URL}/chat/completions`, method: "POST", ...headers },
	});
});

/** 쓸 수 없는 API 주소. */
const UNUSABLE_URLS = {
	없음: undefined,
	"https가 아님": "http://llm.example.com/v1",
	"자격 증명": "https://user@llm.example.com/v1",
	쿼리: "https://llm.example.com/v1?a=1",
	해시: "https://llm.example.com/v1#a",
	"포트 0": "https://llm.example.com:0/v1",
	"정리하면 2,048자를 넘는 한글 경로": `https://llm.example.com/${"가".repeat(260)}`,
	"사설 IPv4": "https://10.0.0.1/v1",
	"메타데이터 IP": "https://169.254.169.254/v1",
	"IPv4를 품은 IPv6": "https://[::ffff:127.0.0.1]/v1",
};

it("AI-PRV-7 OpenAI 호환 키에 쓸 수 있는 공개 https 주소가 없으면 요청하지 않고 거절한다", async () => {
	const network = resolvingTo(PUBLIC_IP);
	const codes: Record<string, unknown[]> = {};
	for (const [name, baseUrl] of Object.entries(UNUSABLE_URLS)) {
		const create = async () =>
			createModel({ service: "openai-compatible", apiKey: "sk", baseUrl, model: "kimi", fetch: fake.fetch, network });
		const checked = Object(await checkError("sk", baseUrl, network, fake.fetch));
		codes[name] = [await codeOf(create()), Reflect.get(checked, "code")];
	}

	// AI-PRV-7.1
	expect(codes).toEqual(
		Object.fromEntries(Object.keys(UNUSABLE_URLS).map((name) => [name, ["BAD_REQUEST", "BAD_REQUEST"]])),
	);
	// AI-PRV-7.2
	expect(fake.requests).toEqual([]);
});

/** API 주소의 이름을 풀어 얻은, 연결하면 안 되는 답. */
const UNSAFE_ANSWERS = {
	루프백: ["127.0.0.1"],
	"공개 IP와 섞인 사설 IP": [PUBLIC_IP, "192.168.0.10"],
	CGNAT: ["100.64.0.1"],
	메타데이터: ["169.254.169.254"],
	"IPv6 루프백": ["::1"],
	"IPv6 사설": ["fd00::1"],
	"IPv4를 품은 IPv6": ["::ffff:10.0.0.1"],
	"연결 주소로 해석할 수 없는 scope IPv6": ["2606:4700:abcd:abcd:abcd:abcd:12.12.12.12%scope0"],
	"연결 주소로 해석할 수 없는 45자 IPv6의 scope": ["2606:4700:abcd:abcd:abcd:abcd:123.123.123.123%scope0"],
	"답이 없음": [],
};

it("AI-PRV-8 API 주소의 이름이 가리키는 IP 중 하나라도 공개 IP가 아니면 요청하지 않고 거절한다", async () => {
	const allowed: string[] = [];
	for (const [name, addresses] of Object.entries(UNSAFE_ANSWERS)) {
		const error = await checkError("sk", BASE_URL, resolvingTo(...addresses), fake.fetch);
		if (!(error instanceof Error)) allowed.push(name);
	}

	// AI-PRV-8.1
	expect(allowed).toEqual([]);
	// AI-PRV-8.2
	expect(fake.requests).toEqual([]);
});

it("AI-PRV-9 검증한 IP로만 연결하고 원래 호스트 이름으로 인증서를 확인한다", async () => {
	const hosts: (string | undefined)[] = [];
	const listener: RequestListener = (request, response) => {
		hosts.push(request.headers.host);
		response.setHeader("content-type", "application/json").end('{"data":[]}');
	};
	web = await openTlsWeb("llm.example.com", listener);
	const publicIps = [
		PUBLIC_IP,
		"2606:4700:abcd:abcd:abcd:abcd:123.123.123.123",
		"2606:4700:abcd:abcd:abcd:abcd:1.12.12.12%scope0",
	];
	const untrusted = [];
	for (const address of publicIps) {
		untrusted.push(await checkError("sk", BASE_URL, { ...web.network, resolve: async () => [address] }));
	}
	const refusedHosts = [...hosts];
	web.trust();
	const trusted = [];
	for (const address of publicIps) {
		const answers = [[address], ["127.0.0.1"]];
		const rebinding: Network = { ...web.network, resolve: async () => answers.shift() ?? [] };
		const error = await checkError("sk", BASE_URL, rebinding);
		trusted.push({ error, unusedAnswers: answers });
	}

	// AI-PRV-9.1
	expect(untrusted).toEqual(publicIps.map(() => expect.any(Error)));
	// AI-PRV-9.2
	expect(refusedHosts).toEqual([]);
	// AI-PRV-9.3
	expect({ trusted, hosts }).toEqual({
		trusted: publicIps.map(() => ({ error: null, unusedAnswers: [["127.0.0.1"]] })),
		hosts: publicIps.map(() => "llm.example.com"),
	});
	// AI-PRV-9.4
	expect({ connected: web.connected, names: web.names }).toEqual({
		connected: [...publicIps, ...publicIps].map((address) => ({ addresses: [address], port: 443 })),
		names: [...publicIps, ...publicIps].map(() => "llm.example.com"),
	});
});

it("AI-PRV-10 OpenAI 호환 API가 리다이렉트나 오류로 답하면 키와 응답 본문을 드러내지 않고 실패한다", async () => {
	const paths: string[] = [];
	web = await openTlsWeb("llm.example.com", (request, response) => {
		paths.push(request.url ?? "");
		const secret = secretOf(request.headers);
		if (secret === "sk-redirected") response.writeHead(302, { location: "/elsewhere" }).end();
		else if (secret === "sk-ok-status") response.end(JSON.stringify({ error: { message: `내부 본문: ${secret}` } }));
		else response.writeHead(401).end(`내부 본문: ${secret}`);
	});
	web.trust();
	const redirected = await checkError("sk-redirected", BASE_URL, web.network);
	const refused = await checkError("sk-must-not-leak", BASE_URL, web.network);
	const errorBody = await checkError("sk-ok-status", BASE_URL, web.network);

	// AI-PRV-10.1
	expect([redirected, refused, errorBody].map((error) => error instanceof Error)).toEqual([true, true, true]);
	// AI-PRV-10.2
	expect(paths).toEqual(["/v1/models", "/v1/models", "/v1/models"]);
	// AI-PRV-10.3
	expect(["sk-must-not-leak", "내부 본문"].map((text) => exposes(refused, text))).toEqual([false, false]);
	// AI-PRV-10.3
	expect(["sk-ok-status", "내부 본문"].map((text) => exposes(errorBody, text))).toEqual([false, false]);
});

it("AI-PRV-11 OpenAI 호환 API의 답변을 도착하는 대로 받고 취소하면 연결을 끊는다", async () => {
	const closed = deferred<boolean>();
	const bodies: string[] = [];
	web = await openTlsWeb("llm.example.com", (request, response) => {
		request.on("data", (data) => bodies.push(String(data)));
		response.on("close", () => closed.resolve(response.writableEnded));
		response.writeHead(200, { "content-type": "text/event-stream" }).write(chunk("안녕"));
	});
	web.trust();
	const controller = new AbortController();
	const result = streamText({
		model: webModel(web),
		prompt: "인사해 줘",
		maxRetries: 0,
		abortSignal: controller.signal,
		onError: () => undefined,
	});
	const first = await result.textStream[Symbol.asyncIterator]().next();
	controller.abort();

	// AI-PRV-11.1
	expect({ first: first.value, prompt: bodies.join("").includes("인사해 줘") }).toEqual({
		first: "안녕",
		prompt: true,
	});
	// AI-PRV-11.2
	expect(await closed.promise).toBe(false);
});
