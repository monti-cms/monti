import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { inspect } from "node:util";

/** 모듈을 불러올 때의 전역 `fetch`. 대역 `fetch`를 전역으로 바꿔 끼워도 실제 요청은 이것으로 보낸다. */
const originalFetch = globalThis.fetch;

/** 테스트 `fetch`를 거친 요청 하나: 원래 요청 대상 공식 주소와 방법, 헤더, JSON 본문(없으면 null). */
export interface RecordedRequest {
	url: string;
	method: string;
	headers: Headers;
	body: unknown;
}

/** 대역 서버가 받은 요청: 원래 요청 대상 주소(공식 호스트 + 경로), 방법, 헤더. */
interface FakeRequest {
	url: URL;
	method: string;
	headers: IncomingHttpHeaders;
}

/**
 * 대역 서버의 응답. `location`이 있으면 그 경로로 보내는 리다이렉트다. `events`가 있으면 SSE(`text/event-stream`)로 하나씩 보내고,
 * `hold`가 있으면 `events`를 보낸 뒤 응답을 열어 두었다가 `hold`가 풀리면 그 이벤트들을 마저 보내고 끝낸다.
 */
export interface FakeReply {
	status: number;
	body?: unknown;
	location?: string;
	headers?: Record<string, string>;
	events?: unknown[];
	hold?: Promise<unknown[]>;
}

export type FakeHandler = (request: FakeRequest) => FakeReply;

export interface FakeLlm {
	/** 테스트 `fetch`가 기록한 요청들, 보낸 순서대로. */
	readonly requests: RecordedRequest[];
	/** 대역 서버에 실제로 닿은 요청의 경로들. 테스트 `fetch`를 거치지 않은 리다이렉트 후속 요청도 들어간다. */
	readonly hits: string[];
	/** 끝까지 보내기 전에 상대가 연결을 끊은 응답의 수. */
	readonly interrupted: number;
	/** 원래 요청 대상 주소·헤더를 기록하고, 같은 요청을 로컬 대역 서버로 보내는 `fetch`. */
	readonly fetch: typeof fetch;
	/** 다음 요청부터 `handler`로 응답한다. 처음에는 `officialReply`로 응답한다. */
	reply(handler: FakeHandler): void;
	/** `close`까지 전역 `fetch`를 이 대역의 `fetch`로 바꿔 끼운다. */
	routeGlobalFetch(): void;
	close(): Promise<void>;
}

/** 대역 서버 안에서 원래 요청을 나타내는 경로 접두사: `/<공식 호스트>/<경로>`. */
const HOST_PATH = /^\/([^/]+)(\/.*)$/;

/** 대역 서버가 받은 경로의 원래 요청 주소. 테스트 `fetch`를 거치지 않은 경로(리다이렉트 후속 요청)는 대역 서버 주소 그대로다. */
function originalUrl(path: string): URL {
	const match = HOST_PATH.exec(path);
	return match === null ? new URL(path, "http://127.0.0.1") : new URL(`https://${match[1]}${match[2]}`);
}

/** SSE 이벤트 하나의 글. */
function sseOf(event: unknown): string {
	return `data: ${JSON.stringify(event)}\n\n`;
}

/** `reply`를 `outgoing`으로 보낸다. `events`가 있으면 SSE로, 없으면 JSON 본문으로. */
async function send(outgoing: ServerResponse, reply: FakeReply): Promise<void> {
	const type = reply.events === undefined ? "application/json" : "text/event-stream";
	const location = reply.location === undefined ? {} : { location: reply.location };
	outgoing.writeHead(reply.status, { "content-type": type, ...location, ...reply.headers });
	if (reply.events === undefined) return void outgoing.end(JSON.stringify(reply.body ?? {}));
	for (const event of reply.events) outgoing.write(sseOf(event));
	const rest = reply.hold === undefined ? [] : await reply.hold;
	if (outgoing.destroyed) return;
	for (const event of rest) outgoing.write(sseOf(event));
	outgoing.end();
}

/** 요청 본문을 JSON으로 읽는다. 문자열이 아니면 null이다. */
function bodyOf(body: RequestInit["body"]): unknown {
	return typeof body === "string" ? JSON.parse(body) : null;
}

/** 로컬 `node:http` LLM 대역 서버를 띄운다. 포트는 운영체제가 비어 있는 것으로 고른다. */
export async function startFakeLlm(): Promise<FakeLlm> {
	const requests: RecordedRequest[] = [];
	const hits: string[] = [];
	let interrupted = 0;
	let handler: FakeHandler = officialReply;
	const server = createServer((incoming, outgoing) => {
		hits.push(incoming.url ?? "");
		outgoing.on("close", () => {
			if (!outgoing.writableEnded) interrupted += 1;
		});
		incoming.resume();
		incoming.on("end", () => {
			const request = {
				url: originalUrl(incoming.url ?? "/"),
				method: incoming.method ?? "GET",
				headers: incoming.headers,
			};
			void send(outgoing, handler(request));
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	async function forward(input: string | URL | Request, init?: RequestInit): Promise<Response> {
		const request = new Request(input, init);
		const url = new URL(request.url);
		requests.push({ url: request.url, method: request.method, headers: request.headers, body: bodyOf(init?.body) });
		const target = `${origin}/${url.host}${url.pathname}${url.search}`;
		const body = init?.body ?? null;
		return originalFetch(target, {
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
		get interrupted() {
			return interrupted;
		},
		fetch: forward as typeof fetch,
		reply: (next) => {
			handler = next;
		},
		routeGlobalFetch: () => {
			globalThis.fetch = forward as typeof fetch;
		},
		close: () =>
			new Promise<void>((resolve) => {
				globalThis.fetch = originalFetch;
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

/** OpenAI Responses 스트림의 시작과 끝 이벤트. */
function openaiFrame(items: unknown[]): unknown[] {
	return [
		{ type: "response.created", response: { id: "resp_1", created_at: 0, model: "gpt-4o" } },
		...items,
		{ type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } },
	];
}

/** OpenAI Responses 스트림으로 `text`를 답하는 SSE 이벤트들. */
export function openaiText(text: string): unknown[] {
	return openaiFrame([
		{ type: "response.output_item.added", output_index: 0, item: { type: "message", id: "msg_1" } },
		{ type: "response.output_text.delta", item_id: "msg_1", output_index: 0, delta: text },
		{ type: "response.output_item.done", output_index: 0, item: { type: "message", id: "msg_1" } },
	]);
}

/** OpenAI Responses 스트림으로 도구 호출들을 한 턴에 내보내는 SSE 이벤트들. `id`는 호출 ID다. */
export function openaiToolCalls(calls: { id: string; name: string; input: unknown }[]): unknown[] {
	return openaiFrame(
		calls.flatMap((call, index) => {
			const item = { type: "function_call", id: `fc_${call.id}`, call_id: call.id, name: call.name };
			return [
				{ type: "response.output_item.added", output_index: index, item: { ...item, arguments: "" } },
				{
					type: "response.output_item.done",
					output_index: index,
					item: { ...item, arguments: JSON.stringify(call.input), status: "completed" },
				},
			];
		}),
	);
}

/** Anthropic Messages 스트림으로 `text`를 답하는 SSE 이벤트들. */
export function anthropicText(text: string): unknown[] {
	const usage = { input_tokens: 1, output_tokens: 1 };
	const message = { id: "msg_1", type: "message", role: "assistant", model: "claude", content: [], usage };
	return [
		{ type: "message_start", message: { ...message, stop_reason: null, stop_sequence: null } },
		{ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
		{ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
		{ type: "content_block_stop", index: 0 },
		{ type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
		{ type: "message_stop" },
	];
}

/** SSE `events`를 `200`으로 보내는 응답. */
export function streamReply(events: unknown[], hold?: Promise<unknown[]>): FakeReply {
	return { status: 200, events, hold };
}

/**
 * 생성 요청(`POST`)마다 `replies`를 차례로 하나씩 돌려주는 응답기. 그 밖의 요청은 `officialReply`로 답하고, 차례가 다 떨어진 생성
 * 요청에는 `500`으로 답한다.
 */
export function inOrder(replies: FakeReply[]): FakeHandler {
	const queue = [...replies];
	return (request) => {
		if (request.method !== "POST") return officialReply(request);
		return queue.shift() ?? { status: 500, body: { error: "준비한 대역 응답이 더 없습니다" } };
	};
}

/** 밖에서 풀 수 있는 약속: 보류한 스트림을 테스트가 원하는 때 이어 보내게 한다. */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolve: (value: T) => void = () => undefined;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

/** OpenAI Responses 형식으로 `text`를 한 번에 답하는 `generateText` 응답. */
export function openaiReply(text: string): FakeReply {
	return { status: 200, body: generationBody("/responses", text) };
}
