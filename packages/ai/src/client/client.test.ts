import type { UIMessage } from "ai";
import { expect, it } from "vitest";
import { AiClientError, type AiFetch, createAiClient } from "../client";

interface RecordedCall {
	url: string;
	method: string;
	headers: Headers;
	body: RequestInit["body"];
	credentials: RequestInit["credentials"];
	signal: AbortSignal | null | undefined;
}

function makeRecorder(responder: (call: RecordedCall) => Response | Promise<Response>) {
	const calls: RecordedCall[] = [];
	const fetch: AiFetch = async (input, init) => {
		const call: RecordedCall = {
			url: String(input),
			method: init?.method ?? "GET",
			headers: new Headers(init?.headers),
			body: init?.body,
			credentials: init?.credentials,
			signal: init?.signal,
		};
		calls.push(call);
		return responder(call);
	};
	return { calls, fetch };
}

function jsonReply(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "content-type": "application/json; charset=utf-8" },
	});
}

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
	try {
		await run();
		return undefined;
	} catch (error) {
		return error;
	}
}

function prepareInput(messages: UIMessage[], headers?: NonNullable<RequestInit["headers"]>) {
	return {
		api: "/api/ai/run",
		id: "chat-1",
		messages,
		body: undefined,
		credentials: undefined,
		headers,
		requestMetadata: undefined,
		trigger: "submit-message" as const,
		messageId: undefined,
	};
}

it("AI-CLI-1 클라이언트는 runUrl을 기준 경로에 맞춰 제공한다", () => {
	const defaultClient = createAiClient();
	const rootClient = createAiClient({ baseUrl: "/" });
	const absoluteClient = createAiClient({ baseUrl: "https://cms.example.com/api/ai/" });

	// AI-CLI-1.1
	expect(defaultClient.runUrl).toBe("/api/ai/run");
	// AI-CLI-1.2
	expect(rootClient.runUrl).toBe("/run");
	// AI-CLI-1.3
	expect(absoluteClient.runUrl).toBe("https://cms.example.com/api/ai/run");
});

it("AI-CLI-2 chatTransportOptions는 저장형 대화의 마지막 사용자 메시지를 서버 실행 본문으로 변환하고 클라이언트 옵션을 연결한다", async () => {
	const { fetch } = makeRecorder(() => jsonReply({}));
	const client = createAiClient({
		credentials: "include",
		headers: async () => ({ "X-App": "monti", "X-Req": "default", "Content-Type": "text/plain" }),
		fetch,
	});
	const options = client.chatTransportOptions({ conversationId: "conv-1", keyId: "k-1", model: "gpt-4o" });
	const messages: UIMessage[] = [
		{
			id: "m-1",
			role: "user",
			parts: [{ type: "step-start" }, { type: "text", text: "안녕 " }, { type: "text", text: "세상" }],
		},
	];
	const prepared = await options.prepareSendMessagesRequest?.(prepareInput(messages, { "x-req": "override" }));

	// AI-CLI-2.1
	expect({ api: options.api, credentials: options.credentials, fetch: options.fetch }).toEqual({
		api: "/api/ai/run",
		credentials: "include",
		fetch,
	});
	// AI-CLI-2.2
	expect(prepared?.body).toEqual({
		conversationId: "conv-1",
		message: "안녕 세상",
		keyId: "k-1",
		model: "gpt-4o",
	});
	// AI-CLI-2.3
	expect(prepared?.headers).toEqual({
		"x-app": "monti",
		"x-req": "override",
		"content-type": "application/json",
	});
});

it("AI-CLI-3 chatTransportOptions는 도구 승인 응답이 담긴 마지막 어시스턴트 메시지를 승인 본문으로 변환한다", async () => {
	const client = createAiClient();
	const options = client.chatTransportOptions({ conversationId: "conv-1" });
	const assistantMessage: UIMessage = {
		id: "a-1",
		role: "assistant",
		parts: [
			{ type: "text", text: "승인이 필요합니다" },
			{
				type: "dynamic-tool",
				toolName: "notes_create",
				toolCallId: "tc-1",
				state: "approval-responded",
				input: { title: "A" },
				approval: { id: "ap-1", approved: true },
			},
			{
				type: "dynamic-tool",
				toolName: "notes_delete",
				toolCallId: "tc-2",
				state: "approval-responded",
				input: { id: "1" },
				approval: { id: "ap-2", approved: false, reason: "보류" },
			},
		],
	};
	const prepared = await options.prepareSendMessagesRequest?.(prepareInput([assistantMessage]));

	// AI-CLI-3.1
	expect(prepared?.body).toEqual({
		conversationId: "conv-1",
		approvals: [
			{ approvalId: "ap-1", approved: true },
			{ approvalId: "ap-2", approved: false, reason: "보류" },
		],
	});
});

it("AI-CLI-4 conversationId 없이 만든 chatTransportOptions는 임시 대화 본문으로 변환한다", async () => {
	const client = createAiClient();
	const options = client.chatTransportOptions();
	const messages: UIMessage[] = [{ id: "u-1", role: "user", parts: [{ type: "text", text: "다듬어줘" }] }];
	const prepared = await options.prepareSendMessagesRequest?.(prepareInput(messages));

	// AI-CLI-4.1
	expect({ body: prepared?.body, hasConversationId: "conversationId" in Object(prepared?.body) }).toEqual({
		body: { messages },
		hasConversationId: false,
	});
});

it("AI-CLI-5 settings.get과 settings.update는 GET·PATCH /api/ai/settings로 요청한다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply({ keyId: "k-1", model: "gpt-4o" }));
	const client = createAiClient({ fetch });

	await client.settings.get();
	await client.settings.update({ keyId: "k-1", model: "gpt-4o" });

	// AI-CLI-5.1
	expect({
		method: calls[0]?.method,
		url: calls[0]?.url,
		body: calls[0]?.body,
		contentType: calls[0]?.headers.get("content-type"),
	}).toEqual({ method: "GET", url: "/api/ai/settings", body: undefined, contentType: null });
	// AI-CLI-5.2
	expect({
		method: calls[1]?.method,
		url: calls[1]?.url,
		contentType: calls[1]?.headers.get("content-type"),
		body: JSON.parse(String(calls[1]?.body)),
	}).toEqual({
		method: "PATCH",
		url: "/api/ai/settings",
		contentType: "application/json",
		body: { keyId: "k-1", model: "gpt-4o" },
	});
});

it("AI-CLI-6 models.list는 keyId를 인코딩해 GET /api/ai/models?keyId=...로 요청한다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply([{ id: "gpt-4o" }]));
	const client = createAiClient({ fetch });

	await client.models.list({ keyId: "k/1&a=b" });

	// AI-CLI-6.1
	expect({
		method: calls[0]?.method,
		body: calls[0]?.body,
		contentType: calls[0]?.headers.get("content-type"),
	}).toEqual({ method: "GET", body: undefined, contentType: null });
	// AI-CLI-6.2
	expect(calls[0]?.url).toBe("/api/ai/models?keyId=k%2F1%26a%3Db");
});

it("AI-CLI-7 conversations.list와 conversations.create는 /api/ai/conversations로 요청한다", async () => {
	const summary = { id: "c-1", title: "새 글", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
	const { calls, fetch } = makeRecorder((call) =>
		call.method === "GET" ? jsonReply([summary]) : jsonReply(summary, 201),
	);
	const client = createAiClient({ fetch });

	await client.conversations.list();
	await client.conversations.create();
	await client.conversations.create({ title: "새 글" });

	// AI-CLI-7.1
	expect({ method: calls[0]?.method, url: calls[0]?.url, body: calls[0]?.body }).toEqual({
		method: "GET",
		url: "/api/ai/conversations",
		body: undefined,
	});
	// AI-CLI-7.2
	expect({
		method: calls[1]?.method,
		url: calls[1]?.url,
		body: calls[1]?.body,
		contentType: calls[1]?.headers.get("content-type"),
	}).toEqual({ method: "POST", url: "/api/ai/conversations", body: undefined, contentType: null });
	// AI-CLI-7.3
	expect({
		method: calls[2]?.method,
		url: calls[2]?.url,
		contentType: calls[2]?.headers.get("content-type"),
		body: JSON.parse(String(calls[2]?.body)),
	}).toEqual({
		method: "POST",
		url: "/api/ai/conversations",
		contentType: "application/json",
		body: { title: "새 글" },
	});
});

it("AI-CLI-8 conversations.get과 conversations.delete는 id를 경로에 인코딩해 요청한다", async () => {
	const detail = {
		id: "c/1 2",
		title: "",
		createdAt: "2026-01-01T00:00:00Z",
		updatedAt: "2026-01-01T00:00:00Z",
		messages: [],
	};
	const { calls, fetch } = makeRecorder((call) =>
		call.method === "DELETE" ? new Response(null, { status: 204 }) : jsonReply(detail),
	);
	const client = createAiClient({ fetch });

	await client.conversations.get({ id: "c/1 2" });
	const removed = await client.conversations.delete({ id: "c/1 2" });

	// AI-CLI-8.1
	expect({ method: calls[0]?.method, url: calls[0]?.url, body: calls[0]?.body }).toEqual({
		method: "GET",
		url: "/api/ai/conversations/c%2F1%202",
		body: undefined,
	});
	// AI-CLI-8.2
	expect({
		method: calls[1]?.method,
		url: calls[1]?.url,
		body: calls[1]?.body,
		contentType: calls[1]?.headers.get("content-type"),
		removed,
	}).toEqual({
		method: "DELETE",
		url: "/api/ai/conversations/c%2F1%202",
		body: undefined,
		contentType: null,
		removed: undefined,
	});
});

it("AI-CLI-9 complete는 POST /api/ai/complete로 JSON 본문을 보낸다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply({ value: "추천 제목" }));
	const client = createAiClient({ fetch });

	const result = await client.complete({ prompt: "제목 추천", schema: { type: "string" } });

	// AI-CLI-9.1
	expect({ method: calls[0]?.method, url: calls[0]?.url }).toEqual({ method: "POST", url: "/api/ai/complete" });
	// AI-CLI-9.2
	expect({
		contentType: calls[0]?.headers.get("content-type"),
		body: JSON.parse(String(calls[0]?.body)),
	}).toEqual({
		contentType: "application/json",
		body: { prompt: "제목 추천", schema: { type: "string" } },
	});
	// AI-CLI-9.3
	expect(result).toEqual({ value: "추천 제목" });
});

it("AI-CLI-10 저장형 chatTransportOptions에 빈 conversationId나 보낼 수 없는 마지막 메시지가 오면 요청 전에 막는다", async () => {
	const client = createAiClient();
	const emptyIdError = await catchError(async () => client.chatTransportOptions({ conversationId: "" }));
	const options = client.chatTransportOptions({ conversationId: "conv-1" });
	const emptyMessagesError = await catchError(async () => options.prepareSendMessagesRequest?.(prepareInput([])));
	const noApprovalAssistant: UIMessage = {
		id: "a-1",
		role: "assistant",
		parts: [{ type: "text", text: "승인 파트 없음" }],
	};
	const noApprovalError = await catchError(async () =>
		options.prepareSendMessagesRequest?.(prepareInput([noApprovalAssistant])),
	);

	// AI-CLI-10.1
	expect(
		[emptyIdError, emptyMessagesError, noApprovalError].map((error) =>
			error instanceof AiClientError ? { status: error.status, code: error.code } : null,
		),
	).toEqual([
		{ status: 400, code: "BAD_REQUEST" },
		{ status: 400, code: "BAD_REQUEST" },
		{ status: 400, code: "BAD_REQUEST" },
	]);
});

it("AI-CLI-11 대화 id가 빈 문자열이거나 .·..이면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply({}));
	const client = createAiClient({ fetch });
	const ids = ["", ".", ".."];
	const errors = await Promise.all([
		...ids.map((id) => catchError(() => client.conversations.get({ id }))),
		...ids.map((id) => catchError(() => client.conversations.delete({ id }))),
	]);

	// AI-CLI-11.1
	expect(
		errors.map((error) => (error instanceof AiClientError ? { status: error.status, code: error.code } : null)),
	).toEqual(Array.from({ length: 6 }, () => ({ status: 400, code: "BAD_REQUEST" })));
	// AI-CLI-11.2
	expect(calls).toHaveLength(0);
});

it("AI-CLI-12 models.list의 keyId가 비어 있으면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply([]));
	const client = createAiClient({ fetch });
	const error = await catchError(() => client.models.list({ keyId: "" }));

	// AI-CLI-12.1
	expect(error instanceof AiClientError ? { status: error.status, code: error.code } : null).toEqual({
		status: 400,
		code: "BAD_REQUEST",
	});
	// AI-CLI-12.2
	expect(calls).toHaveLength(0);
});

it("AI-CLI-13 본문을 JSON으로 만들 수 없으면 요청을 보내기 전에 막는다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply({ value: "" }));
	const client = createAiClient({ fetch });
	const circular: Record<string, unknown> = { prompt: "hi" };
	circular.self = circular;
	const undefinedJson = {
		prompt: "hi",
		toJSON: () => undefined,
	};

	const err1 = await catchError(() => client.complete(circular as unknown as { prompt: string }));
	const err2 = await catchError(() => client.complete(undefinedJson));

	// AI-CLI-13.1
	expect(
		[err1, err2].map((error) => (error instanceof AiClientError ? { status: error.status, code: error.code } : null)),
	).toEqual([
		{ status: 400, code: "BAD_REQUEST" },
		{ status: 400, code: "BAD_REQUEST" },
	]);
	// AI-CLI-13.2
	expect(calls).toHaveLength(0);
});

it("AI-CLI-14 baseUrl에 끝 슬래시나 루트·절대 주소를 넣어도 요청 경로가 깔끔하게 합쳐진다", async () => {
	const relativeCases = [undefined, "", "/", "/cms/ai/"];
	const absoluteCases = ["https://cms.example.com/api/ai", "https://cms.example.com/api/ai/"];

	const relativeUrls: string[] = [];
	for (const baseUrl of relativeCases) {
		const { calls, fetch } = makeRecorder(() => jsonReply({ keyId: null, model: null }));
		await createAiClient({ baseUrl, fetch }).settings.get();
		relativeUrls.push(calls[0]?.url ?? "");
	}

	const absoluteUrls: string[] = [];
	for (const baseUrl of absoluteCases) {
		const { calls, fetch } = makeRecorder(() => jsonReply({ keyId: null, model: null }));
		await createAiClient({ baseUrl, fetch }).settings.get();
		absoluteUrls.push(calls[0]?.url ?? "");
	}

	// AI-CLI-14.1
	expect(relativeUrls).toEqual(["/api/ai/settings", "/settings", "/settings", "/cms/ai/settings"]);
	// AI-CLI-14.2
	expect(absoluteUrls).toEqual(["https://cms.example.com/api/ai/settings", "https://cms.example.com/api/ai/settings"]);
});

it("AI-CLI-15 쿠키는 기본적으로 같은 출처에만 보내고 옵션으로 바꿀 수 있다", async () => {
	const rec1 = makeRecorder(() => jsonReply({ keyId: null, model: null }));
	const rec2 = makeRecorder(() => jsonReply({ keyId: null, model: null }));

	await createAiClient({ fetch: rec1.fetch }).settings.get();
	await createAiClient({ fetch: rec2.fetch, credentials: "include" }).settings.get();

	// AI-CLI-15.1
	expect(rec1.calls[0]?.credentials).toBe("same-origin");
	// AI-CLI-15.2
	expect(rec2.calls[0]?.credentials).toBe("include");
});

it("AI-CLI-16 기본 헤더 위에 호출별 헤더를 대소문자 없이 덮어쓰고 JSON 본문 요청에서는 Content-Type을 유지한다", async () => {
	const { calls, fetch } = makeRecorder(() => jsonReply({ value: "ok" }));
	const client = createAiClient({
		fetch,
		headers: async () => ({ "X-App": "monti", "X-Req": "default", "Content-Type": "text/plain" }),
	});

	await client.complete({ prompt: "hi" }, { headers: { "x-req": "override" } });

	// AI-CLI-16.1
	expect(calls[0]?.headers.get("x-app")).toBe("monti");
	// AI-CLI-16.2
	expect(calls[0]?.headers.get("x-req")).toBe("override");
	// AI-CLI-16.3
	expect(calls[0]?.headers.get("content-type")).toBe("application/json");
});

it("AI-CLI-17 서버가 표준 오류 JSON을 돌려주면 상태·코드·메시지·상세를 담은 오류를 던진다", async () => {
	const cases = [
		{ status: 400, code: "BAD_REQUEST", message: "잘못된 요청", details: [{ path: ["prompt"] }] },
		{ status: 401, code: "UNAUTHORIZED", message: "인증 필요" },
		{ status: 403, code: "FORBIDDEN", message: "권한 없음" },
		{ status: 404, code: "NOT_FOUND", message: "없음" },
		{ status: 405, code: "METHOD_NOT_ALLOWED", message: "메서드 불가" },
		{ status: 409, code: "CONFLICT", message: "충돌" },
		{ status: 413, code: "PAYLOAD_TOO_LARGE", message: "크기 초과" },
		{ status: 500, code: "INTERNAL_ERROR", message: "내부 오류" },
	];

	const results = [];
	for (const item of cases) {
		const { calls, fetch } = makeRecorder(() =>
			jsonReply(
				{
					error:
						item.details === undefined
							? { code: item.code, message: item.message }
							: { code: item.code, message: item.message, details: item.details },
				},
				item.status,
			),
		);
		const error = await catchError(() => createAiClient({ fetch }).settings.get());
		results.push({ error, callCount: calls.length });
	}

	// AI-CLI-17.1
	expect(results.every((result) => result.error instanceof AiClientError)).toBe(true);
	// AI-CLI-17.2
	expect(
		results.map((result) => {
			const error = result.error as AiClientError;
			return { status: error.status, code: error.code, message: error.message };
		}),
	).toEqual(cases.map(({ status, code, message }) => ({ status, code, message })));
	// AI-CLI-17.3
	expect(results.map((result) => (result.error as AiClientError).details)).toEqual(cases.map((item) => item.details));
	// AI-CLI-17.4
	expect(results.map((result) => result.callCount)).toEqual(cases.map(() => 1));
});

it("AI-CLI-18 baseUrl에 ?나 #가 붙어 있으면 클라이언트를 만들 때 바로 거절한다", () => {
	const results = ["/api/ai?foo=1", "/api/ai#bar"].map((baseUrl) => {
		try {
			createAiClient({ baseUrl });
			return false;
		} catch {
			return true;
		}
	});

	// AI-CLI-18.1
	expect(results).toEqual([true, true]);
});

it("AI-CLI-19 여러 요청을 동시에 보내도 각 요청의 헤더와 취소 신호가 섞이지 않는다", async () => {
	const { calls, fetch } = makeRecorder(async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return jsonReply({ keyId: null, model: null });
	});
	const client = createAiClient({ fetch, headers: { "X-Base": "shared" } });
	const c1 = new AbortController();
	const c2 = new AbortController();

	await Promise.all([
		client.settings.get({ headers: { "X-Req": "one" }, signal: c1.signal }),
		client.settings.get({ headers: { "X-Req": "two" }, signal: c2.signal }),
	]);

	// AI-CLI-19.1
	expect(calls.map((call) => ({ base: call.headers.get("x-base"), req: call.headers.get("x-req") }))).toEqual([
		{ base: "shared", req: "one" },
		{ base: "shared", req: "two" },
	]);
	// AI-CLI-19.2
	expect([calls[0]?.signal === c1.signal, calls[1]?.signal === c2.signal]).toEqual([true, true]);
});

it("AI-CLI-20 요청이나 응답 본문 스트림이 취소되면 취소 오류가 그대로 나오고 재시도하지 않는다", async () => {
	const abortError = new DOMException("aborted", "AbortError");
	const rec1 = makeRecorder((call) => {
		if (call.signal?.aborted) throw abortError;
		return jsonReply({});
	});
	const controller = new AbortController();
	controller.abort();
	const err1 = await catchError(() =>
		createAiClient({ fetch: rec1.fetch }).settings.get({ signal: controller.signal }),
	);

	const streamAbortError = new DOMException("stream aborted", "AbortError");
	const rec2 = makeRecorder(() => {
		const stream = new ReadableStream<Uint8Array>({
			pull(ctrl) {
				ctrl.error(streamAbortError);
			},
		});
		return new Response(stream, { status: 200, headers: { "content-type": "application/json" } });
	});
	const err2 = await catchError(() => createAiClient({ fetch: rec2.fetch }).settings.get());

	// AI-CLI-20.1
	expect({ sameError: err1 === abortError, calls: rec1.calls.length }).toEqual({ sameError: true, calls: 1 });
	// AI-CLI-20.2
	expect({
		sameError: err2 === streamAbortError,
		isClientError: err2 instanceof AiClientError,
		calls: rec2.calls.length,
	}).toEqual({
		sameError: true,
		isClientError: false,
		calls: 1,
	});
});

it("AI-CLI-21 네트워크 연결이 실패하면 오류가 그대로 나오고 재시도하지 않는다", async () => {
	const networkError = new TypeError("Failed to fetch");
	const { calls, fetch } = makeRecorder(() => {
		throw networkError;
	});
	const error = await catchError(() => createAiClient({ fetch }).conversations.create({ title: "테스트" }));

	// AI-CLI-21.1
	expect(error).toBe(networkError);
	// AI-CLI-21.2
	expect(calls).toHaveLength(1);
});

it("AI-CLI-22 프록시 HTML 오류처럼 비표준 실패 응답이 와도 원문이나 요청 비밀값이 새지 않게 막아 오류를 던진다", async () => {
	const cases = [
		{ status: 400, body: "<html>bad</html>", expectedCode: "BAD_REQUEST" },
		{ status: 401, body: "Unauthorized", expectedCode: "UNAUTHORIZED" },
		{ status: 403, body: "<html>Forbidden secret-html</html>", expectedCode: "FORBIDDEN" },
		{ status: 404, body: "", expectedCode: "NOT_FOUND" },
		{ status: 405, body: "Method Not Allowed", expectedCode: "METHOD_NOT_ALLOWED" },
		{ status: 409, body: '{"error":"raw"}', expectedCode: "CONFLICT" },
		{ status: 413, body: "<html>Payload Too Large</html>", expectedCode: "PAYLOAD_TOO_LARGE" },
		{ status: 502, body: "<html><body>502 Bad Gateway raw-html</body></html>", expectedCode: "INTERNAL_ERROR" },
	];

	const results = [];
	for (const item of cases) {
		const { calls, fetch } = makeRecorder(
			() => new Response(item.body, { status: item.status, headers: { "content-type": "text/html" } }),
		);
		const client = createAiClient({ fetch, headers: { Authorization: "Bearer secret-hdr" } });
		const error = await catchError(() => client.complete({ prompt: "secret-prompt-body" }));
		results.push({ error, calls: calls.length });
	}

	// AI-CLI-22.1
	expect(
		results.map((result) =>
			result.error instanceof AiClientError ? { status: result.error.status, code: result.error.code } : null,
		),
	).toEqual(cases.map((item) => ({ status: item.status, code: item.expectedCode })));
	// AI-CLI-22.2
	expect(
		results.every((result, index) => {
			const error = result.error as AiClientError;
			const text = `${error.message} ${JSON.stringify(error.details ?? "")}`;
			const rawBody = cases[index].body;
			return (
				(rawBody === "" || !text.includes(rawBody)) &&
				!text.includes("<html>") &&
				!text.includes("secret-html") &&
				!text.includes("raw-html") &&
				!text.includes("secret-prompt-body") &&
				!text.includes("secret-hdr")
			);
		}),
	).toBe(true);
	// AI-CLI-22.3
	expect(results.map((result) => result.calls)).toEqual(cases.map(() => 1));
});

it("AI-CLI-23 성공 응답인데 JSON이 깨져 있으면 잘못된 응답 오류를 던진다", async () => {
	const { calls, fetch } = makeRecorder(
		() => new Response("{broken", { status: 200, headers: { "content-type": "application/json" } }),
	);
	const error = await catchError(() => createAiClient({ fetch }).settings.get());

	// AI-CLI-23.1
	expect(error instanceof AiClientError ? { status: error.status, code: error.code } : null).toEqual({
		status: 200,
		code: "INVALID_RESPONSE",
	});
	// AI-CLI-23.2
	expect(calls).toHaveLength(1);
});
