import { defineWrite, type Plugin } from "@monti-cms/core";
import type { UIMessageChunk } from "ai";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { type AiTest, countRows, startAiTest, toolParts } from "../__test__/ai";
import { deferred, inOrder, modelListBody, openaiText, openaiToolCalls, streamReply } from "../__test__/fake-llm";
import { createAiHttpHandler } from "../http";
import { ai } from "../run/plugin";
import type { MontiAi } from "../run/types";

const BASE = "http://localhost";

/** 쓰기 도구 승인 재개 테스트용으로 생성된 메모 제목들을 기록한다. */
const createdNotes: string[] = [];

const notesPlugin: Plugin = {
	name: "http-notes-plugin",
	operations: {
		notes: {
			create: defineWrite({
				input: z.object({ title: z.string() }),
				run: async ({ title }) => {
					createdNotes.push(title);
					return { title };
				},
			}),
		},
	},
};

let t: AiTest;
let token: string;

beforeEach(async () => {
	createdNotes.length = 0;
	t = await startAiTest([ai(), notesPlugin]);
	const admin = await t.monti.admin.create({ email: "admin@example.com", password: "password1234" });
	token = admin.token;
});

afterEach(async () => {
	vi.restoreAllMocks();
	await t.close();
});

function req(
	method: string,
	path: string,
	options: { cookie?: string; headers?: Record<string, string>; body?: RequestInit["body"]; signal?: AbortSignal } = {},
): Request {
	const headers = new Headers(options.headers);
	if (options.cookie !== undefined) headers.set("cookie", options.cookie);
	return new Request(`${BASE}${path}`, {
		method,
		headers,
		body: options.body,
		signal: options.signal,
	});
}

async function errorBodyOf(
	response: Response,
): Promise<{ error: { code: string; message: string; details?: unknown } }> {
	return (await response.json()) as { error: { code: string; message: string; details?: unknown } };
}

function jsonReq(
	method: string,
	path: string,
	body: unknown,
	options: { cookie?: string; signal?: AbortSignal } = {},
): Request {
	return req(method, path, {
		cookie: options.cookie ?? `monti_session=${token}`,
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
		signal: options.signal,
	});
}

it("AI-HTTP-1 유효한 세션 쿠키로 요청하면 AI 기본 설정을 조회할 수 있다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const response = await handler(
		req("GET", "/api/ai/settings", { cookie: `theme=dark; monti_session=${token}; lang=ko` }),
	);

	// AI-HTTP-1.1
	expect(response.status).toBe(200);
	// AI-HTTP-1.2
	expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
	// AI-HTTP-1.3
	expect(response.headers.get("cache-control")).toBe("no-store");
	// AI-HTTP-1.4
	expect(await response.json()).toEqual({ keyId: null, model: null });
});

it("AI-HTTP-2 사용자 지정 basePath와 cookie.name을 설정해 요청을 처리할 수 있다", async () => {
	const handler = createAiHttpHandler({
		ai: t.ai,
		monti: t.monti,
		basePath: "/cms/ai/",
		cookie: { name: "custom_sid" },
	});
	const response = await handler(req("GET", "/cms/ai/settings/", { cookie: `custom_sid=${token}` }));

	// AI-HTTP-2.1
	expect(response.status).toBe(200);
	// AI-HTTP-2.2
	expect(await response.json()).toEqual({ keyId: null, model: null });
});

it("AI-HTTP-3 루트 기준 basePath로 설정하면 접두 경로 없이 바로 요청을 처리한다", async () => {
	const emptyHandler = createAiHttpHandler({ ai: t.ai, monti: t.monti, basePath: "" });
	const slashHandler = createAiHttpHandler({ ai: t.ai, monti: t.monti, basePath: "/" });

	const r1 = await emptyHandler(req("GET", "/settings", { cookie: `monti_session=${token}` }));
	const r2 = await slashHandler(req("GET", "/settings", { cookie: `monti_session=${token}` }));

	// AI-HTTP-3.1
	expect([
		{ status: r1.status, body: await r1.json() },
		{ status: r2.status, body: await r2.json() },
	]).toEqual([
		{ status: 200, body: { keyId: null, model: null } },
		{ status: 200, body: { keyId: null, model: null } },
	]);
});

it("AI-HTTP-4 로그인 쿠키가 없거나 만료·위조된 요청은 ai를 실행하지 않고 거절한다", async () => {
	const expiredSession = await t.monti.session.create({ email: "admin@example.com", password: "password1234" });
	await t.db
		.updateTable("session")
		.set({ expires_at: new Date(0) })
		.execute();

	const createSpy = vi.spyOn(t.ai.conversations, "create");
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const responses = await Promise.all([
		handler(req("POST", "/api/ai/conversations")),
		handler(req("POST", "/api/ai/conversations", { cookie: "monti_session=forged-token" })),
		handler(req("POST", "/api/ai/conversations", { cookie: `monti_session=${expiredSession.token}` })),
	]);
	const bodies = await Promise.all(responses.map(errorBodyOf));

	// AI-HTTP-4.1
	expect(responses.map((response) => response.status)).toEqual([401, 401, 401]);
	// AI-HTTP-4.2
	expect(responses.map((response) => response.headers.get("cache-control"))).toEqual([
		"no-store",
		"no-store",
		"no-store",
	]);
	// AI-HTTP-4.3
	expect(bodies.map((body) => body.error.code)).toEqual(["UNAUTHORIZED", "UNAUTHORIZED", "UNAUTHORIZED"]);
	// AI-HTTP-4.4
	expect({ calls: createSpy.mock.calls.length, rows: await countRows(t.db, "ai.conversations") }).toEqual({
		calls: 0,
		rows: 0,
	});
});

it("AI-HTTP-5 잘못된 쿠키 이름이나 ?·#가 붙은 basePath로는 핸들러를 만들 수 없다", () => {
	const invalidOptions = [
		{ cookie: { name: "" } },
		{ cookie: { name: "bad name" } },
		{ cookie: { name: "bad;name" } },
		{ cookie: { name: "bad=name" } },
		{ cookie: { name: "bad\nname" } },
		{ cookie: { name: "bad\x7fname" } },
		{ basePath: "/api/ai?foo=1" },
		{ basePath: "/api/ai#bar" },
	];

	const results = invalidOptions.map((options) => {
		try {
			createAiHttpHandler({ ai: t.ai, monti: t.monti, ...options });
			return false;
		} catch {
			return true;
		}
	});

	// AI-HTTP-5.1
	expect(results).toEqual(invalidOptions.map(() => true));
});

it("AI-HTTP-6 PATCH /api/ai/settings로 기본 AI 키와 모델을 수정할 수 있으며 소문자 메서드도 허용한다", async () => {
	const keyId = await t.createKey("openai");
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(jsonReq("patch", "/api/ai/settings", { keyId, model: "gpt-4o" }));

	// AI-HTTP-6.1
	expect(response.status).toBe(200);
	// AI-HTTP-6.2
	expect(await response.json()).toEqual({ keyId, model: "gpt-4o" });
});

it("AI-HTTP-7 GET /api/ai/models?keyId=...로 저장된 키의 모델 목록을 조회한다", async () => {
	const keyId = await t.createKey("openai");
	t.fake.reply(() => ({
		status: 200,
		body: modelListBody("api.openai.com", [{ id: "gpt-4o" }, { id: "gpt-4.1" }]),
	}));
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(req("GET", `/api/ai/models?keyId=${keyId}`, { cookie: `monti_session=${token}` }));

	// AI-HTTP-7.1
	expect(response.status).toBe(200);
	// AI-HTTP-7.2
	expect(await response.json()).toEqual([{ id: "gpt-4o" }, { id: "gpt-4.1" }]);
});

it("AI-HTTP-8 POST /api/ai/conversations로 새 대화를 만들면 생성된 대화 요약을 돌려준다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const response = await handler(jsonReq("POST", "/api/ai/conversations", { title: "블로그 초안" }));
	const body = await response.json();

	// AI-HTTP-8.1
	expect(response.status).toBe(201);
	// AI-HTTP-8.2
	expect(body).toMatchObject({
		id: expect.any(String),
		title: "블로그 초안",
		createdAt: expect.any(String),
		updatedAt: expect.any(String),
	});
});

it("AI-HTTP-9 POST /api/ai/conversations는 본문이 비어 있어도 빈 제목으로 대화를 만든다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const response = await handler(req("POST", "/api/ai/conversations", { cookie: `monti_session=${token}` }));
	const body = await response.json();

	// AI-HTTP-9.1
	expect(response.status).toBe(201);
	// AI-HTTP-9.2
	expect(body).toMatchObject({ id: expect.any(String), title: "" });
});

it("AI-HTTP-10 GET /api/ai/conversations로 저장된 대화 목록을 조회한다", async () => {
	const created = await t.ai.conversations.create({ title: "목록 확인" });
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(req("GET", "/api/ai/conversations", { cookie: `monti_session=${token}` }));
	const body = await response.json();

	// AI-HTTP-10.1
	expect(response.status).toBe(200);
	// AI-HTTP-10.2
	expect(body).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.id, title: "목록 확인" })]));
});

it("AI-HTTP-11 GET /api/ai/conversations/:id로 대화 상세와 메시지 목록을 조회한다", async () => {
	const created = await t.ai.conversations.create({ title: "상세 확인" });
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(
		req("GET", `/api/ai/conversations/${created.id}`, { cookie: `monti_session=${token}` }),
	);
	const body = await response.json();

	// AI-HTTP-11.1
	expect(response.status).toBe(200);
	// AI-HTTP-11.2
	expect(body).toMatchObject({ id: created.id, messages: [] });
});

it("AI-HTTP-12 DELETE /api/ai/conversations/:id로 대화를 삭제하면 본문 없이 성공한다", async () => {
	const created = await t.ai.conversations.create({ title: "삭제 대상" });
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(
		req("DELETE", `/api/ai/conversations/${created.id}`, { cookie: `monti_session=${token}` }),
	);
	const after = await handler(req("GET", `/api/ai/conversations/${created.id}`, { cookie: `monti_session=${token}` }));

	// AI-HTTP-12.1
	expect(response.status).toBe(204);
	// AI-HTTP-12.2
	expect({
		cacheControl: response.headers.get("cache-control"),
		contentType: response.headers.get("content-type"),
	}).toEqual({ cacheControl: "no-store", contentType: null });
	// AI-HTTP-12.3
	expect(await response.text()).toBe("");
	// AI-HTTP-12.4
	expect(after.status).toBe(404);
});

it("AI-HTTP-13 POST /api/ai/run으로 저장형 대화에 메시지를 보내면 AI SDK 표준 SSE 스트림으로 답변을 보낸다", async () => {
	await t.useDefault();
	const created = await t.ai.conversations.create({ title: "스트림 대화" });
	t.fake.reply(inOrder([streamReply(openaiText("안녕하세요!"))]));
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(jsonReq("POST", "/api/ai/run", { conversationId: created.id, message: "안녕" }));
	const text = await response.text();

	// AI-HTTP-13.1
	expect(response.status).toBe(200);
	// AI-HTTP-13.2
	expect(response.headers.get("content-type")).toContain("text/event-stream");
	// AI-HTTP-13.3
	expect({
		stream: response.headers.get("x-vercel-ai-ui-message-stream"),
		cacheControl: response.headers.get("cache-control"),
	}).toEqual({ stream: "v1", cacheControl: "no-store" });
	// AI-HTTP-13.4
	expect(text).toContain('"type":"text-delta"');
	// AI-HTTP-13.4
	expect(text).toContain("안녕하세요!");
	// AI-HTTP-13.4
	expect(text).toContain("data: [DONE]");
});

it("AI-HTTP-14 POST /api/ai/run으로 도구 승인 결정을 보내면 승인된 작업을 실행하고 이어서 스트리밍한다", async () => {
	await t.useDefault();
	const created = await t.ai.conversations.create({ title: "승인 대화" });
	t.fake.reply(
		inOrder([
			streamReply(openaiToolCalls([{ id: "call_1", name: "notes_create", input: { title: "승인 메모" } }])),
			streamReply(openaiText("승인된 메모를 만들었어요")),
		]),
	);
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const first = await handler(jsonReq("POST", "/api/ai/run", { conversationId: created.id, message: "메모 만들어줘" }));
	await first.text();
	const detail = await t.ai.conversations.get({ id: created.id });
	const approvalId = toolParts(detail.messages)[0]?.approval?.id ?? "";

	const response = await handler(
		jsonReq("POST", "/api/ai/run", {
			conversationId: created.id,
			approvals: [{ approvalId, approved: true }],
		}),
	);
	const text = await response.text();

	// AI-HTTP-14.1
	expect(response.status).toBe(200);
	// AI-HTTP-14.2
	expect(response.headers.get("content-type")).toContain("text/event-stream");
	// AI-HTTP-14.3
	expect({
		createdNotes,
		hasToolOutput: text.includes("tool-output-available"),
		hasReply: text.includes("승인된 메모를 만들었어요"),
	}).toEqual({
		createdNotes: ["승인 메모"],
		hasToolOutput: true,
		hasReply: true,
	});
});

it("AI-HTTP-15 POST /api/ai/run으로 임시 대화 메시지를 보내면 저장 없이 SSE 스트림으로 답변한다", async () => {
	const keyId = await t.useDefault();
	t.fake.reply(inOrder([streamReply(openaiText("다듬은 문장"))]));
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const response = await handler(
		jsonReq("POST", "/api/ai/run", {
			messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "다듬어줘" }] }],
			keyId,
			model: "gpt-4o",
		}),
	);
	const text = await response.text();

	// AI-HTTP-15.1
	expect({ status: response.status, contentType: response.headers.get("content-type") }).toEqual({
		status: 200,
		contentType: expect.stringContaining("text/event-stream"),
	});
	// AI-HTTP-15.2
	expect(text).toContain('"type":"text-delta"');
	// AI-HTTP-15.2
	expect(text).toContain("다듬은 문장");
	// AI-HTTP-15.2
	expect(text).toContain("data: [DONE]");
	// AI-HTTP-15.3
	expect(await t.ai.conversations.list()).toEqual([]);
});

it("AI-HTTP-17 요청의 취소 신호가 models.list·run 호출에 그대로 전달된다", async () => {
	const seen: { models?: AbortSignal; run?: AbortSignal } = {};
	const stubAi: MontiAi = {
		...t.ai,
		models: {
			list: async (input) => {
				seen.models = input.signal;
				return [];
			},
		},
		run: async (input) => {
			seen.run = input.signal;
			return new ReadableStream<UIMessageChunk>({ start: (controller) => controller.close() });
		},
	};
	const handler = createAiHttpHandler({ ai: stubAi, monti: t.monti });

	const c1 = new AbortController();
	const c2 = new AbortController();
	const r1 = req("GET", "/api/ai/models?keyId=k1", { cookie: `monti_session=${token}`, signal: c1.signal });
	const r2 = jsonReq("POST", "/api/ai/run", { messages: [] }, { signal: c2.signal });

	await handler(r1);
	const runRes = await handler(r2);
	await runRes.text();

	// AI-HTTP-17.1
	expect(seen.models).toBe(r1.signal);
	// AI-HTTP-17.2
	expect(seen.run).toBe(r2.signal);
});

it("AI-HTTP-18 없는 경로나 접두 경계 밖 요청은 찾을 수 없다고 답한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const responses = await Promise.all([
		handler(req("GET", "/api/ai2/settings", { cookie: `monti_session=${token}` })),
		handler(req("GET", "/api/ai/unknown", { cookie: `monti_session=${token}` })),
		handler(req("GET", "/api/ai/conversations/a/b", { cookie: `monti_session=${token}` })),
		handler(req("GET", "/api/ai/toString", { cookie: `monti_session=${token}` })),
	]);
	const bodies = await Promise.all(responses.map(errorBodyOf));

	// AI-HTTP-18.1
	expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404]);
	// AI-HTTP-18.2
	expect(bodies.map((body) => body.error.code)).toEqual(["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"]);
});

it("AI-HTTP-19 다른 메서드로 열린 경로에 허용되지 않은 메서드를 보내면 허용 목록과 함께 거절한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const r1 = await handler(req("DELETE", "/api/ai/settings", { cookie: `monti_session=${token}` }));
	const r2 = await handler(req("PUT", "/api/ai/conversations", { cookie: `monti_session=${token}` }));
	const [b1, b2] = await Promise.all([errorBodyOf(r1), errorBodyOf(r2)]);

	// AI-HTTP-19.1
	expect([
		{ status: r1.status, code: b1.error.code },
		{ status: r2.status, code: b2.error.code },
	]).toEqual([
		{ status: 405, code: "METHOD_NOT_ALLOWED" },
		{ status: 405, code: "METHOD_NOT_ALLOWED" },
	]);
	// AI-HTTP-19.2
	expect(r1.headers.get("allow")).toBe("GET, PATCH");
	// AI-HTTP-19.3
	expect(r2.headers.get("allow")).toBe("GET, POST");
});

it("AI-HTTP-20 경로 세그먼트의 퍼센트 인코딩이 잘못되었으면 거절한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const response = await handler(req("GET", "/api/ai/conversations/%E0%A4%A", { cookie: `monti_session=${token}` }));
	const body = await errorBodyOf(response);

	// AI-HTTP-20.1
	expect(response.status).toBe(400);
	// AI-HTTP-20.2
	expect(body.error.code).toBe("BAD_REQUEST");
});

it("AI-HTTP-21 GET /api/ai/models에 keyId가 빠지거나 중복되거나 다른 쿼리가 붙으면 거절한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const paths = [
		"/api/ai/models",
		"/api/ai/models?keyId=",
		"/api/ai/models?keyId=a&keyId=b",
		"/api/ai/models?keyId=a&extra=1",
	];
	const responses = await Promise.all(
		paths.map((path) => handler(req("GET", path, { cookie: `monti_session=${token}` }))),
	);
	const results = await Promise.all(
		responses.map(async (response) => ({ status: response.status, code: (await errorBodyOf(response)).error.code })),
	);

	// AI-HTTP-21.1
	expect(results).toEqual(paths.map(() => ({ status: 400, code: "BAD_REQUEST" })));
});

it("AI-HTTP-22 쿼리를 받지 않는 라우트에 쿼리 파라미터가 붙으면 거절한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const responses = await Promise.all([
		handler(req("GET", "/api/ai/settings?foo=1", { cookie: `monti_session=${token}` })),
		handler(req("POST", "/api/ai/conversations?foo=1", { cookie: `monti_session=${token}` })),
		handler(jsonReq("POST", "/api/ai/run?dryRun=true", { messages: [] })),
	]);
	const results = await Promise.all(
		responses.map(async (response) => ({ status: response.status, code: (await errorBodyOf(response)).error.code })),
	);

	// AI-HTTP-22.1
	expect(results).toEqual([
		{ status: 400, code: "BAD_REQUEST" },
		{ status: 400, code: "BAD_REQUEST" },
		{ status: 400, code: "BAD_REQUEST" },
	]);
});

it("AI-HTTP-23 JSON 형식이 아니거나 모르는 키·분기 혼합이 들어 있는 요청 본문은 실행 전에 거절한다", async () => {
	let engineCalls = 0;
	const watchedAi: MontiAi = {
		...t.ai,
		conversations: {
			...t.ai.conversations,
			create: async (input) => {
				engineCalls += 1;
				return t.ai.conversations.create(input);
			},
		},
		run: async (input) => {
			engineCalls += 1;
			return t.ai.run(input);
		},
	};
	const handler = createAiHttpHandler({ ai: watchedAi, monti: t.monti });
	const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
	const responses = await Promise.all([
		handler(
			req("POST", "/api/ai/run", {
				cookie: `monti_session=${token}`,
				headers: { "content-type": "text/plain" },
				body: '{"messages":[]}',
			}),
		),
		handler(
			req("POST", "/api/ai/run", {
				cookie: `monti_session=${token}`,
				headers: { "content-type": "application/json" },
				body: "{broken",
			}),
		),
		handler(
			req("POST", "/api/ai/run", {
				cookie: `monti_session=${token}`,
				headers: { "content-type": "application/json" },
				body: "[]",
			}),
		),
		handler(jsonReq("POST", "/api/ai/run", { conversationId: "c", message: "hi", signal: "spoofed" })),
		handler(jsonReq("POST", "/api/ai/run", { conversationId: "c", message: "a", approvals: [] })),
		handler(jsonReq("POST", "/api/ai/run", { conversationId: "c", messages: [] })),
		handler(
			new Request(`${BASE}/api/ai/conversations`, {
				method: "POST",
				headers: { cookie: `monti_session=${token}` },
				body: bom,
			}),
		),
	]);
	const results = await Promise.all(
		responses.map(async (response) => ({ status: response.status, code: (await errorBodyOf(response)).error.code })),
	);

	// AI-HTTP-23.1
	expect({ results, engineCalls }).toEqual({
		results: Array.from({ length: 7 }, () => ({ status: 400, code: "BAD_REQUEST" })),
		engineCalls: 0,
	});
});

it("AI-HTTP-24 요청 본문이 1 MiB를 넘으면 스트림을 즉시 중단하고 크기 초과 오류로 거절한다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const chunk = new Uint8Array(256 * 1024).fill(97);
	let sentChunks = 0;
	let cancelled = false;
	const stream = new ReadableStream<Uint8Array>({
		pull(controller) {
			sentChunks += 1;
			controller.enqueue(chunk);
		},
		cancel() {
			cancelled = true;
		},
	});
	const request = new Request(`${BASE}/api/ai/run`, {
		method: "POST",
		headers: { "content-type": "application/json", cookie: `monti_session=${token}` },
		body: stream,
		duplex: "half",
	} as RequestInit);

	const response = await handler(request);
	const body = await errorBodyOf(response);

	// AI-HTTP-24.1
	expect({ status: response.status, code: body.error.code, cancelled, stoppedEarly: sentChunks <= 6 }).toEqual({
		status: 413,
		code: "PAYLOAD_TOO_LARGE",
		cancelled: true,
		stoppedEarly: true,
	});
	// AI-HTTP-24.2
	expect(response.headers.get("cache-control")).toBe("no-store");
});

it("AI-HTTP-25 같은 대화에 실행 요청이 겹치면 두 번째 요청은 스트림 대신 충돌 JSON 오류로 거절한다", async () => {
	await t.useDefault();
	const created = await t.ai.conversations.create({ title: "동시 실행" });
	const gate = deferred<unknown[]>();
	t.fake.reply(
		inOrder([
			streamReply(
				[
					{ type: "response.created", response: { id: "resp_1", created_at: 0, model: "gpt-4o" } },
					{ type: "response.output_item.added", output_index: 0, item: { type: "message", id: "msg_1" } },
				],
				gate.promise,
			),
		]),
	);
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });

	const first = await handler(jsonReq("POST", "/api/ai/run", { conversationId: created.id, message: "첫 요청" }));
	const second = await handler(jsonReq("POST", "/api/ai/run", { conversationId: created.id, message: "둘째 요청" }));
	const secondBody = await errorBodyOf(second);

	gate.resolve([
		{ type: "response.output_text.delta", item_id: "msg_1", output_index: 0, delta: "끝" },
		{ type: "response.output_item.done", output_index: 0, item: { type: "message", id: "msg_1" } },
		{ type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } },
	]);
	await first.text();

	// AI-HTTP-25.1
	expect(second.status).toBe(409);
	// AI-HTTP-25.2
	expect({
		contentType: second.headers.get("content-type"),
		code: secondBody.error.code,
	}).toEqual({
		contentType: "application/json; charset=utf-8",
		code: "CONFLICT",
	});
});

it("AI-HTTP-26 없는 대화를 조회하면 찾을 수 없음 JSON 오류를 돌려준다", async () => {
	const handler = createAiHttpHandler({ ai: t.ai, monti: t.monti });
	const response = await handler(
		req("GET", "/api/ai/conversations/00000000-0000-0000-0000-000000000000", { cookie: `monti_session=${token}` }),
	);
	const body = await errorBodyOf(response);

	// AI-HTTP-26.1
	expect(response.status).toBe(404);
	// AI-HTTP-26.2
	expect(body.error.code).toBe("NOT_FOUND");
});

it("AI-HTTP-27 예기치 않은 내부 오류가 나면 원문과 비밀값을 숨기고 내부 오류 JSON을 돌려준다", async () => {
	const plainError = new Error("db-secret-token leak", { cause: { key: "provider-key-secret" } });
	const codedError = Object.assign(new Error("db-secret-token conflict"), {
		code: "CONFLICT",
		details: { secret: "db-secret-token" },
	});
	let step = 0;
	const failingAi: MontiAi = {
		...t.ai,
		settings: {
			...t.ai.settings,
			get: async () => {
				step += 1;
				throw step === 1 ? plainError : codedError;
			},
		},
		models: {
			...t.ai.models,
			list: async () => {
				throw plainError;
			},
		},
		run: async () => {
			throw plainError;
		},
	};
	const handler = createAiHttpHandler({ ai: failingAi, monti: t.monti });
	const logged = vi.spyOn(console, "error").mockImplementation(() => {});
	const cookie = `monti_session=${token}`;
	const responses = await Promise.all([
		handler(req("GET", "/api/ai/settings", { cookie })),
		handler(req("GET", "/api/ai/settings", { cookie })),
		handler(req("GET", "/api/ai/models?keyId=private-query-secret", { cookie })),
		handler(jsonReq("POST", "/api/ai/run", { conversationId: "private-conversation", message: "private prompt" })),
	]);
	const texts = await Promise.all(responses.map((response) => response.text()));
	// AI-HTTP-27.1
	expect(responses.map((response) => response.status)).toEqual(Array(4).fill(500));
	// AI-HTTP-27.2
	expect(responses.map((response) => response.headers.get("cache-control"))).toEqual(Array(4).fill("no-store"));
	// AI-HTTP-27.3
	expect(texts.map((text) => JSON.parse(text).error.code)).toEqual(Array(4).fill("INTERNAL_ERROR"));
	// AI-HTTP-27.4
	expect(texts.join("\n")).not.toContain("db-secret-token");
	// AI-HTTP-27.5
	expect(logged.mock.calls.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual(
		["models.list", "run", "settings.get", "settings.get"].map((operation) => [
			{ handler: "ai-http", code: "INTERNAL_ERROR", operation },
		]),
	);
});

it("AI-HTTP-28 호스트가 서버 오류 기록 방식을 지정해도 기존 오류 응답은 유지된다", async () => {
	const failingAi: MontiAi = {
		...t.ai,
		settings: {
			...t.ai.settings,
			get: async () => {
				throw new Error("provider secret");
			},
		},
	};
	const logged = vi.spyOn(console, "error").mockImplementation(() => {});
	let release = () => {};
	const pending = new Promise<void>((resolve) => {
		release = resolve;
	});
	const callbacks = [
		vi.fn(() => pending),
		vi.fn(() => {
			throw new Error("logger secret");
		}),
		vi.fn(async () => {
			throw new Error("logger secret");
		}),
	];
	try {
		const responses = await Promise.all(
			callbacks.map((onError) =>
				createAiHttpHandler({ ai: failingAi, monti: t.monti, onError })(
					req("GET", "/api/ai/settings", { cookie: `monti_session=${token}` }),
				),
			),
		);
		// AI-HTTP-28.1
		expect({ callbacks: callbacks.map((callback) => callback.mock.calls), defaultLog: logged.mock.calls }).toEqual({
			callbacks: callbacks.map(() => [[{ handler: "ai-http", code: "INTERNAL_ERROR", operation: "settings.get" }]]),
			defaultLog: [],
		});
		// AI-HTTP-28.2
		expect(
			await Promise.all(
				responses.map(async (response) => ({
					status: response.status,
					cache: response.headers.get("cache-control"),
					body: await response.json(),
				})),
			),
		).toEqual(
			callbacks.map(() => ({
				status: 500,
				cache: "no-store",
				body: { error: { code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했습니다" } },
			})),
		);
	} finally {
		release();
	}
});

it("AI-HTTP-29 정상적으로 거절된 요청은 내부 서버 오류로 기록하지 않는다", async () => {
	const logged = vi.spyOn(console, "error").mockImplementation(() => {});
	const onError = vi.fn();
	const results = [];
	const cookie = `monti_session=${token}`;
	for (const handler of [
		createAiHttpHandler({ ai: t.ai, monti: t.monti }),
		createAiHttpHandler({ ai: t.ai, monti: t.monti, onError }),
	]) {
		const requests = [
			req("POST", "/api/ai/conversations", { body: "private prompt" }),
			req("GET", "/api/ai/models?keyId=", { cookie }),
			req("GET", "/api/ai/private-route", { cookie }),
			req("PUT", "/api/ai/settings", { cookie }),
			jsonReq("POST", "/api/ai/run", { conversationId: "private", message: "x".repeat(1_048_576) }),
		];
		results.push(
			await Promise.all(
				requests.map(async (request) => {
					const response = await handler(request);
					return [response.status, (await errorBodyOf(response)).error.code];
				}),
			),
		);
	}
	// AI-HTTP-29.1
	expect(results).toEqual(
		Array(2).fill([
			[401, "UNAUTHORIZED"],
			[400, "BAD_REQUEST"],
			[404, "NOT_FOUND"],
			[405, "METHOD_NOT_ALLOWED"],
			[413, "PAYLOAD_TOO_LARGE"],
		]),
	);
	// AI-HTTP-29.2
	expect([logged.mock.calls, onError.mock.calls]).toEqual([[], []]);
});
