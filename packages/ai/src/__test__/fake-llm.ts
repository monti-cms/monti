import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { inspect } from "node:util";

/** 테스트 `fetch`를 거친 요청 하나: 원래 요청 대상 공식 주소와 방법, 헤더. */
export interface RecordedRequest {
	url: string;
	method: string;
	headers: Headers;
}

/** 대역 서버가 받은 요청: 원래 요청 대상 주소(공식 호스트 + 경로)와 헤더. */
interface FakeRequest {
	url: URL;
	headers: IncomingHttpHeaders;
}

/** 대역 서버의 응답. `location`이 있으면 그 경로로 보내는 리다이렉트다. */
interface FakeReply {
	status: number;
	body?: unknown;
	location?: string;
}

export interface FakeLlm {
	/** 테스트 `fetch`가 기록한 요청들, 보낸 순서대로. */
	readonly requests: RecordedRequest[];
	/** 대역 서버에 실제로 닿은 요청의 경로들. 테스트 `fetch`를 거치지 않은 리다이렉트 후속 요청도 들어간다. */
	readonly hits: string[];
	/** 원래 요청 대상 주소·헤더를 기록하고, 같은 요청을 로컬 대역 서버로 보내는 `fetch`. */
	readonly fetch: typeof fetch;
	/** 다음 요청부터 `handler`로 응답한다. 처음에는 `officialReply`로 응답한다. */
	reply(handler: (request: FakeRequest) => FakeReply): void;
	close(): Promise<void>;
}

/** 대역 서버 안에서 원래 요청을 나타내는 경로 접두사: `/<공식 호스트>/<경로>`. */
const HOST_PATH = /^\/([^/]+)(\/.*)$/;

/** 대역 서버가 받은 경로의 원래 요청 주소. 테스트 `fetch`를 거치지 않은 경로(리다이렉트 후속 요청)는 대역 서버 주소 그대로다. */
function originalUrl(path: string): URL {
	const match = HOST_PATH.exec(path);
	return match === null ? new URL(path, "http://127.0.0.1") : new URL(`https://${match[1]}${match[2]}`);
}

/** 로컬 `node:http` LLM 대역 서버를 띄운다. 포트는 운영체제가 비어 있는 것으로 고른다. */
export async function startFakeLlm(): Promise<FakeLlm> {
	const requests: RecordedRequest[] = [];
	const hits: string[] = [];
	let handler = officialReply;
	const server = createServer((incoming, outgoing) => {
		hits.push(incoming.url ?? "");
		incoming.resume();
		incoming.on("end", () => {
			const reply = handler({ url: originalUrl(incoming.url ?? "/"), headers: incoming.headers });
			const headers = { "content-type": "application/json", ...(reply.location ? { location: reply.location } : {}) };
			outgoing.writeHead(reply.status, headers).end(JSON.stringify(reply.body ?? {}));
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	async function forward(input: string | URL | Request, init?: RequestInit): Promise<Response> {
		const request = new Request(input, init);
		const url = new URL(request.url);
		requests.push({ url: request.url, method: request.method, headers: request.headers });
		const target = `${origin}/${url.host}${url.pathname}${url.search}`;
		const body = init?.body ?? null;
		return fetch(target, {
			method: request.method,
			headers: request.headers,
			body,
			redirect: init?.redirect,
			signal: init?.signal,
		});
	}
	return {
		requests,
		hits,
		fetch: forward as typeof fetch,
		reply: (next) => {
			handler = next;
		},
		close: () =>
			new Promise<void>((resolve) => {
				server.closeAllConnections();
				server.close(() => resolve());
			}),
	};
}

/** 요청 헤더에 담긴 비밀값: `Authorization: Bearer`, `x-api-key`, `x-goog-api-key` 중 있는 것. */
export function secretOf(headers: IncomingHttpHeaders): string {
	const bearer = headers.authorization?.replace(/^Bearer /, "");
	return bearer ?? String(headers["x-api-key"] ?? headers["x-goog-api-key"] ?? "");
}

/** 각 공급자 형식의 모델 목록 응답 본문. `models`의 `name`은 형식이 이름을 담는 공급자에서만 쓴다. */
export function modelListBody(host: string, models: { id: string; name?: string }[]): unknown {
	switch (host) {
		case "api.openai.com":
			return { object: "list", data: models.map((model) => ({ id: model.id, object: "model", owned_by: "openai" })) };
		case "api.anthropic.com":
			return {
				data: models.map((model) => ({ id: model.id, display_name: model.name ?? model.id, type: "model" })),
				has_more: false,
			};
		case "generativelanguage.googleapis.com":
			return {
				models: models.map((model) =>
					model.name === undefined
						? { name: `models/${model.id}` }
						: { name: `models/${model.id}`, displayName: model.name },
				),
			};
		default:
			return { data: models.map((model) => ({ id: model.id, name: model.name ?? model.id })) };
	}
}

/** 공식 호스트마다 생성 요청을 받는 경로의 끝. 공식 호스트는 다른 공급자의 생성 경로에 `404`로 답한다. */
const GENERATION_PATHS: Record<string, string> = {
	"api.openai.com": "/responses",
	"api.anthropic.com": "/messages",
	"generativelanguage.googleapis.com": ":generateContent",
	"openrouter.ai": "/chat/completions",
};

/**
 * 요청 경로(`/responses`, `/messages`, `:generateContent`, `/chat/completions`)가 가리키는 공급자 형식으로 `text`를 답하는 최소
 * `generateText` 응답 본문. 공식 호스트가 아닌 곳으로 간 요청에도 경로로 골라 응답한다.
 */
function generationBody(pathname: string, text: string): unknown {
	switch (pathname.split(/[/:]/).at(-1)) {
		case "responses":
			return {
				id: "resp_1",
				created_at: 0,
				model: "gpt-4o",
				output: [
					{
						type: "message",
						role: "assistant",
						id: "msg_1",
						content: [{ type: "output_text", text, annotations: [] }],
					},
				],
				usage: { input_tokens: 1, output_tokens: 1 },
			};
		case "messages":
			return {
				id: "msg_1",
				type: "message",
				role: "assistant",
				model: "claude",
				content: [{ type: "text", text }],
				stop_reason: "end_turn",
				stop_sequence: null,
				usage: { input_tokens: 1, output_tokens: 1 },
			};
		case "generateContent":
			return {
				candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }],
				usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
			};
		default:
			return {
				id: "gen_1",
				object: "chat.completion",
				created: 0,
				model: "openrouter/model",
				choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
				usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
			};
	}
}

/** 기본 응답: 모델 목록·키 확인 경로(`GET`)는 모델 하나의 목록을, 그 밖의 경로는 "안녕"을 답하는 생성 응답을 `200`으로 준다. */
function officialReply(request: FakeRequest): FakeReply {
	const host = request.url.host;
	const pathname = request.url.pathname;
	if (/\/(models|key)$/.test(pathname)) {
		return { status: 200, body: modelListBody(host, [{ id: "model-1", name: "모델 1" }]) };
	}
	const own = GENERATION_PATHS[host];
	if (own !== undefined && !pathname.endsWith(own)) return { status: 404, body: { error: "없는 경로" } };
	return { status: 200, body: generationBody(pathname, "안녕") };
}

/** 요청의 주소·방법과 인증 헤더들. 보내지 않은 헤더는 null이다. */
export function sentOf(request: RecordedRequest) {
	const header = (name: string) => request.headers.get(name);
	return {
		url: request.url,
		method: request.method,
		authorization: header("authorization"),
		"x-api-key": header("x-api-key"),
		"anthropic-version": header("anthropic-version"),
		"x-goog-api-key": header("x-goog-api-key"),
	};
}

/** 오류의 `message`, `details`, `cause`와 오류 전체를 펼친 글에 `secret`이 들어 있는지. */
export function exposes(error: unknown, secret: string): boolean {
	const parts = [Reflect.get(Object(error), "message"), Reflect.get(Object(error), "details")];
	const texts = [...parts, Reflect.get(Object(error), "cause"), error].map((part) => inspect(part, { depth: null }));
	return texts.some((text) => text.includes(secret));
}
