import type { UIMessage, UIMessageChunk } from "ai";
import { vi } from "vitest";
import { createAiClient } from "../../../client/client.ts";
import { AiClientError } from "../../../client/error.ts";
import type { AiClientConversationDetail } from "../../../client/types.ts";
import type { AiSettings } from "../../../run/types.ts";

// 서버 대신 대화 배열 하나로 답하는 가짜 `/api/ai`. 진짜 `createAiClient`에 가짜 `fetch`만 끼워, 요청 본문과 오류가 실제와 같다.

export const OPENAI = "key-openai";
export const ANTHROPIC = "key-anthropic";
export const SETTINGS: AiSettings = { keyId: OPENAI, model: "gpt-5" };
export const NO_SETTINGS: AiSettings = { keyId: null, model: null };

type Part = UIMessage["parts"][number];
type ToolState = "approval-requested" | "approval-responded" | "output-available";

const message = (role: UIMessage["role"], ...parts: Part[]): UIMessage => ({ id: crypto.randomUUID(), role, parts });
const textPart = (text: string): Part => ({ type: "text", text, state: "done" });

export const said = (text: string) => message("user", textPart(text));
export const answered = (text: string, ...parts: Part[]) => message("assistant", ...parts, textPart(text));

/** 승인을 묻는(또는 이미 답한) 쓰기 도구 파트. */
export function toolPart(
	toolName: string,
	approvalId: string,
	state: ToolState = "approval-requested",
	input = { id: "e1" },
): Part {
	const base = { type: "dynamic-tool", toolName, toolCallId: `call-${approvalId}`, input } as const;
	if (state === "approval-requested") return { ...base, state, approval: { id: approvalId } };
	const approval = { id: approvalId, approved: true } as const;
	return state === "approval-responded" ? { ...base, state, approval } : { ...base, state, approval, output: {} };
}

export function conversation(id: string, title: string, ...messages: UIMessage[]): AiClientConversationDetail {
	const at = new Date().toISOString();
	return { id, title, createdAt: at, updatedAt: at, messages };
}

/** 승인 요청들로 끝난 대화 하나. */
export const waiting = (...parts: Part[]) =>
	conversation("conv-1", "승인할 대화", said("부탁해"), message("assistant", ...parts));

export const failure = (status: number, code: string, detail = "실패") => new AiClientError(status, code, detail);

export const httpError = (status: number, code: string) =>
	new Response(JSON.stringify({ error: { code, message: "실패" } }), { status });

/** 밖에서 끝내는 약속. */
export function deferred<T>() {
	const { promise, resolve, reject } = Promise.withResolvers<T>();
	return { promise, resolve, reject };
}

/** 실행 요청 하나와, 그 답을 조각마다 손으로 흘려보내는 손잡이. 요청이 중단된 뒤에도 보낼 수 있다(늦게 온 조각). */
export class FakeRun {
	readonly body: Record<string, unknown>;
	readonly signal: AbortSignal;
	readonly response: Response;
	private readonly writer: WritableStreamDefaultWriter<string>;
	private texts = 0;

	constructor(init: RequestInit, answerId: string) {
		this.body = JSON.parse(String(init.body));
		this.signal = init.signal as AbortSignal;
		const pipe = new TransformStream<string, string>(undefined, undefined, { highWaterMark: 100 });
		this.writer = pipe.writable.getWriter();
		this.response = new Response(pipe.readable.pipeThrough(new TextEncoderStream()));
		this.send({ type: "start", messageId: answerId });
	}

	send(...chunks: UIMessageChunk[]): void {
		for (const chunk of chunks) this.writer.write(`data: ${JSON.stringify(chunk)}\n\n`).catch(() => undefined);
	}

	/** 글 한 조각. 이어 부르면 같은 글에 붙는다. */
	text(delta: string): void {
		if (this.texts === 0) this.send({ type: "text-start", id: "text" });
		this.texts += 1;
		this.send({ type: "text-delta", id: "text", delta });
	}

	/** 승인 없이 끝난 도구 하나. */
	tool(toolName: string): void {
		const toolCallId = `call-${toolName}`;
		this.send(
			{ type: "tool-input-available", toolCallId, toolName, input: {}, dynamic: true },
			{ type: "tool-output-available", toolCallId, output: {}, dynamic: true },
		);
	}

	/** 승인을 묻는 도구 하나. */
	ask(toolName: string, approvalId: string, input = { id: "e1" }): void {
		const toolCallId = `call-${approvalId}`;
		this.send(
			{ type: "tool-input-available", toolCallId, toolName, input, dynamic: true },
			{ type: "tool-approval-request", toolCallId, approvalId },
		);
	}

	/** 승인한 도구의 완료. */
	complete(approvalId: string): void {
		this.send({ type: "tool-output-available", toolCallId: `call-${approvalId}`, output: {}, dynamic: true });
	}

	end(): void {
		if (this.texts > 0) this.send({ type: "text-end", id: "text" });
		this.send({ type: "finish" });
		this.writer.close().catch(() => undefined);
	}

	/** 글 하나로 답을 마친다. */
	answer(text: string): void {
		this.text(text);
		this.end();
	}
}

export function fakeAi({
	settings = SETTINGS,
	conversations = [],
}: {
	settings?: AiSettings;
	conversations?: AiClientConversationDetail[];
} = {}) {
	let rows = conversations;
	let current = settings;
	const runs: FakeRun[] = [];
	/** 다음 실행 요청들을 스트림 대신 이것으로 답한다(HTTP 오류나 보류). */
	const refusals: (Response | Promise<Response>)[] = [];

	/** 승인 뒤 이어지는 답은 서버처럼 앞선 AI 메시지의 ID로 온다. */
	function answerId({ approvals, conversationId }: Record<string, unknown>): string {
		const stored = rows
			.find((row) => row.id === conversationId)
			?.messages.findLast((item) => item.role === "assistant");
		return approvals === undefined ? `answer-${runs.length + 1}` : (stored?.id ?? `answer-${runs.length}`);
	}

	function runRoute(init: RequestInit): Response | Promise<Response> {
		const run = new FakeRun(init, answerId(JSON.parse(String(init.body))));
		runs.push(run);
		return refusals.shift() ?? run.response;
	}

	function conversationRoute(method: string, id: string, init: RequestInit): Response {
		if (id === "" && method === "GET") return Response.json(rows.map(({ messages: _, ...summary }) => summary));
		if (id === "") {
			const created = conversation(`conv-${rows.length + 1}`, JSON.parse(String(init.body)).title);
			rows = [created, ...rows];
			return Response.json(created);
		}
		const found = rows.find((row) => row.id === id);
		if (found === undefined) return httpError(404, "NOT_FOUND");
		if (method === "GET") return Response.json(found);
		rows = rows.filter((row) => row !== found);
		return new Response(null, { status: 204 });
	}

	const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
		const [route, id = ""] = String(input).replace("/api/ai/", "").split("/");
		if (route === "run") return runRoute(init);
		if (route === "conversations") return conversationRoute(init.method ?? "GET", id, init);
		if (route.startsWith("models")) return Response.json([{ id: "gpt-5" }, { id: "gpt-5-mini" }]);
		if (init.method === "PATCH") {
			const { keyId, model } = JSON.parse(String(init.body));
			current = { keyId, model };
		}
		return Response.json(current);
	});
	const client = createAiClient({ fetch });
	return {
		client,
		runs,
		refusals,
		getSettings: vi.spyOn(client.settings, "get"),
		update: vi.spyOn(client.settings, "update"),
		models: vi.spyOn(client.models, "list"),
		list: vi.spyOn(client.conversations, "list"),
		create: vi.spyOn(client.conversations, "create"),
		get: vi.spyOn(client.conversations, "get"),
		remove: vi.spyOn(client.conversations, "delete"),
	};
}

export type FakeAi = ReturnType<typeof fakeAi>;
